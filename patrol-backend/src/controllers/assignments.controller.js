// Assignments controller - Phase 2
import Assignment from '../db/models/Assignment.js'
import AssignmentCheckpoint from '../db/models/AssignmentCheckpoint.js'
import PatrolRound from '../db/models/PatrolRound.js'
import RoundCheckpoint from '../db/models/RoundCheckpoint.js'
import Scan from '../db/models/Scan.js'
import ScheduleConfig from '../db/models/ScheduleConfig.js'
import { getAdminById, getGuardById, getAllCheckpoints } from '../db/models/index.js'
import { generateFreeRounds, generateScheduledRounds, getAssignmentProgress } from '../utils/rounds.js'
import { calculateRoundCount } from '../utils/slot-to-round.js'
import { datetimeLocalToUtc } from '../utils/timezone.js'
import { triggerOpenRoundsGeneration } from '../jobs/patrol-jobs.js'
import { logActivity } from '../utils/activityLog.js'
import sequelize from '../db/config.js'
import { Op } from 'sequelize'

/**
 * Preview an assignment before creating it
 * Returns what rounds will be created and any warnings
 */
export async function previewAssignment(req, res) {
  try {
    const { guardId, checkpointIds, startsAt, endsAt, notes } = req.body
    
    console.log('[previewAssignment] Request:', { guardId, checkpointIds, startsAt, endsAt, user: req.user })
    
    // Get branch admin ID
    const { getBranchAdminId } = await import('../utils/access.js')
    let branchAdminId
    try {
      branchAdminId = await getBranchAdminId(req.user)
      console.log('[previewAssignment] Branch admin ID:', branchAdminId)
    } catch (accessError) {
      console.error('[previewAssignment] Access error:', accessError)
      return res.status(403).json({
        error: 'Access denied: ' + accessError.message
      })
    }
    
    // Validate inputs
    if (!guardId || !checkpointIds || !startsAt || !endsAt) {
      return res.status(400).json({
        error: 'guardId, checkpointIds, startsAt, and endsAt are required'
      })
    }
    
    if (!Array.isArray(checkpointIds) || checkpointIds.length === 0) {
      return res.status(400).json({
        error: 'checkpointIds must be a non-empty array'
      })
    }
    
    // Convert datetime-local strings to UTC
    // Frontend sends "2026-12-26T06:00" which should be interpreted as Nairobi time
    let start, end
    try {
      start = datetimeLocalToUtc(startsAt)
      end = datetimeLocalToUtc(endsAt)
    } catch (error) {
      return res.status(400).json({
        error: 'Invalid date format for startsAt or endsAt. Expected format: YYYY-MM-DDTHH:MM'
      })
    }
    
    const now = new Date()
    
    // Validate times
    if (isNaN(start.getTime()) || isNaN(end.getTime())) {
      return res.status(400).json({
        error: 'Invalid date format for startsAt or endsAt'
      })
    }
    
    if (end <= start) {
      return res.status(400).json({
        error: 'endsAt must be after startsAt'
      })
    }
    
    const durationHours = (end - start) / (1000 * 60 * 60)
    if (durationHours < 1) {
      return res.status(400).json({
        error: 'Shift must be at least 1 hour'
      })
    }
    
    // Get admin and patrol mode
    const admin = await getAdminById(branchAdminId)
    const patrolMode = admin?.patrolMode || 'FREE'
    
    // Both FREE and SCHEDULED modes now allow any duration
    // Admin sets start/end dates/times, system generates appropriate rounds
    
    if (end < now) {
      return res.status(400).json({
        error: 'Shift cannot end in the past'
      })
    }
    
    // Check for overlapping assignments (only within the user's hierarchy)
    // A guard can't have overlapping assignments from the same admin hierarchy
    const { getAccessibleAdminIds } = await import('../utils/access.js')
    const accessibleAdminIds = await getAccessibleAdminIds(req.user, branchAdminId)
    
    const overlapping = await Assignment.findOne({
      where: {
        guardId,
        adminId: { [Op.in]: accessibleAdminIds },  // Check within hierarchy
        status: { [Op.ne]: 'cancelled' },
        [Op.or]: [
          {
            startsAt: { [Op.lt]: end },
            endsAt: { [Op.gt]: start }
          }
        ]
      }
    })
    
    if (overlapping) {
      return res.status(400).json({
        error: 'Guard has an overlapping assignment',
        overlapping: {
          id: overlapping.id,
          startsAt: overlapping.startsAt,
          endsAt: overlapping.endsAt
        }
      })
    }
    
    const warnings = []
    let roundCount = 1
    let scheduleSnapshot = null

    if (patrolMode === 'SCHEDULED') {
      // Get schedule config using branch admin ID
      const scheduleConfig = await ScheduleConfig.findOne({
        where: { adminId: branchAdminId }
      })

      if (!scheduleConfig) {
        return res.status(400).json({
          error: 'No schedule configuration found. Please configure schedule first.'
        })
      }

      scheduleSnapshot = {
        startTime: scheduleConfig.startTime,
        endTime: scheduleConfig.endTime,
        frequencyMinutes: scheduleConfig.frequencyMinutes,
        graceMinutes: scheduleConfig.graceMinutes
      }

      // Calculate how many rounds this will create; also get alignment warnings
      const slotCalc = calculateRoundCount(start, end, scheduleSnapshot)
      roundCount = slotCalc.count
      const alignmentWarnings = slotCalc.warnings

      if (roundCount === 0) {
        return res.status(400).json({
          error: 'This shift is completely outside the schedule window',
          schedule: scheduleSnapshot
        })
      }

      warnings.push(...alignmentWarnings)

      // Check if shift is partially outside schedule window (informational)
      const { generateSlots } = await import('../utils/schedule.js')
      const slots = generateSlots({
        startTime: scheduleSnapshot.startTime,
        endTime: scheduleSnapshot.endTime,
        frequencyMinutes: scheduleSnapshot.frequencyMinutes
      })
      const maxPossibleSlots = Math.floor(durationHours * 60 / scheduleSnapshot.frequencyMinutes)
      if (roundCount < maxPossibleSlots) {
        warnings.push(`Part of this shift is outside the schedule window (${scheduleSnapshot.startTime}–${scheduleSnapshot.endTime} EAT)`)
      }
    }

    res.json({
      valid: true,
      mode: patrolMode,
      shift: {
        startsAt,
        endsAt,
        durationHours: Math.round(durationHours * 10) / 10
      },
      rounds: {
        count: roundCount,
        checkpointsPerRound: checkpointIds.length,
        totalScansRequired: roundCount * checkpointIds.length
      },
      scheduleSnapshot,
      warnings
    })
  } catch (error) {
    console.error('[previewAssignment] Error:', error)
    console.error('[previewAssignment] Stack:', error.stack)
    res.status(500).json({ 
      error: 'Failed to preview assignment',
      details: process.env.NODE_ENV === 'development' ? error.message : undefined
    })
  }
}

