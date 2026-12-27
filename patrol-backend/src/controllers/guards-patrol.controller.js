// Guards patrol controller - provides patrol info for guard mobile app
import Assignment from '../db/models/Assignment.js'
import AssignmentCheckpoint from '../db/models/AssignmentCheckpoint.js'
import PatrolRound from '../db/models/PatrolRound.js'
import RoundCheckpoint from '../db/models/RoundCheckpoint.js'
import Scan from '../db/models/Scan.js'
import { getCheckpointById } from '../db/models/index.js'
import { Op } from 'sequelize'

/**
 * Get current patrol info for logged-in guard
 * Returns: current assignment, current round, next round, progress
 */
export async function getMyPatrol(req, res) {
  try {
    const guardId = req.user.id
    const now = new Date()
    
    // Find current assignment (in_progress)
    let currentAssignment = await Assignment.findOne({
      where: {
        guardId,
        status: 'in_progress',
        startsAt: { [Op.lte]: now },
        endsAt: { [Op.gt]: now }
      },
      order: [['startsAt', 'DESC']]
    })
    
    // Auto-update assignment status if it has ended
    if (currentAssignment && now > new Date(currentAssignment.endsAt)) {
      // Assignment time window has passed, update status
      const { getAssignmentProgress } = await import('../utils/rounds.js')
      const progress = await getAssignmentProgress(currentAssignment.id)
      
      let newStatus
      if (progress.total === 0) {
        newStatus = 'missed' // No checkpoints at all
      } else if (progress.completed === progress.total) {
        newStatus = 'completed' // All checkpoints scanned
      } else if (progress.completed > 0) {
        newStatus = 'partial' // Some checkpoints scanned
      } else {
        newStatus = 'missed' // No checkpoints scanned
      }
      
      await currentAssignment.update({ status: newStatus })
      currentAssignment = null // No longer "current" assignment
    }
    
    if (!currentAssignment) {
      // Check for upcoming assignment
      let upcomingAssignment = await Assignment.findOne({
        where: {
          guardId,
          status: 'upcoming',
          startsAt: { [Op.gt]: now }
        },
        order: [['startsAt', 'ASC']]
      })
      
      // Also check if an upcoming assignment should now be in_progress
      if (upcomingAssignment && now >= new Date(upcomingAssignment.startsAt)) {
        await upcomingAssignment.update({ status: 'in_progress' })
        currentAssignment = upcomingAssignment
        upcomingAssignment = null
      } else if (upcomingAssignment) {
        const checkpoints = await AssignmentCheckpoint.findAll({
          where: { assignmentId: upcomingAssignment.id }
        })
        
        return res.json({
          hasAssignment: false,
          upcomingAssignment: {
            id: upcomingAssignment.id,
            startsAt: upcomingAssignment.startsAt,
            endsAt: upcomingAssignment.endsAt,
            mode: upcomingAssignment.mode,
            checkpointCount: checkpoints.length
          }
        })
      }
      
      if (!currentAssignment) {
        return res.json({
          hasAssignment: false,
          message: 'No active patrol assignment'
        })
      }
    }
    
    // Get assignment checkpoints
    const assignmentCheckpoints = await AssignmentCheckpoint.findAll({
      where: { assignmentId: currentAssignment.id }
    })
    
    const checkpointIds = assignmentCheckpoints.map(ac => ac.checkpointId)
    
    // Enrich with checkpoint details
    const checkpoints = await Promise.all(
      checkpointIds.map(async (cpId) => {
        const cp = await getCheckpointById(cpId)
        return {
          id: cpId,
          name: cp?.name || 'Unknown',
          location: cp?.location || '',
          latitude: cp?.latitude,
          longitude: cp?.longitude,
          allowedRadius: cp?.allowed_radius
        }
      })
    )
    
    // Find current round (or most recent pending) - including grace period
    // A round is "current" if: now is between startsAt and (endsAt + graceMinutes)
    const potentialRounds = await PatrolRound.findAll({
      where: {
        assignmentId: currentAssignment.id,
        status: { [Op.in]: ['pending', 'in_progress'] },
        startsAt: { [Op.lte]: now }
      },
      order: [['startsAt', 'ASC']]
    })
    
    // Filter to find the actual current round (considering grace period)
    const currentRound = potentialRounds.find(round => {
      const graceEnd = new Date(new Date(round.endsAt).getTime() + round.graceMinutes * 60000)
      return now <= graceEnd
    }) || null
    
    // If no current round, find next upcoming round
    let nextRound = null
    let upcomingRounds = []
    if (!currentRound) {
      nextRound = await PatrolRound.findOne({
        where: {
          assignmentId: currentAssignment.id,
          status: 'pending',
          startsAt: { [Op.gt]: now }
        },
        order: [['startsAt', 'ASC']]
      })
    } else {
      // Get upcoming rounds after current round
      upcomingRounds = await PatrolRound.findAll({
        where: {
          assignmentId: currentAssignment.id,
          status: 'pending',
          startsAt: { [Op.gt]: currentRound.endsAt }
        },
        order: [['startsAt', 'ASC']],
        limit: 20 // Limit to next 20 rounds
      })
    }
    
    // Get round checkpoints for current round
    let roundCheckpoints = []
    if (currentRound) {
      const rcs = await RoundCheckpoint.findAll({
        where: { roundId: currentRound.id }
      })
      
      roundCheckpoints = await Promise.all(
        rcs.map(async (rc) => {
          const cp = checkpoints.find(c => String(c.id) === String(rc.checkpointId))
          return {
            id: rc.checkpointId,
            name: cp?.name || 'Unknown',
            location: cp?.location || '',
            latitude: cp?.latitude,
            longitude: cp?.longitude,
            allowedRadius: cp?.allowedRadius,
            scanned: rc.scanId !== null,
            scannedAt: rc.scannedAt,
            onTime: rc.onTime
          }
        })
      )
    }
    
    // Calculate overall progress (all rounds)
    const allRounds = await PatrolRound.findAll({
      where: { assignmentId: currentAssignment.id }
    })
    
    const totalRounds = allRounds.length
    
    let totalCheckpoints = 0
    let completedCheckpoints = 0
    
    for (const round of allRounds) {
      const rcs = await RoundCheckpoint.findAll({
        where: { roundId: round.id }
      })
      totalCheckpoints += rcs.length
      completedCheckpoints += rcs.filter(rc => rc.scanId !== null).length
    }
    
    const overallProgress = {
      completed: completedCheckpoints,
      total: totalCheckpoints,
      percentage: totalCheckpoints > 0 ? Math.round((completedCheckpoints / totalCheckpoints) * 100) : 0
    }
    
    // Calculate current round progress
    const roundProgress = currentRound ? {
      completed: roundCheckpoints.filter(rc => rc.scanned).length,
      total: roundCheckpoints.length,
      percentage: roundCheckpoints.length > 0 
        ? Math.round((roundCheckpoints.filter(rc => rc.scanned).length / roundCheckpoints.length) * 100) 
        : 0
    } : null
    
    // Calculate scans today (using Africa/Nairobi timezone)
    // Count ALL successful scans by this guard today - any checkpoint, not just assigned ones
    const nairobiDate = new Date(now.toLocaleString('en-US', { timeZone: 'Africa/Nairobi' }))
    const todayStart = new Date(nairobiDate)
    todayStart.setHours(0, 0, 0, 0)
    // Convert back to UTC for the DB query
    const nairobiOffsetMs = 3 * 60 * 60 * 1000
    const todayStartUTC = new Date(todayStart.getTime() - nairobiOffsetMs)
    const todayEndUTC   = new Date(todayStartUTC.getTime() + 24 * 60 * 60 * 1000)
    
    const scansToday = await Scan.count({
      where: {
        guardId,
        result: { [Op.ne]: 'failed' },
        isAlert: { [Op.ne]: true },
        scannedAt: {
          [Op.gte]: todayStartUTC,
          [Op.lt]:  todayEndUTC
        }
      }
    })
    
    // Build response
    // Calculate current slot number (1-based index of current round)
    let currentSlotNumber = 0
    if (currentRound) {
      const sortedRounds = allRounds.sort((a, b) => new Date(a.startsAt) - new Date(b.startsAt))
      currentSlotNumber = sortedRounds.findIndex(r => r.id === currentRound.id) + 1
    }
    
    const response = {
      hasAssignment: true,
      assignment: {
        id: currentAssignment.id,
        startsAt: currentAssignment.startsAt,
        endsAt: currentAssignment.endsAt,
        mode: currentAssignment.mode,
        status: currentAssignment.status,
        checkpoints: checkpoints,
        progress: overallProgress,
        scansToday: scansToday, // Add scans today count
        totalRounds: totalRounds // Add total rounds count
      },
      currentRound: currentRound ? {
        id: currentRound.id,
        startsAt: currentRound.startsAt,
        endsAt: currentRound.endsAt,
        graceMinutes: currentRound.graceMinutes,
        status: currentRound.status,
        slotNumber: currentSlotNumber, // Add calculated slot number
        checkpoints: roundCheckpoints,
        progress: roundProgress,
        // Helper fields for mobile UI
        dueAt: new Date(new Date(currentRound.endsAt).getTime() + currentRound.graceMinutes * 60000),
        isInGracePeriod: now > new Date(currentRound.endsAt) && 
                        now < new Date(new Date(currentRound.endsAt).getTime() + currentRound.graceMinutes * 60000)
      } : null,
      nextRound: nextRound ? {
        id: nextRound.id,
        startsAt: nextRound.startsAt,
        endsAt: nextRound.endsAt
      } : null,
      upcomingRounds: upcomingRounds.map(r => ({
        id: r.id,
        startsAt: r.startsAt,
        endsAt: r.endsAt,
        slotNumber: r.slotNumber || 0
      }))
    }
    
    res.json(response)
  } catch (error) {
    console.error('Error getting patrol info:', error)
    res.status(500).json({ error: 'Failed to get patrol info' })
  }
}

