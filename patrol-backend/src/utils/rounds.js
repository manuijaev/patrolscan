// Round generation and management utilities
import { generateSlots } from './schedule.js'
import Assignment from '../db/models/Assignment.js'
import PatrolRound from '../db/models/PatrolRound.js'
import RoundCheckpoint from '../db/models/RoundCheckpoint.js'
import AssignmentCheckpoint from '../db/models/AssignmentCheckpoint.js'
import { getAllCheckpoints } from '../db/models/index.js'
import { Op } from 'sequelize'

/**
 * Compute closesAt for an assignment
 * - SCHEDULED: returns the later of endsAt or the last slot's end + grace
 * - FREE: returns endsAt (no grace)
 * 
 * @param {Object} assignment - Assignment model instance with mode, endsAt
 * @param {Array} rounds - Array of PatrolRound instances for this assignment
 * @returns {Date} The timestamp when scans are no longer accepted
 */
export function computeClosesAt(assignment, rounds = []) {
  if (assignment.mode === 'FREE') {
    // FREE mode: no grace period, closes at shift end
    return new Date(assignment.endsAt)
  }

  // SCHEDULED mode: find the latest grace-end across all slots
  if (rounds.length === 0) {
    // No slots yet, fall back to shift end
    return new Date(assignment.endsAt)
  }

  const lastGraceEnd = rounds.reduce((max, round) => {
    const roundEnd = new Date(round.endsAt).getTime()
    const graceEnd = roundEnd + (round.graceMinutes || 0) * 60000
    return graceEnd > max ? graceEnd : max
  }, new Date(assignment.endsAt).getTime())

  return new Date(lastGraceEnd)
}

/**
 * Generate rounds for a FREE mode assignment
 * Creates one round covering the entire shift
 */
export async function generateFreeRounds(assignment, checkpointIds, transaction) {
  const rounds = []
  
  // FREE mode: one round covering the whole shift, grace = 0
  const round = await PatrolRound.create({
    adminId: assignment.adminId,
    assignmentId: assignment.id,
    startsAt: assignment.startsAt,
    endsAt: assignment.endsAt,
    graceMinutes: 0,
    status: 'pending'
  }, { transaction })
  
  // Add checkpoints to this round
  const roundCheckpoints = checkpointIds.map(cpId => ({
    roundId: round.id,
    checkpointId: String(cpId),
    scanId: null,
    onTime: null,
    scannedAt: null
  }))
  
  await RoundCheckpoint.bulkCreate(roundCheckpoints, { transaction })
  
  rounds.push(round)
  return rounds
}

/**
 * Generate rounds for a SCHEDULED mode assignment
 * Creates one round per slot within the assignment timeframe
 */
export async function generateScheduledRounds(assignment, checkpointIds, scheduleConfig, transaction) {
  const rounds = []
  
  // Generate slots based on schedule
  const slots = generateSlots({
    startTime: scheduleConfig.startTime,
    endTime: scheduleConfig.endTime,
    frequencyMinutes: scheduleConfig.frequencyMinutes
  })
  
  // Filter slots that fall within the assignment timeframe
  // Slots are templates (time-of-day), we need to map them to actual dates
  const assignmentStart = new Date(assignment.startsAt)
  const assignmentEnd = new Date(assignment.endsAt)
  
  // Generate rounds for each slot within the assignment period
  const { createRoundsFromSlots } = await import('./slot-to-round.js')
  const { rounds: actualRounds, warnings } = createRoundsFromSlots(
    slots, assignmentStart, assignmentEnd, scheduleConfig.graceMinutes || 10
  )

  // Create database entries for each round
  for (const roundData of actualRounds) {
    const round = await PatrolRound.create({
      adminId: assignment.adminId,
      assignmentId: assignment.id,
      startsAt: roundData.startsAt,
      endsAt: roundData.endsAt,
      graceMinutes: roundData.graceMinutes,
      status: 'pending'
    }, { transaction })

    const roundCheckpoints = checkpointIds.map(cpId => ({
      roundId: round.id,
      checkpointId: String(cpId),
      scanId: null,
      onTime: null,
      scannedAt: null
    }))

    await RoundCheckpoint.bulkCreate(roundCheckpoints, { transaction })
    rounds.push(round)
  }

  // Return both rounds array and alignment warnings so callers can surface them
  return { rounds, warnings }
}