/**
 * Create a new assignment
 */
export async function createAssignment(req, res) {
  const transaction = await sequelize.transaction()
  
  try {
    const { guardId, checkpointIds, startsAt, endsAt, notes } = req.body
    
    // Get branch admin ID
    const { getBranchAdminId } = await import('../utils/access.js')
    const branchAdminId = await getBranchAdminId(req.user)
    
    // Validate (same as preview)
    if (!guardId || !checkpointIds || !startsAt || !endsAt) {
      await transaction.rollback()
      return res.status(400).json({
        error: 'guardId, checkpointIds, startsAt, and endsAt are required'
      })
    }
    
    // Convert datetime-local strings to UTC
    let start, end
    try {
      start = datetimeLocalToUtc(startsAt)
      end = datetimeLocalToUtc(endsAt)
    } catch (error) {
      await transaction.rollback()
      return res.status(400).json({
        error: 'Invalid date format for startsAt or endsAt'
      })
    }
    
    // Get admin and mode using branch admin ID
    const admin = await getAdminById(branchAdminId)
    const patrolMode = admin?.patrolMode || 'FREE'
    
    let scheduleSnapshot = null
    if (patrolMode === 'SCHEDULED') {
      const scheduleConfig = await ScheduleConfig.findOne({
        where: { adminId: branchAdminId },
        transaction
      })
      
      if (!scheduleConfig) {
        await transaction.rollback()
        return res.status(400).json({
          error: 'No schedule configuration found'
        })
      }
      
      scheduleSnapshot = {
        startTime: scheduleConfig.startTime,
        endTime: scheduleConfig.endTime,
        frequencyMinutes: scheduleConfig.frequencyMinutes,
        graceMinutes: scheduleConfig.graceMinutes
      }
    }
    
    // Create assignment with branch admin ID and audit trail
    const assignment = await Assignment.create({
      adminId: branchAdminId,  // Always use branch admin ID
      guardId,
      startsAt: start,
      endsAt: end,
      mode: patrolMode,
      scheduleSnapshot,
      status: start <= new Date() ? 'in_progress' : 'upcoming',
      notes: notes || null,
      createdBy: req.user.id,  // Track who created it
      supervisorId: req.user.role === 'supervisor' ? req.user.id : null  // Track supervisor if applicable
    }, { transaction })
    
    // Link checkpoints
    const assignmentCheckpoints = checkpointIds.map(cpId => ({
      assignmentId: assignment.id,
      checkpointId: String(cpId)
    }))
    
    await AssignmentCheckpoint.bulkCreate(assignmentCheckpoints, { transaction })
    
    // Generate rounds
    let rounds
    let slotWarnings = []
    if (patrolMode === 'FREE') {
      rounds = await generateFreeRounds(assignment, checkpointIds, transaction)
    } else {
      const result = await generateScheduledRounds(assignment, checkpointIds, scheduleSnapshot, transaction)
      rounds = result.rounds || result  // backward compat
      slotWarnings = result.warnings || []
    }
    
    // Log activity (same transaction)
    await logActivity(transaction, {
      adminId:    branchAdminId,
      actorId:    req.user.id,
      actorRole:  req.user.role,
      action:     'assignment.create',
      targetType: 'assignment',
      targetId:   assignment.id,
      details: {
        guardId,
        checkpointIds,
        startsAt: start.toISOString(),
        endsAt:   end.toISOString(),
        mode:     patrolMode,
        roundCount: rounds.length
      }
    })
    
    await transaction.commit()
    
    // Trigger open rounds generation for SCHEDULED mode (non-blocking)
    if (patrolMode === 'SCHEDULED') {
      triggerOpenRoundsGeneration().catch(err => 
        console.error('Error triggering open rounds generation:', err)
      )
    }
    
    res.status(201).json({
      message: 'Assignment created successfully',
      assignment: {
        id: assignment.id,
        guardId: assignment.guardId,
        startsAt: assignment.startsAt,
        endsAt: assignment.endsAt,
        mode: assignment.mode,
        status: assignment.status,
        checkpointCount: checkpointIds.length,
        roundCount: rounds.length,
        totalScansRequired: rounds.length * checkpointIds.length
      },
      slotAlignmentWarnings: slotWarnings
    })
  } catch (error) {
    await transaction.rollback()
    console.error('Error creating assignment:', error)
    res.status(500).json({ error: 'Failed to create assignment' })
  }
}

/**
 * Compute display fields for an assignment.
 *
 * FREE mode:  { scansToday }
 * SCHEDULED:  { totalSlots, doneSlots, missedSlots, currentSlotNumber, currentSlot, nextSlot }
 *
 * All statuses are computed from stored facts + current time (computeSlotStatus).
 * No GET-time DB writes.
 */