/**
 * Check if guard is authorized to scan checkpoints
 * Returns: authorized (boolean), reason (string)
 */
export async function getScanAuthorization(req, res) {
  try {
    const guardId = req.user.id
    const adminId = req.user.adminId
    const now = new Date()
    
    // Check 1: Does guard have an active assignment?
    const activeAssignment = await Assignment.findOne({
      where: {
        guardId,
        status: 'in_progress',
        startsAt: { [Op.lte]: now },
        endsAt: { [Op.gt]: now }
      }
    })
    
    if (activeAssignment) {
      return res.json({
        authorized: true,
        reason: 'Active assignment',
        assignmentId: activeAssignment.id,
        mode: activeAssignment.mode
      })
    }
    
    // Check 2: Are there open rounds available? (SCHEDULED mode)
    const openRounds = await PatrolRound.findAll({
      where: {
        adminId,
        assignmentId: null,
        status: 'pending',
        startsAt: { [Op.lte]: now },
        endsAt: { [Op.gte]: now }
      },
      limit: 1
    })
    
    if (openRounds.length > 0) {
      return res.json({
        authorized: true,
        reason: 'Open rounds available',
        mode: 'SCHEDULED'
      })
    }
    
    // Check 3: Is there an upcoming assignment soon?
    const upcomingAssignment = await Assignment.findOne({
      where: {
        guardId,
        status: 'upcoming',
        startsAt: { [Op.gt]: now }
      },
      order: [['startsAt', 'ASC']]
    })
    
    if (upcomingAssignment) {
      return res.json({
        authorized: false,
        reason: `Your patrol starts at ${upcomingAssignment.startsAt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}. Please wait until then.`,
        upcomingAt: upcomingAssignment.startsAt
      })
    }
    
    // Not authorized
    return res.json({
      authorized: false,
      reason: 'You are not assigned to any patrol. Contact your supervisor for assignment.'
    })
  } catch (error) {
    console.error('Error checking scan authorization:', error)
    res.status(500).json({ error: 'Failed to check authorization' })
  }
}