/**
 * Generate open rounds for SCHEDULED mode
 * Reconciles existing open rounds - deletes obsolete ones and creates missing ones
 * 
 * Open rounds include checkpoints not assigned to any guard for a given slot
 * 
 * SAFETY: Never modifies or deletes rounds that have already started or have scans
 */
export async function generateOpenRounds(adminId, scheduleConfig, startDate, endDate, transaction) {
  // Get all active checkpoints for this branch (admin_id, not created_by!)
  const allCheckpoints = await getAllCheckpoints()
  // Filter by adminId (Sequelize camelCase mapping for admin_id column)
  const adminCheckpoints = allCheckpoints.filter(cp => cp.adminId === adminId)
  
  // Generate slots
  const slots = generateSlots({
    startTime: scheduleConfig.startTime,
    endTime: scheduleConfig.endTime,
    frequencyMinutes: scheduleConfig.frequencyMinutes
  })
  
  // Convert slots to actual date/time rounds
  const { createRoundsFromSlots } = await import('./slot-to-round.js')
  const { rounds: actualRounds } = createRoundsFromSlots(slots, startDate, endDate, scheduleConfig.graceMinutes || 10)
  
  const now = new Date()
  const openRounds = []
  
  // Track which open rounds should exist
  const expectedOpenRoundKeys = new Set()
  
  for (const roundData of actualRounds) {
    // Skip rounds that have already started - SAFETY: never modify started rounds
    if (new Date(roundData.startsAt) < now) {
      continue
    }
    
    // Find checkpoints that are NOT assigned to any guard for this time slot
    const assignedCheckpointIds = await getAssignedCheckpointsForSlot(
      adminId,
      roundData.startsAt,
      roundData.endsAt,
      transaction
    )
    
    const unassignedCheckpoints = adminCheckpoints
      .filter(cp => !assignedCheckpointIds.includes(String(cp.id)))
      .map(cp => cp.id)
    
    // Create a unique key for this round slot
    const roundKey = `${roundData.startsAt.getTime()}_${roundData.endsAt.getTime()}`
    
    if (unassignedCheckpoints.length > 0) {
      expectedOpenRoundKeys.add(roundKey)
    }
    
    // Check if an open round already exists for this time slot
    const existing = await PatrolRound.findOne({
      where: {
        adminId,
        assignmentId: null,
        startsAt: roundData.startsAt,
        status: { [Op.ne]: 'cancelled' }
      },
      transaction
    })
    
    if (existing) {
      // SAFETY CHECK: Never modify rounds that have started or have scans
      const hasStarted = new Date(existing.startsAt) < now
      const checkpointsWithScans = await RoundCheckpoint.count({
        where: {
          roundId: existing.id,
          scanId: { [Op.ne]: null }
        },
        transaction
      })
      
      if (hasStarted || checkpointsWithScans > 0) {
        // Keep this round as-is, don't modify it
        expectedOpenRoundKeys.add(roundKey)
        continue
      }
      
      if (unassignedCheckpoints.length === 0) {
        // All checkpoints are now assigned, delete this open round
        await RoundCheckpoint.destroy({
          where: { roundId: existing.id },
          transaction
        })
        await existing.destroy({ transaction })
        continue
      }
      
      // Update existing open round's checkpoints to match current unassigned list
      const existingCheckpoints = await RoundCheckpoint.findAll({
        where: { roundId: existing.id },
        transaction
      })
      
      const existingCheckpointIds = existingCheckpoints.map(rc => rc.checkpointId)
      
      // Find checkpoints to add (in unassigned but not in existing)
      const toAdd = unassignedCheckpoints.filter(cpId => !existingCheckpointIds.includes(String(cpId)))
      
      // Find checkpoints to remove (in existing but not in unassigned)
      const toRemove = existingCheckpointIds.filter(cpId => !unassignedCheckpoints.includes(cpId))
      
      // Remove obsolete checkpoints (only if they haven't been scanned)
      if (toRemove.length > 0) {
        await RoundCheckpoint.destroy({
          where: {
            roundId: existing.id,
            checkpointId: { [Op.in]: toRemove },
            scanId: null // SAFETY: only remove unscanned checkpoints
          },
          transaction
        })
      }
      
      // Add new checkpoints
      if (toAdd.length > 0) {
        const newCheckpoints = toAdd.map(cpId => ({
          roundId: existing.id,
          checkpointId: String(cpId),
          scanId: null,
          onTime: null,
          scannedAt: null
        }))
        await RoundCheckpoint.bulkCreate(newCheckpoints, { transaction })
      }
      
      continue // Don't count as newly created
    }
    
    if (unassignedCheckpoints.length === 0) {
      continue // No unassigned checkpoints for this slot
    }
    
    // Create new open round
    const round = await PatrolRound.create({
      adminId,
      assignmentId: null, // Open round
      startsAt: roundData.startsAt,
      endsAt: roundData.endsAt,
      graceMinutes: roundData.graceMinutes,
      status: 'pending'
    }, { transaction })
    
    // Add unassigned checkpoints to this round
    const roundCheckpoints = unassignedCheckpoints.map(cpId => ({
      roundId: round.id,
      checkpointId: String(cpId),
      scanId: null,
      onTime: null,
      scannedAt: null
    }))
    
    await RoundCheckpoint.bulkCreate(roundCheckpoints, { transaction })
    
    openRounds.push(round)
  }
  
  // Delete obsolete open rounds (ones that are in future but shouldn't exist anymore)
  // This handles cases where schedule changed or mode switched to FREE
  const existingOpenRounds = await PatrolRound.findAll({
    where: {
      adminId,
      assignmentId: null,
      startsAt: { [Op.gte]: now },
      status: 'pending'
    },
    transaction
  })
  
  for (const openRound of existingOpenRounds) {
    const roundKey = `${new Date(openRound.startsAt).getTime()}_${new Date(openRound.endsAt).getTime()}`
    
    // If this round is not in our expected set, it's obsolete
    if (!expectedOpenRoundKeys.has(roundKey)) {
      // SAFETY CHECK: Never delete rounds with scans
      const checkpointsWithScans = await RoundCheckpoint.count({
        where: {
          roundId: openRound.id,
          scanId: { [Op.ne]: null }
        },
        transaction
      })
      
      if (checkpointsWithScans > 0) {
        // Keep this round, it has scans
        continue
      }
      
      // Delete the round's checkpoints first
      await RoundCheckpoint.destroy({
        where: { roundId: openRound.id },
        transaction
      })
      
      // Delete the round
      await openRound.destroy({ transaction })
    }
  }
  
  return openRounds
}