async function getAssignmentDisplayFields(assignment) {
  const now = new Date()
  const nairobiOffset = 3 * 60 * 60 * 1000

  const nairobiNow = new Date(now.getTime() + nairobiOffset)
  const nairobiMidnight = new Date(nairobiNow)
  nairobiMidnight.setHours(0, 0, 0, 0)
  const todayStartUTC = new Date(nairobiMidnight.getTime() - nairobiOffset)
  const todayEndUTC   = new Date(todayStartUTC.getTime() + 24 * 60 * 60 * 1000)

  if (assignment.mode === 'FREE') {
    const scannedToday = await Scan.count({
      where: {
        guardId: assignment.guardId,
        result:  { [Op.ne]: 'failed' },
        isAlert: { [Op.ne]: true },
        scannedAt: { [Op.gte]: todayStartUTC, [Op.lt]: todayEndUTC }
      }
    })
    // FREE mode: closesAt = endsAt (no grace)
    return { 
      scansToday: scannedToday,
      closesAt: assignment.endsAt
    }
  }

  // ── SCHEDULED ────────────────────────────────────────────────────────────────
  const { computeSlotStatus, computeClosesAt } = await import('../utils/rounds.js')

  const rounds = await PatrolRound.findAll({
    where: {
      assignmentId: assignment.id,
      status: { [Op.notIn]: ['cancelled'] }
    },
    order: [['startsAt', 'ASC']]
  })

  if (rounds.length === 0) {
    return {
      totalSlots: 0,
      doneSlots: 0,
      missedSlots: 0,
      currentSlotNumber: null,
      currentSlot: null,
      nextSlot: null,
      closesAt: assignment.endsAt
    }
  }

  // Compute closesAt: last slot end + grace
  const closesAt = computeClosesAt(assignment, rounds)

  // Enrich each round with its live status
  const enriched = await Promise.all(rounds.map(async (round, idx) => {
    const checkpoints = await RoundCheckpoint.findAll({ where: { roundId: round.id } })
    const liveStatus = computeSlotStatus(round, checkpoints, now)
    return { round, checkpoints, liveStatus, slotNumber: idx + 1 }
  }))

  const totalSlots   = enriched.length
  const doneSlots    = enriched.filter(e => e.liveStatus === 'completed' || e.liveStatus === 'completed_late').length
  const missedSlots  = enriched.filter(e => e.liveStatus === 'partial' || e.liveStatus === 'missed').length

  // Current slot: the one that is currently open (window includes now)
  const currentEntry = enriched.find(e => {
    const graceEnd = new Date(new Date(e.round.endsAt).getTime() + e.round.graceMinutes * 60000)
    return now >= new Date(e.round.startsAt) && now < graceEnd && e.liveStatus === 'pending'
  }) || null

  // Next slot: the first future slot (startsAt > now) that is still pending
  const nextEntry = enriched.find(e =>
    new Date(e.round.startsAt) > now && e.liveStatus === 'pending'
  ) || null

  const slotSummary = (entry) => {
    if (!entry) return null
    const { round, liveStatus } = entry
    return {
      slotNumber: entry.slotNumber,
      startsAt:   round.startsAt,
      endsAt:     round.endsAt,
      graceMinutes: round.graceMinutes,
      status:     liveStatus,
      isInGracePeriod: now > new Date(round.endsAt) && now < new Date(new Date(round.endsAt).getTime() + round.graceMinutes * 60000)
    }
  }

  return {
    totalSlots,
    doneSlots,
    missedSlots,
    currentSlotNumber: currentEntry ? currentEntry.slotNumber : null,
    currentSlot:  slotSummary(currentEntry),
    nextSlot:     slotSummary(nextEntry),
    closesAt,
    // Legacy: keep totalRounds so existing code paths don't blow up during transition
    totalRounds:  totalSlots,
    // DEPRECATED: Backward compatibility for old mobile apps
    // currentRound was the active slot index; currentSlotNumber is the same thing
    currentRound: currentEntry ? currentEntry.slotNumber : null
  }
}

/**
 * Get all assignments (with filters)
 */
export async function getAssignments(req, res) {
  try {
    const { guardId, status, date, startDate, endDate } = req.query
    
    // Get branch admin ID, accessible admin IDs, and accessible guard IDs
    const { getBranchAdminId, getAccessibleGuardIds, getAccessibleAdminIds } = await import('../utils/access.js')
    const branchAdminId = await getBranchAdminId(req.user)
    const accessibleGuardIds = await getAccessibleGuardIds(req.user, branchAdminId)
    const accessibleAdminIds = await getAccessibleAdminIds(req.user, branchAdminId)
    
    const where = { 
      adminId: { [Op.in]: accessibleAdminIds },  // Show assignments from hierarchy
      guardId: { [Op.in]: accessibleGuardIds }   // Only accessible guards
    }
    
    if (guardId) {
      where.guardId = Number(guardId)
    }
    
    if (status) {
      where.status = status
    }
    
    if (date) {
      const targetDate = new Date(date)
      const dayStart = new Date(targetDate.setHours(0, 0, 0, 0))
      const dayEnd = new Date(targetDate.setHours(23, 59, 59, 999))
      
      where[Op.or] = [
        {
          startsAt: { [Op.between]: [dayStart, dayEnd] }
        },
        {
          endsAt: { [Op.between]: [dayStart, dayEnd] }
        },
        {
          startsAt: { [Op.lte]: dayStart },
          endsAt: { [Op.gte]: dayEnd }
        }
      ]
    } else if (startDate && endDate) {
      const start = new Date(startDate)
      const end = new Date(endDate)
      
      where[Op.or] = [
        { startsAt: { [Op.between]: [start, end] } },
        { endsAt: { [Op.between]: [start, end] } },
        { startsAt: { [Op.lte]: start }, endsAt: { [Op.gte]: end } }
      ]
    }
    
    const assignments = await Assignment.findAll({
      where,
      order: [
        [sequelize.literal("CASE WHEN status = 'in_progress' THEN 0 WHEN status = 'upcoming' THEN 1 ELSE 2 END"), 'ASC'],
        ['startsAt', 'ASC']
      ]
    })
    
    const now = new Date()

    // Enrich with guard names, checkpoints, progress, and display fields
    // Status is computed on the fly from facts, not lazily written here.
    const enriched = await Promise.all(assignments.map(async (assignment) => {
      const guard       = await getGuardById(assignment.guardId)
      const checkpoints = await AssignmentCheckpoint.findAll({ where: { assignmentId: assignment.id } })
      const progress    = await getAssignmentProgress(assignment.id)
      const displayFields = await getAssignmentDisplayFields(assignment)

      // Compute live status from facts (no DB write)
      let liveStatus = assignment.status

      if (assignment.status === 'upcoming' && now >= new Date(assignment.startsAt)) {
        liveStatus = 'in_progress'
      }

      if (assignment.status === 'in_progress') {
        if (assignment.mode === 'SCHEDULED') {
          // SCHEDULED: check if all grace windows have closed
          const rounds = await PatrolRound.findAll({
            where: { assignmentId: assignment.id, status: { [Op.notIn]: ['cancelled'] } },
            attributes: ['endsAt', 'graceMinutes']
          })
          if (rounds.length > 0) {
            const lastGraceEnd = rounds.reduce((max, r) => {
              const ge = new Date(r.endsAt).getTime() + r.graceMinutes * 60000
              return ge > max ? ge : max
            }, 0)
            if (now > lastGraceEnd) {
              // Grace windows closed - compute final status from progress
              const { computeSlotStatus } = await import('../utils/rounds.js')
              const allRounds = await PatrolRound.findAll({
                where: { assignmentId: assignment.id, status: { [Op.notIn]: ['cancelled'] } }
              })
              let doneCount = 0
              for (const r of allRounds) {
                const cps = await RoundCheckpoint.findAll({ where: { roundId: r.id } })
                const s = computeSlotStatus(r, cps, now)
                if (s === 'completed' || s === 'completed_late') doneCount++
              }
              if (doneCount === allRounds.length) {
                liveStatus = 'completed'
              } else if (doneCount > 0) {
                liveStatus = 'partial'
              } else {
                liveStatus = 'missed'
              }
            }
          }
        } else if (assignment.mode === 'FREE') {
          // FREE: shift ends when endsAt passes (no grace)
          if (now > new Date(assignment.endsAt)) {
            const totalScans = progress.completed || 0
            liveStatus = totalScans === 0 ? 'missed' : 'partial'
          }
        }
      }

      return {
        ...assignment.toJSON(),
        status: liveStatus,  // Override with computed status
        guardName:   guard?.name || 'Unknown',
        checkpoints: checkpoints.map(c => c.checkpointId),
        progress,
        ...displayFields
      }
    }))

    res.json({ assignments: enriched })
  } catch (error) {
    console.error('Error getting assignments:', error)
    res.status(500).json({ error: 'Failed to get assignments' })
  }
}

