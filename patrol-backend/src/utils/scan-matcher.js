// Scan-to-round matching logic
import PatrolRound from '../db/models/PatrolRound.js'
import RoundCheckpoint from '../db/models/RoundCheckpoint.js'
import Assignment from '../db/models/Assignment.js'
import { Op } from 'sequelize'

/**
 * Find which round(s) a scan could count for
 * Returns candidates sorted by priority
 * 
 * Priority:
 * 1. Guard's own assigned round
 * 2. Open round (any guard can scan)
 * 3. Earliest ends_at
 */
export async function findCandidateRounds(guardId, checkpointId, scannedAt, adminId) {
  const scanTime = new Date(scannedAt)
  
  // Find all rounds that:
  // 1. Match the checkpoint
  // 2. Are not cancelled
  // 3. Time window includes the scan (with grace period)
  // 4. The checkpoint is not yet filled in this round
  
  const candidates = []
  
  // Get all potential rounds (assigned to this guard OR open rounds)
  const assignments = await Assignment.findAll({
    where: {
      adminId,
      guardId,
      status: { [Op.notIn]: ['cancelled'] },
      startsAt: { [Op.lte]: scanTime },
      endsAt: { [Op.gte]: scanTime }
    }
  })
  
  const assignmentIds = assignments.map(a => a.id)
  
  // Get rounds for these assignments
  const assignedRounds = await PatrolRound.findAll({
    where: {
      assignmentId: { [Op.in]: assignmentIds },
      status: { [Op.ne]: 'cancelled' }
    }
  })
  
  // Also get open rounds for this admin
  const openRounds = await PatrolRound.findAll({
    where: {
      adminId,
      assignmentId: null,
      status: { [Op.ne]: 'cancelled' }
    }
  })
  
  const allRounds = [...assignedRounds, ...openRounds]
  
  for (const round of allRounds) {
    const roundStart = new Date(round.startsAt)
    const roundEnd = new Date(round.endsAt)
    const graceEnd = new Date(roundEnd.getTime() + round.graceMinutes * 60000)
    
    // Check if scan time is within window (including grace)
    if (scanTime < roundStart || scanTime >= graceEnd) {
      continue
    }
    
    // Check if this round includes this checkpoint
    const roundCheckpoint = await RoundCheckpoint.findOne({
      where: {
        roundId: round.id,
        checkpointId: String(checkpointId)
      }
    })
    
    if (!roundCheckpoint) {
      continue
    }
    
    // In FREE mode, guards can scan the same checkpoint multiple times
    // Skip the "already filled" check - allow duplicate scans
    
    // This is a valid candidate
    const isOwnRound = round.assignmentId !== null
    const isOnTime = scanTime < roundEnd
    
    candidates.push({
      round,
      roundCheckpoint,
      isOwnRound,
      isOnTime,
      endsAt: roundEnd
    })
  }
  
  // Sort by priority:
  // 1. Own rounds before open rounds
  // 2. Then by earliest endsAt
  candidates.sort((a, b) => {
    if (a.isOwnRound !== b.isOwnRound) {
      return a.isOwnRound ? -1 : 1
    }
    return a.endsAt.getTime() - b.endsAt.getTime()
  })
  
  return candidates
}

/**
 * Determine why a scan doesn't match any round
 * Returns a flag string
 */
export async function determineScanFlag(guardId, checkpointId, scannedAt, adminId) {
  const scanTime = new Date(scannedAt)
  
  // Check if checkpoint exists and belongs to guard
  const assignments = await Assignment.findAll({
    where: {
      adminId,
      guardId,
      status: { [Op.notIn]: ['cancelled'] }
    }
  })
  
  // Check if this is a duplicate scan (same checkpoint, same guard, recent)
  const { Scan } = await import('../db/models/index.js')
  const recentScan = await Scan.findOne({
    where: {
      guardId,
      checkpointId,
      scannedAt: {
        [Op.between]: [
          new Date(scanTime.getTime() - 5 * 60000), // 5 min before
          new Date(scanTime.getTime() + 5 * 60000)  // 5 min after
        ]
      }
    },
    order: [['scannedAt', 'DESC']]
  })
  
  if (recentScan && recentScan.id !== `scan-${Date.now()}`) {
    return 'duplicate'
  }
  
  // Check if checkpoint is in any of the guard's assignments
  const { AssignmentCheckpoint } = await import('../db/models/index.js')
  const isAssigned = await AssignmentCheckpoint.findOne({
    where: {
      assignmentId: { [Op.in]: assignments.map(a => a.id) },
      checkpointId: String(checkpointId)
    }
  })
  
  if (!isAssigned) {
    // Check if it's in an open round
    const openRounds = await PatrolRound.findAll({
      where: {
        adminId,
        assignmentId: null,
        status: { [Op.ne]: 'cancelled' }
      }
    })
    
    let inOpenRound = false
    for (const round of openRounds) {
      const rc = await RoundCheckpoint.findOne({
        where: {
          roundId: round.id,
          checkpointId: String(checkpointId)
        }
      })
      if (rc) {
        inOpenRound = true
        break
      }
    }
    
    if (!inOpenRound) {
      return 'off_route'
    }
  }
  
  // Check if scan is within any time window
  const allRounds = await PatrolRound.findAll({
    where: {
      [Op.or]: [
        { assignmentId: { [Op.in]: assignments.map(a => a.id) } },
        { adminId, assignmentId: null }
      ],
      status: { [Op.ne]: 'cancelled' }
    }
  })
  
  let hasMatchingCheckpoint = false
  for (const round of allRounds) {
    const rc = await RoundCheckpoint.findOne({
      where: {
        roundId: round.id,
        checkpointId: String(checkpointId)
      }
    })
    
    if (rc) {
      hasMatchingCheckpoint = true
      
      const roundStart = new Date(round.startsAt)
      const roundEnd = new Date(round.endsAt)
      const graceEnd = new Date(roundEnd.getTime() + round.graceMinutes * 60000)
      
      if (scanTime >= roundStart && scanTime < graceEnd) {
        // Within window but checkpoint already filled
        if (rc.scanId !== null) {
          return 'duplicate'
        }
      }
    }
  }
  
  if (hasMatchingCheckpoint) {
    return 'outside_window'
  }
  
  return 'not_your_assignment'
}

/**
 * Process a scan and match it to a round
 * Returns { matched: boolean, round?, flag?, onTime? }
 */
export async function matchScanToRound(guardId, checkpointId, scannedAt, adminId, transaction) {
  const candidates = await findCandidateRounds(guardId, checkpointId, scannedAt, adminId)
  
  if (candidates.length === 0) {
    // No matching rounds
    const flag = await determineScanFlag(guardId, checkpointId, scannedAt, adminId)
    return {
      matched: false,
      flag
    }
  }
  
  // Pick the best candidate (first one after sorting)
  const best = candidates[0]
  
  return {
    matched: true,
    round: best.round,
    roundCheckpoint: best.roundCheckpoint,
    onTime: best.isOnTime
  }
}