/**
 * Get checkpoint IDs that are assigned to guards for a specific time slot
 */
async function getAssignedCheckpointsForSlot(adminId, slotStart, slotEnd, transaction) {
  // Find assignments that overlap with this slot
  const assignments = await Assignment.findAll({
    where: {
      adminId,
      status: { [Op.notIn]: ['cancelled'] },
      startsAt: { [Op.lte]: slotEnd },
      endsAt: { [Op.gte]: slotStart }
    },
    transaction
  })
  
  if (assignments.length === 0) {
    return []
  }
  
  // Get all checkpoint IDs from these assignments
  const assignmentIds = assignments.map(a => a.id)
  const assignmentCheckpoints = await AssignmentCheckpoint.findAll({
    where: {
      assignmentId: { [Op.in]: assignmentIds }
    },
    transaction
  })
  
  return [...new Set(assignmentCheckpoints.map(ac => String(ac.checkpointId)))]
}

/**
 * Compute the correct status for a round from its facts and the current time.
 * Pure function — no DB writes.
 *
 * Statuses:
 *   pending          — window still open, not all checkpoints scanned
 *   completed        — all scanned, all on time
 *   completed_late   — all scanned, at least one was in grace window
 *   partial          — window closed, some (not all) scanned
 *   missed           — window closed, nothing scanned
 *
 * Does NOT depend on cron — a GET request will always see the right status.
 */