/**
 * Cancel an assignment
 */
export async function cancelAssignment(req, res) {
  const transaction = await sequelize.transaction()
  
  try {
    const { id } = req.params
    const { reason } = req.body
    
    // Get branch admin ID
    const { getBranchAdminId } = await import('../utils/access.js')
    const branchAdminId = await getBranchAdminId(req.user)
    
    const assignment = await Assignment.findOne({
      where: { 
        id, 
        adminId: branchAdminId  // Ensure it's in this branch
      },
      transaction
    })
    
    if (!assignment) {
      await transaction.rollback()
      return res.status(404).json({ error: 'Assignment not found' })
    }
    
    if (assignment.status === 'cancelled') {
      await transaction.rollback()
      return res.status(400).json({ error: 'Assignment is already cancelled' })
    }
    
    // Cancel all pending rounds
    await PatrolRound.update(
      { status: 'cancelled' },
      {
        where: {
          assignmentId: id,
          status: 'pending'
        },
        transaction
      }
    )
    
    // Update assignment with cancellation audit
    await assignment.update({
      status: 'cancelled',
      cancelledReason: reason || 'Cancelled by supervisor',
      cancelledBy: req.user.id  // Track who cancelled it
    }, { transaction })
    
    // Log activity
    await logActivity(transaction, {
      adminId:    branchAdminId,
      actorId:    req.user.id,
      actorRole:  req.user.role,
      action:     'assignment.cancel',
      targetType: 'assignment',
      targetId:   assignment.id,
      reason:     reason || 'Cancelled by supervisor'
    })
    
    await transaction.commit()
    
    // Trigger open rounds generation for SCHEDULED mode (non-blocking)
    const admin = await getAdminById(branchAdminId)
    if (admin && admin.patrolMode === 'SCHEDULED') {
      triggerOpenRoundsGeneration().catch(err => 
        console.error('Error triggering open rounds generation:', err)
      )
    }
    
    res.json({
      message: 'Assignment cancelled successfully',
      assignment: assignment.toJSON()
    })
  } catch (error) {
    await transaction.rollback()
    console.error('Error cancelling assignment:', error)
    res.status(500).json({ error: 'Failed to cancel assignment' })
  }
}

/**
 * Calculate assignment status based on rounds (for mid-shift handover)
 * - all done (on time or late) = completed
 * - some done = partial  
 * - none = missed
 * - if last round still in grace, return null (wait for it to close)
 */
async function calculateAssignmentStatus(assignmentId, transaction) {
  const rounds = await PatrolRound.findAll({
    where: {
      assignmentId,
      status: { [Op.notIn]: ['cancelled'] } // Don't count cancelled rounds
    },
    transaction
  })
  
  if (rounds.length === 0) {
    return 'partial' // No rounds to evaluate
  }
  
  const now = new Date()
  
  // Check if the last round is still in its grace period
  const sortedRounds = rounds.sort((a, b) => new Date(b.endsAt) - new Date(a.endsAt))
  const lastRound = sortedRounds[0]
  const graceEnd = new Date(lastRound.endsAt).getTime() + (lastRound.graceMinutes * 60000)
  
  if (now < new Date(graceEnd)) {
    return null // Wait for grace period to end
  }
  
  // Count round statuses
  const completed = rounds.filter(r => r.status === 'completed' || r.status === 'completed_late').length
  const total = rounds.length
  
  if (completed === total) {
    return 'completed'
  } else if (completed > 0) {
    return 'partial'
  } else {
    return 'missed'
  }
}

/**
 * Get unscanned checkpoints for a FREE mode assignment
 */
async function getUnscannedCheckpoints(assignmentId, transaction) {
  // Get all checkpoints for this assignment
  const assignmentCheckpoints = await AssignmentCheckpoint.findAll({
    where: { assignmentId },
    transaction
  })
  
  // Get the rounds for this assignment
  const rounds = await PatrolRound.findAll({
    where: {
      assignmentId,
      status: { [Op.notIn]: ['cancelled'] }
    },
    transaction
  })
  
  if (rounds.length === 0) {
    return assignmentCheckpoints.map(c => c.checkpointId)
  }
  
  // For each checkpoint, check if it has been scanned in any round
  const unscanned = []
  
  for (const cp of assignmentCheckpoints) {
    let isScanned = false
    
    for (const round of rounds) {
      const roundCheckpoint = await RoundCheckpoint.findOne({
        where: {
          roundId: round.id,
          checkpointId: cp.checkpointId,
          scanId: { [Op.ne]: null } // Has a scan
        },
        transaction
      })
      
      if (roundCheckpoint) {
        isScanned = true
        break
      }
    }
    
    if (!isScanned) {
      unscanned.push(cp.checkpointId)
    }
  }
  
  return unscanned
}

/**
 * Get rounds for a specific assignment
 */