/**
 * Get open rounds that this guard can scan (SCHEDULED mode only)
 */
export async function getOpenRounds(req, res) {
  try {
    const guardId = req.user.id
    const adminId = req.user.adminId || 1 // Assuming guards have adminId
    const now = new Date()
    
    // Find open rounds (assignmentId is null) that are currently active
    const openRounds = await PatrolRound.findAll({
      where: {
        adminId,
        assignmentId: null,
        status: 'pending',
        startsAt: { [Op.lte]: now },
        endsAt: { [Op.gte]: now }
      },
      order: [['startsAt', 'ASC']]
    })
    
    if (openRounds.length === 0) {
      return res.json({
        openRounds: [],
        message: 'No open rounds available'
      })
    }
    
    // Enrich with checkpoint info
    const enrichedRounds = await Promise.all(
      openRounds.map(async (round) => {
        const rcs = await RoundCheckpoint.findAll({
          where: { roundId: round.id }
        })
        
        const checkpoints = await Promise.all(
          rcs.map(async (rc) => {
            const cp = await getCheckpointById(rc.checkpointId)
            return {
              id: rc.checkpointId,
              name: cp?.name || 'Unknown',
              location: cp?.location || '',
              scanned: rc.scanId !== null,
              scannedAt: rc.scannedAt
            }
          })
        )
        
        return {
          id: round.id,
          startsAt: round.startsAt,
          endsAt: round.endsAt,
          graceMinutes: round.graceMinutes,
          checkpoints,
          progress: {
            completed: checkpoints.filter(c => c.scanned).length,
            total: checkpoints.length
          }
        }
      })
    )
    
    res.json({
      openRounds: enrichedRounds,
      message: `${enrichedRounds.length} open round(s) available`
    })
  } catch (error) {
    console.error('Error getting open rounds:', error)
    res.status(500).json({ error: 'Failed to get open rounds' })
  }
}