export function computeSlotStatus(round, checkpoints, now = new Date()) {
  const total = checkpoints.length
  if (total === 0) return 'pending'

  const scanned = checkpoints.filter(c => c.scanId !== null).length
  const late = checkpoints.filter(c => c.onTime === false).length
  const graceEnd = new Date(new Date(round.endsAt).getTime() + round.graceMinutes * 60000)
  const windowClosed = now > graceEnd

  if (scanned === total) {
    return late > 0 ? 'completed_late' : 'completed'
  }
  if (windowClosed) {
    return scanned > 0 ? 'partial' : 'missed'
  }
  return 'pending'
}

/**
 * Update round status in the DB based on checkpoint completion and current time.
 * Uses computeSlotStatus — no cron dependency.
 */
export async function updateRoundStatus(roundId, transaction) {
  const round = await PatrolRound.findByPk(roundId, { transaction })
  if (!round) return

  const checkpoints = await RoundCheckpoint.findAll({
    where: { roundId },
    transaction
  })

  const newStatus = computeSlotStatus(round, checkpoints)

  if (newStatus !== round.status) {
    await round.update({ status: newStatus }, { transaction })
  }
}

/**
 * Close expired rounds (run periodically by cron as a housekeeping backstop).
 *
 * Uses each round's actual graceMinutes instead of a blanket 60-minute lag.
 * Note: status is already computed correctly on every read via computeSlotStatus /
 * updateRoundStatus — this job just persists those results to the DB for rounds that
 * have expired without receiving any scan.
 */
export async function closeExpiredRounds() {
  const now = new Date()

  // Fetch pending rounds whose window may have closed.
  // We use a conservative 1-minute buffer to avoid touching rounds that just barely closed.
  const candidateRounds = await PatrolRound.findAll({
    where: {
      status: 'pending',
      endsAt: { [Op.lt]: new Date(now.getTime() - 60000) } // ended at least 1 min ago
    }
  })

  let closedCount = 0

  for (const round of candidateRounds) {
    const checkpoints = await RoundCheckpoint.findAll({ where: { roundId: round.id } })
    const newStatus = computeSlotStatus(round, checkpoints, now)

    // Only write if the window has actually closed
    if (newStatus !== 'pending') {
      await round.update({ status: newStatus })
      closedCount++
    }
  }

  return closedCount
}

/**
 * Get progress for an assignment
 */
export async function getAssignmentProgress(assignmentId) {
  const rounds = await PatrolRound.findAll({
    where: { assignmentId }
  })
  
  if (rounds.length === 0) {
    return { total: 0, completed: 0, percentage: 0 }
  }
  
  let totalCheckpoints = 0
  let completedCheckpoints = 0
  
  for (const round of rounds) {
    const checkpoints = await RoundCheckpoint.findAll({
      where: { roundId: round.id }
    })
    
    totalCheckpoints += checkpoints.length
    completedCheckpoints += checkpoints.filter(c => c.scanId !== null).length
  }
  
  const percentage = totalCheckpoints > 0 ? (completedCheckpoints / totalCheckpoints) * 100 : 0
  
  return {
    total: totalCheckpoints,
    completed: completedCheckpoints,
    percentage: Math.round(percentage * 10) / 10
  }
}