export async function getAssignmentRounds(req, res) {
  try {
    const { id } = req.params
    
    // Get branch admin ID
    const { getBranchAdminId } = await import('../utils/access.js')
    const branchAdminId = await getBranchAdminId(req.user)
    
    // Verify assignment exists and belongs to branch
    const assignment = await Assignment.findOne({
      where: { 
        id, 
        adminId: branchAdminId 
      }
    })
    
    if (!assignment) {
      return res.status(404).json({ error: 'Assignment not found' })
    }
    
    // Get all rounds for this assignment
    const rounds = await PatrolRound.findAll({
      where: { assignmentId: id },
      order: [['startsAt', 'ASC']]
    })
    
    // Enrich rounds with checkpoint progress and live status
    const { computeSlotStatus } = await import('../utils/rounds.js')
    const now = new Date()

    const enrichedRounds = await Promise.all(rounds.map(async (round, idx) => {
      const roundCheckpoints = await RoundCheckpoint.findAll({
        where: { roundId: round.id }
      })

      const completed = roundCheckpoints.filter(rc => rc.scanId !== null).length
      const total = roundCheckpoints.length
      // Use live computed status (no cron required)
      const liveStatus = computeSlotStatus(round, roundCheckpoints, now)

      return {
        ...round.toJSON(),
        status: liveStatus,
        slotNumber: idx + 1,
        progress: {
          completed,
          total,
          percentage: total > 0 ? Math.round((completed / total) * 100) : 0
        }
      }
    }))
    
    res.json({ rounds: enrichedRounds })
  } catch (error) {
    console.error('Error getting assignment rounds:', error)
    res.status(500).json({ error: 'Failed to get rounds' })
  }
}

/**
 * Reassign to another guard (before shift or mid-shift handover)
 */
export async function reassignAssignment(req, res) {
  try {
    const { id } = req.params
    const { newGuardId, notes } = req.body
    
    console.log('[reassignAssignment] Request:', { id, newGuardId, notes, user: req.user })
    
    // Get branch admin ID
    const { getBranchAdminId } = await import('../utils/access.js')
    const branchAdminId = await getBranchAdminId(req.user)
    
    if (!newGuardId) {
      console.log('[reassignAssignment] Error: newGuardId is required')
      return res.status(400).json({ error: 'newGuardId is required' })
    }
    
    // Check if new guard exists and belongs to the branch (before transaction)
    const newGuard = await getGuardById(Number(newGuardId))
    if (!newGuard) {
      return res.status(404).json({ error: 'New guard not found' })
    }
    
    // Guards have no adminId; they belong to a branch through their supervisor
    const { getAccessibleGuardIds } = await import('../utils/access.js')
    const accessibleGuardIds = await getAccessibleGuardIds(req.user, branchAdminId)
    if (!accessibleGuardIds.includes(newGuard.id)) {
      return res.status(403).json({ error: 'New guard belongs to different branch' })
    }
    
    // Check if new guard has overlapping assignments (before transaction)
    const { getAccessibleAdminIds } = await import('../utils/access.js')
    const { checkGuardOverlap } = await import('../utils/assignment-validator.js')
    const accessibleAdminIds = await getAccessibleAdminIds(req.user, branchAdminId)
    
    // Start transaction AFTER validation checks
    const transaction = await sequelize.transaction()
    
    try {
      const assignment = await Assignment.findOne({
        where: { 
          id, 
          adminId: branchAdminId  // Ensure it's in this branch
        },
        transaction
      })
      
      if (!assignment) {
        await transaction.rollback()
        return res.status(404).json({ error: 'Assignment not found' })
      }
      
      if (assignment.guardId === Number(newGuardId)) {
        await transaction.rollback()
        return res.status(400).json({ error: 'New guard is the same as current guard' })
      }
      
      if (assignment.status === 'cancelled') {
        await transaction.rollback()
        return res.status(400).json({ error: 'Cannot reassign a cancelled assignment' })
      }
      
      if (assignment.status === 'completed') {
        await transaction.rollback()
        return res.status(400).json({ error: 'Cannot reassign a completed assignment' })
      }
      
      // Check overlap within transaction
      const overlapCheck = await checkGuardOverlap(
        Number(newGuardId),
        accessibleAdminIds,
        assignment.startsAt,
        assignment.endsAt,
        assignment.id,
        transaction
      )
      
      if (overlapCheck.hasOverlap) {
        await transaction.rollback()
        return res.status(409).json({ 
          error: 'New guard already has an assignment during this time period',
          conflictingAssignment: {
            id: overlapCheck.conflictingAssignment.id,
            startsAt: overlapCheck.conflictingAssignment.startsAt,
            endsAt: overlapCheck.conflictingAssignment.endsAt
          }
        })
      }
    
    const now = new Date()
    const assignmentStart = new Date(assignment.startsAt)
    const assignmentEnd = new Date(assignment.endsAt)
    
    // Case 1: Assignment hasn't started yet (upcoming)
    if (now < assignmentStart) {
      // Simple reassignment: just change the guard
      const previousGuardId = assignment.guardId
      await assignment.update({
        guardId: newGuardId,
        notes: `${assignment.notes || ''}\nReassigned to guard ${newGuardId} before shift started`
      }, { transaction })
      
      // Update all rounds to have no assignment (they'll become the new guard's rounds)
      // Actually, we need to cancel old rounds and create new ones
      await PatrolRound.update(
        { status: 'cancelled' },
        {
          where: { assignmentId: id },
          transaction
        }
      )
      
      // Get checkpoints
      const checkpoints = await AssignmentCheckpoint.findAll({
        where: { assignmentId: id },
        transaction
      })
      const checkpointIds = checkpoints.map(c => c.checkpointId)
      
      // Regenerate rounds for new guard
      if (assignment.mode === 'FREE') {
        await generateFreeRounds(assignment, checkpointIds, transaction)
      } else {
        await generateScheduledRounds(assignment, checkpointIds, assignment.scheduleSnapshot, transaction)
      }
      
      // Log activity
      await logActivity(transaction, {
        adminId:    branchAdminId,
        actorId:    req.user.id,
        actorRole:  req.user.role,
        action:     'assignment.reassign',
        targetType: 'assignment',
        targetId:   assignment.id,
        details: {
          from: previousGuardId,
          to: newGuardId,
          timing: 'before_start'
        },
        reason: notes || `Reassigned before shift started`
      })
      
      await transaction.commit()
      
      return res.json({
        message: 'Assignment reassigned successfully (before shift start)',
        assignment: assignment.toJSON()
      })
    }
    
    // Case 2: Assignment is in progress - need to split
    let splitBoundary = now
    
    // For SCHEDULED mode, find the next slot boundary
    if (assignment.mode === 'SCHEDULED' && assignment.scheduleSnapshot) {
      const { generateSlots } = await import('../utils/schedule.js')
      const { createRoundsFromSlots } = await import('../utils/slot-to-round.js')
      
      const slots = generateSlots({
        startTime: assignment.scheduleSnapshot.startTime,
        endTime: assignment.scheduleSnapshot.endTime,
        frequencyMinutes: assignment.scheduleSnapshot.frequencyMinutes
      })
      
      // Generate all rounds for this assignment period
      const { rounds: allRounds } = createRoundsFromSlots(
        slots,
        assignmentStart,
        assignmentEnd,
        assignment.scheduleSnapshot.graceMinutes || 10
      )
      
      // Find the next round that starts after now
      const nextRound = allRounds.find(r => new Date(r.startsAt) > now)
      
      if (nextRound) {
        splitBoundary = new Date(nextRound.startsAt)
      } else {
        // No future rounds, can't reassign
        await transaction.rollback()
        return res.status(400).json({ 
          error: 'No future rounds available for reassignment. Assignment is nearly complete.' 
        })
      }
    }
    
    // Ensure split boundary is not after assignment end
    if (splitBoundary >= assignmentEnd) {
      await transaction.rollback()
      return res.status(400).json({ 
        error: 'Cannot reassign - assignment is about to end or has ended.' 
      })
    }
    
    // End current assignment at boundary
    const originalEnd = assignment.endsAt
    await assignment.update({
      endsAt: splitBoundary,
      notes: `${assignment.notes || ''}\nReassigned to guard ${newGuardId} at ${now.toISOString()} (split at ${splitBoundary.toISOString()})`
    }, { transaction })
    
    // Cancel all future rounds of old assignment (after split boundary)
    await PatrolRound.update(
      { status: 'cancelled' },
      {
        where: {
          assignmentId: id,
          startsAt: { [Op.gte]: splitBoundary }
        },
        transaction
      }
    )
    
    // Calculate status for the original assignment based on completed rounds
    const calculatedStatus = await calculateAssignmentStatus(id, transaction)
    if (calculatedStatus) {
      // Update status only if not null (null = last round still in grace period)
      await assignment.update({ status: calculatedStatus }, { transaction })
    } else {
      // Last round still in grace period, leave as 'in_progress' for now
      await assignment.update({ status: 'in_progress' }, { transaction })
    }
    
    // Get checkpoints for new assignment
    const checkpoints = await AssignmentCheckpoint.findAll({
      where: { assignmentId: id },
      transaction
    })
    let checkpointIds = checkpoints.map(c => c.checkpointId)
    
    // For FREE mode, only give new guard unscanned checkpoints
    if (assignment.mode === 'FREE') {
      const unscannedCheckpointIds = await getUnscannedCheckpoints(id, transaction)
      
      if (unscannedCheckpointIds.length === 0) {
        await transaction.rollback()
        return res.status(400).json({
          error: 'All checkpoints have already been scanned. No assignment needed for new guard.',
          originalAssignment: {
            id: assignment.id,
            guardId: assignment.guardId,
            status: assignment.status
          }
        })
      }
      
      checkpointIds = unscannedCheckpointIds
    }
    
    // Create new assignment for replacement guard (from split boundary to original end)
    const newAssignment = await Assignment.create({
      adminId: branchAdminId,  // Use branch admin ID
      guardId: newGuardId,
      startsAt: splitBoundary,
      endsAt: originalEnd,
      mode: assignment.mode,
      scheduleSnapshot: assignment.scheduleSnapshot,
      status: splitBoundary <= now ? 'in_progress' : 'upcoming',
      replacesAssignmentId: assignment.id,
      notes: notes || `Taking over from guard ${assignment.guardId} at ${splitBoundary.toISOString()}`,
      createdBy: req.user.id,  // Track who created reassignment
      supervisorId: req.user.role === 'supervisor' ? req.user.id : null  // Track supervisor if applicable
    }, { transaction })
    
    // Link checkpoints
    const newAssignmentCheckpoints = checkpointIds.map(cpId => ({
      assignmentId: newAssignment.id,
      checkpointId: String(cpId)
    }))
    
    await AssignmentCheckpoint.bulkCreate(newAssignmentCheckpoints, { transaction })
    
    // Generate rounds for new assignment
    if (assignment.mode === 'FREE') {
      await generateFreeRounds(newAssignment, checkpointIds, transaction)
    } else {
      await generateScheduledRounds(newAssignment, checkpointIds, assignment.scheduleSnapshot, transaction)
    }
    
    // Log activity
    await logActivity(transaction, {
      adminId:    branchAdminId,
      actorId:    req.user.id,
      actorRole:  req.user.role,
      action:     'assignment.reassign',
      targetType: 'assignment',
      targetId:   assignment.id,
      details: {
        from: assignment.guardId,
        to: newGuardId,
        timing: 'mid_shift',
        splitBoundary: splitBoundary.toISOString(),
        newAssignmentId: newAssignment.id
      },
      reason: notes || `Mid-shift reassignment at ${splitBoundary.toISOString()}`
    })
    
    await transaction.commit()
    
    // Trigger open rounds regeneration for SCHEDULED mode (non-blocking)
    if (assignment.mode === 'SCHEDULED') {
      triggerOpenRoundsGeneration().catch(err => 
        console.error('Error triggering open rounds generation:', err)
      )
    }
    
    res.json({
      message: 'Assignment reassigned successfully (split at slot boundary)',
      originalAssignment: {
        id: assignment.id,
        guardId: assignment.guardId,
        endsAt: assignment.endsAt,
        status: assignment.status
      },
      newAssignment: {
        id: newAssignment.id,
        guardId: newAssignment.guardId,
        startsAt: newAssignment.startsAt,
        endsAt: newAssignment.endsAt,
        status: newAssignment.status
      },
      splitBoundary: splitBoundary.toISOString()
    })
  } catch (error) {
    await transaction.rollback()
    console.error('Error reassigning assignment:', error)
    res.status(500).json({ error: 'Failed to reassign assignment' })
  }
  } catch (error) {
    // Outer catch for validation errors before transaction
    console.error('Error in reassignAssignment validation:', error)
    if (!res.headersSent) {
      res.status(500).json({ error: 'Failed to reassign assignment: ' + error.message })
    }
  }
}


/**
 * Update an existing assignment
 * PATCH /api/assignments/:id
 * 
 * Allowed updates depend on assignment status:
 * - Upcoming: guard, start, end, checkpoints, notes
 * - Active: end, checkpoints, notes (guard change uses reassign)
 * - Ended/Cancelled: notes only
 */
export async function updateAssignment(req, res) {
  const transaction = await sequelize.transaction()
  
  try {
    const { id } = req.params
    const updates = req.body
    
    console.log('[updateAssignment] Request:', { id, updates, user: req.user })
    
    // Get branch admin ID
    const { getBranchAdminId } = await import('../utils/access.js')
    const branchAdminId = await getBranchAdminId(req.user)
    
    // Get existing assignment
    const assignment = await Assignment.findByPk(id, { transaction })
    
    if (!assignment) {
      await transaction.rollback()
      return res.status(404).json({ error: 'Assignment not found' })
    }
    
    // Check permissions
    if (assignment.adminId !== branchAdminId && req.user.role !== 'super-admin') {
      await transaction.rollback()
      return res.status(403).json({ error: 'Access denied: Assignment belongs to different branch' })
    }
    
    // Validate what can be edited based on status
    const { validateStatusPermissions, validateShiftDuration, checkGuardOverlap, validateCheckpoints } = await import('../utils/assignment-validator.js')
    
    const permissionCheck = validateStatusPermissions(assignment.status, updates)
    if (!permissionCheck.valid) {
      await transaction.rollback()
      return res.status(400).json({ 
        error: permissionCheck.error,
        allowedFields: permissionCheck.allowedFields,
        disallowedFields: permissionCheck.disallowedFields
      })
    }
    
    // Store old values for activity log
    const oldValues = {
      guardId: assignment.guardId,
      startsAt: assignment.startsAt,
      endsAt: assignment.endsAt,
      notes: assignment.notes
    }
    
    // Get old checkpoint IDs
    const oldCheckpoints = await AssignmentCheckpoint.findAll({
      where: { assignmentId: id },
      transaction
    })
    oldValues.checkpointIds = oldCheckpoints.map(ac => ac.checkpointId)
    
    // Track what actually changed
    const changes = {}
    const warnings = []
    
    // Validate and apply updates
    
    // 1. Guard ID (only for upcoming assignments)
    if (updates.guardId && updates.guardId !== assignment.guardId) {
      const guard = await getGuardById(updates.guardId)
      if (!guard) {
        await transaction.rollback()
        return res.status(404).json({ error: 'Guard not found' })
      }
      
      const { getAccessibleGuardIds } = await import('../utils/access.js')
      const accessibleGuardIds = await getAccessibleGuardIds(req.user, branchAdminId)
      if (!accessibleGuardIds.includes(guard.id)) {
        await transaction.rollback()
        return res.status(403).json({ error: 'Guard belongs to different branch' })
      }
      
      changes.guardId = { from: oldValues.guardId, to: updates.guardId }
      assignment.guardId = updates.guardId
    }
    
    // 2. Start time (only for upcoming assignments)
    if (updates.startsAt && updates.startsAt !== assignment.startsAt.toISOString()) {
      changes.startsAt = { from: oldValues.startsAt, to: updates.startsAt }
      assignment.startsAt = new Date(updates.startsAt)
    }
    
    // 3. End time
    if (updates.endsAt && updates.endsAt !== assignment.endsAt.toISOString()) {
      changes.endsAt = { from: oldValues.endsAt, to: updates.endsAt }
      assignment.endsAt = new Date(updates.endsAt)
    }
    
    // Validate duration if start or end changed
    if (changes.startsAt || changes.endsAt) {
      const durationCheck = validateShiftDuration(assignment.startsAt, assignment.endsAt)
      
      if (!durationCheck.valid) {
        await transaction.rollback()
        return res.status(400).json({ error: durationCheck.error })
      }
      
      // Show warning if > 24 hours but allow it
      if (durationCheck.warnings) {
        warnings.push(...durationCheck.warnings)
      }
    }
    
    // Check for overlaps if guard or time changed
    if (changes.guardId || changes.startsAt || changes.endsAt) {
      const { getAccessibleAdminIds } = await import('../utils/access.js')
      const accessibleAdminIds = await getAccessibleAdminIds(req.user, branchAdminId)
      
      const overlapCheck = await checkGuardOverlap(
        assignment.guardId,
        accessibleAdminIds,  // Pass array of accessible admin IDs
        assignment.startsAt,
        assignment.endsAt,
        assignment.id,
        transaction
      )
      
      if (overlapCheck.hasOverlap) {
        await transaction.rollback()
        return res.status(409).json({ 
          error: 'Guard already has assignment during this time',
          conflictingAssignment: {
            id: overlapCheck.conflictingAssignment.id,
            startsAt: overlapCheck.conflictingAssignment.startsAt,
            endsAt: overlapCheck.conflictingAssignment.endsAt
          }
        })
      }
    }
    
    // 4. Checkpoints
    let checkpointIds = oldValues.checkpointIds
    if (updates.checkpointIds && Array.isArray(updates.checkpointIds)) {
      // Validate checkpoints - skip branch validation for supervisors
      const allCheckpoints = await getAllCheckpoints()
      
      const checkpointValidation = validateCheckpoints(updates.checkpointIds, null, allCheckpoints)
      if (!checkpointValidation.valid) {
        await transaction.rollback()
        return res.status(400).json({ 
          error: checkpointValidation.error,
          invalidCheckpoints: checkpointValidation.invalidCheckpoints
        })
      }
      
      // Check if checkpoints actually changed
      const oldIds = oldValues.checkpointIds.sort()
      const newIds = updates.checkpointIds.map(String).sort()
      
      if (JSON.stringify(oldIds) !== JSON.stringify(newIds)) {
        changes.checkpointIds = { from: oldIds, to: newIds }
        checkpointIds = updates.checkpointIds
        
        // Delete old checkpoint associations
        await AssignmentCheckpoint.destroy({
          where: { assignmentId: id },
          transaction
        })
        
        // Create new checkpoint associations
        const newAssignmentCheckpoints = updates.checkpointIds.map(cpId => ({
          assignmentId: id,
          checkpointId: String(cpId)
        }))
        
        await AssignmentCheckpoint.bulkCreate(newAssignmentCheckpoints, { transaction })
      }
    }
    
    // 5. Notes
    if (updates.notes !== undefined && updates.notes !== assignment.notes) {
      changes.notes = { from: oldValues.notes, to: updates.notes }
      assignment.notes = updates.notes
    }
    
    // Check if anything actually changed
    if (Object.keys(changes).length === 0) {
      console.log('[updateAssignment] No changes detected, rolling back')
      await transaction.rollback()
      return res.status(200).json({ 
        message: 'No changes detected',
        assignment: assignment.toJSON()
      })
    }
    
    console.log('[updateAssignment] Saving assignment with changes:', changes)
    console.log('[updateAssignment] Assignment before save:', assignment.toJSON())
    
    // Save assignment
    await assignment.save({ transaction })
    
    console.log('[updateAssignment] Assignment saved successfully')
    
    // Rebuild rounds if needed
    let rebuiltRounds = null
    const { needsRoundRebuild, rebuildAssignmentRounds } = await import('../utils/round-rebuilder.js')
    
    if (needsRoundRebuild(assignment, updates)) {
      console.log('[updateAssignment] Rebuilding rounds...')
      
      // Get schedule config
      const scheduleConfig = await ScheduleConfig.findOne({
        where: { adminId: branchAdminId },
        transaction
      })
      
      const config = scheduleConfig ? scheduleConfig.toJSON() : {
        startTime: '06:00',
        endTime: '18:00',
        frequencyMinutes: 60,
        graceMinutes: 10
      }
      
      // Rebuild rounds
      rebuiltRounds = await rebuildAssignmentRounds(
        assignment,
        { ...assignment.toJSON(), ...oldValues }, // old assignment
        checkpointIds,
        config,
        transaction
      )
      
      console.log('[updateAssignment] Rounds rebuilt:', rebuiltRounds)
    }
    
    // Log activity
    await logActivity(transaction, {
      adminId: branchAdminId,
      actorId: req.user.id,
      actorRole: req.user.role,
      action: 'assignment.edit',
      targetType: 'assignment',
      targetId: id,
      details: {
        changes,
        rebuiltRounds: rebuiltRounds ? {
          deleted: rebuiltRounds.deleted,
          created: rebuiltRounds.created,
          kept: rebuiltRounds.kept,
          updated: rebuiltRounds.updated
        } : null
      }
    })
    
    console.log('[updateAssignment] Committing transaction')
    await transaction.commit()
    console.log('[updateAssignment] Transaction committed successfully')
    
    // Calculate updated progress
    const progress = await getAssignmentProgress(id)
    
    // Return response
    console.log('[updateAssignment] Returning success response')
    return res.status(200).json({
      assignment: {
        ...assignment.toJSON(),
        progress
      },
      changes,
      rebuiltRounds: rebuiltRounds ? {
        deleted: rebuiltRounds.deleted,
        created: rebuiltRounds.created,
        kept: rebuiltRounds.kept,
        updated: rebuiltRounds.updated
      } : null,
      warnings
    })
    
  } catch (error) {
    await transaction.rollback()
    console.error('[updateAssignment] Error:', error)
    return res.status(500).json({ 
      error: 'Failed to update assignment: ' + error.message 
    })
  }
}


/**
 * Delete an assignment
 * Deletes the assignment and all associated rounds
 * Makes the guard unassigned
 */
export async function deleteAssignment(req, res) {
  const transaction = await sequelize.transaction()
  
  try {
    const { id } = req.params
    
    // Get branch admin ID
    const { getBranchAdminId } = await import('../utils/access.js')
    const branchAdminId = await getBranchAdminId(req.user)
    
    const assignment = await Assignment.findOne({
      where: { 
        id, 
        adminId: branchAdminId  // Ensure it's in this branch
      },
      transaction
    })
    
    if (!assignment) {
      await transaction.rollback()
      return res.status(404).json({ error: 'Assignment not found' })
    }
    
    // Store assignment details for logging before deletion
    const assignmentDetails = {
      id: assignment.id,
      guardId: assignment.guardId,
      status: assignment.status,
      startsAt: assignment.startsAt,
      endsAt: assignment.endsAt,
      mode: assignment.mode
    }
    
    // Get round count before deletion
    const roundCount = await PatrolRound.count({
      where: { assignmentId: id },
      transaction
    })
    
    // Delete round checkpoints first (foreign key constraint)
    await sequelize.query(
      `DELETE FROM round_checkpoints WHERE round_id IN (SELECT id FROM patrol_rounds WHERE assignment_id = :assignmentId)`,
      {
        replacements: { assignmentId: id },
        transaction
      }
    )
    
    // Delete patrol rounds
    await PatrolRound.destroy({
      where: { assignmentId: id },
      transaction
    })
    
    // Delete assignment checkpoints
    await AssignmentCheckpoint.destroy({
      where: { assignmentId: id },
      transaction
    })
    
    // Delete the assignment itself
    await assignment.destroy({ transaction })
    
    // Log activity
    await logActivity(transaction, {
      adminId:    branchAdminId,
      actorId:    req.user.id,
      actorRole:  req.user.role,
      action:     'assignment.delete',
      targetType: 'assignment',
      targetId:   assignmentDetails.id,
      details:    {
        ...assignmentDetails,
        roundsDeleted: roundCount
      }
    })
    
    await transaction.commit()
    
    // Trigger open rounds generation for SCHEDULED mode (non-blocking)
    const admin = await getAdminById(branchAdminId)
    if (admin && admin.patrolMode === 'SCHEDULED') {
      triggerOpenRoundsGeneration().catch(err => 
        console.error('Error triggering open rounds generation:', err)
      )
    }
    
    res.json({
      message: 'Assignment deleted successfully',
      deleted: {
        assignmentId: assignmentDetails.id,
        guardId: assignmentDetails.guardId,
        roundsDeleted: roundCount
      }
    })
  } catch (error) {
    await transaction.rollback()
    console.error('Error deleting assignment:', error)
    res.status(500).json({ error: 'Failed to delete assignment' })
  }
}
