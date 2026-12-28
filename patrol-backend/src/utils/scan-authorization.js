/**
 * Unified Scan Authorization
 * 
 * Single source of truth for determining if a guard can scan a checkpoint.
 * Uses Phase 2 assignment tables only (assignments, assignment_checkpoints, patrol_rounds).
 * 
 * Rules (within guard's branch only):
 * 1. Checkpoint in guard's active assignment: ACCEPT
 * 2. Checkpoint not assigned to anyone at that time: ACCEPT (fills open slot in SCHEDULED)
 * 3. FREE mode, guard with no assignment, unassigned checkpoint: ACCEPT
 * 4. Checkpoint assigned to another guard: SAVE but don't count, explain why
 */

import Assignment from '../db/models/Assignment.js'
import AssignmentCheckpoint from '../db/models/AssignmentCheckpoint.js'
import PatrolRound from '../db/models/PatrolRound.js'
import RoundCheckpoint from '../db/models/RoundCheckpoint.js'
import { Op } from 'sequelize'

/**
 * Check if a guard can scan a checkpoint at a specific time
 * 
 * @param {number} guardId - Guard ID
 * @param {string} checkpointId - Checkpoint ID
 * @param {Date} scannedAt - When the scan occurred (not current time, for offline scans)
 * @param {number} branchAdminId - Branch admin ID for scope checking
 * @param {object} transaction - Database transaction
 * 
 * @returns {object} {
 *   authorized: boolean,
 *   reason: string,
 *   assignment: object|null,
 *   round: object|null,
 *   shouldCount: boolean,
 *   message: string
 * }
 */
export async function canGuardScan(guardId, checkpointId, scannedAt, branchAdminId, transaction) {
  const scanTime = new Date(scannedAt)
  
  // Find guard's active assignment at scan time
  const guardAssignment = await Assignment.findOne({
    where: {
      guardId,
      adminId: branchAdminId,
      status: { [Op.notIn]: ['cancelled'] },
      startsAt: { [Op.lte]: scanTime },
      endsAt: { [Op.gte]: scanTime }
    },
    transaction
  })
  
  // Check if checkpoint is in guard's assignment
  if (guardAssignment) {
    const isAssigned = await AssignmentCheckpoint.findOne({
      where: {
        assignmentId: guardAssignment.id,
        checkpointId: String(checkpointId)
      },
      transaction
    })
    
    if (isAssigned) {
      // Rule 1: Checkpoint in guard's active assignment - ACCEPT
      return {
        authorized: true,
        reason: 'assigned',
        assignment: guardAssignment,
        round: null, // Will be matched later
        shouldCount: true,
        message: 'Authorized'
      }
    } else {
      // Guard has assignment but checkpoint not in it
      return {
        authorized: false,
        reason: 'not_your_checkpoint',
        assignment: guardAssignment,
        round: null,
        shouldCount: false,
        message: 'This checkpoint is not in your assignment.'
      }
    }
  }
  
  // Guard has no assignment at this time
  // Check if checkpoint is assigned to someone else
  const otherAssignment = await Assignment.findOne({
    where: {
      adminId: branchAdminId,
      status: { [Op.notIn]: ['cancelled'] },
      startsAt: { [Op.lte]: scanTime },
      endsAt: { [Op.gte]: scanTime }
    },
    include: [{
      model: AssignmentCheckpoint,
      as: 'checkpoints',
      where: {
        checkpointId: String(checkpointId)
      },
      required: true
    }],
    transaction
  })
  
  if (otherAssignment) {
    // Rule 4: Checkpoint assigned to another guard - save but don't count
    return {
      authorized: false,
      reason: 'assigned_to_other_guard',
      assignment: null,
      round: null,
      shouldCount: false,
      message: `This checkpoint is assigned to another guard.`
    }
  }
  
  // Checkpoint not assigned to anyone
  // Rule 2 & 3: Unassigned checkpoint - ACCEPT
  // In SCHEDULED mode, this fills an open slot
  // In FREE mode or no assignment, still accept
  return {
    authorized: true,
    reason: 'unassigned_checkpoint',
    assignment: null,
    round: null, // Will look for open round if SCHEDULED
    shouldCount: true,
    message: 'Authorized (unassigned checkpoint)'
  }
}

/**
 * Find the best round to link a scan to
 * Uses scan time (not current time) to support offline scans
 * 
 * For SCHEDULED mode:
 * - Find oldest open or grace slot that still needs this checkpoint
 * - If all slots done, return null (scan saved but not counted)
 * 
 * For FREE mode:
 * - Link to the assignment's round
 * 
 * @param {number} guardId - Guard ID
 * @param {string} checkpointId - Checkpoint ID
 * @param {Date} scannedAt - When scan occurred
 * @param {object} assignment - Assignment object (can be null for unassigned checkpoints)
 * @param {number} branchAdminId - Branch admin ID
 * @param {object} transaction - Database transaction
 * 
 * @returns {object|null} {
 *   roundId: number,
 *   assignmentId: number,
 *   onTime: boolean,
 *   slotNumber: number,
 *   reason: string
 * }
 */
export async function findRoundForScan(guardId, checkpointId, scannedAt, assignment, branchAdminId, transaction) {
  const scanTime = new Date(scannedAt)
  
  // If no assignment, look for open rounds (SCHEDULED mode Rule 2)
  if (!assignment) {
    const openRound = await PatrolRound.findOne({
      where: {
        adminId: branchAdminId,
        status: 'pending',
        startsAt: { [Op.lte]: scanTime }
      },
      include: [{
        model: RoundCheckpoint,
        as: 'checkpoints',
        where: {
          checkpointId: String(checkpointId),
          scanId: null // Not yet scanned
        },
        required: true
      }],
      order: [['startsAt', 'ASC']], // Oldest first
      transaction
    })
    
    if (openRound) {
      const graceEnd = new Date(openRound.endsAt).getTime() + (openRound.graceMinutes * 60000)
      const onTime = scanTime <= new Date(openRound.endsAt)
      const inGrace = scanTime > new Date(openRound.endsAt) && scanTime <= new Date(graceEnd)
      
      if (onTime || inGrace) {
        // Get slot number
        const allRounds = await PatrolRound.findAll({
          where: { assignmentId: openRound.assignmentId },
          order: [['startsAt', 'ASC']],
          transaction
        })
        const slotNumber = allRounds.findIndex(r => r.id === openRound.id) + 1
        
        return {
          roundId: openRound.id,
          assignmentId: openRound.assignmentId,
          onTime,
          slotNumber,
          reason: 'open_round'
        }
      }
    }
    
    return null // No open round available
  }
  
  // Guard has an assignment
  if (assignment.mode === 'FREE') {
    // FREE mode: Link to the assignment's round
    const round = await PatrolRound.findOne({
      where: { assignmentId: assignment.id },
      transaction
    })
    
    if (!round) return null
    
    return {
      roundId: round.id,
      assignmentId: assignment.id,
      onTime: true, // FREE mode has no time restrictions
      slotNumber: null,
      reason: 'free_mode'
    }
  }
  
  // SCHEDULED mode: Find oldest open or grace slot needing this checkpoint
  const rounds = await PatrolRound.findAll({
    where: {
      assignmentId: assignment.id,
      status: { [Op.notIn]: ['cancelled'] }
    },
    order: [['startsAt', 'ASC']],
    transaction
  })
  
  for (let i = 0; i < rounds.length; i++) {
    const round = rounds[i]
    const graceEnd = new Date(round.endsAt).getTime() + (round.graceMinutes * 60000)
    
    // Skip rounds whose grace window hasn't started yet
    if (scanTime < new Date(round.startsAt)) continue
    
    // Check if this round needs this checkpoint
    const roundCheckpoint = await RoundCheckpoint.findOne({
      where: {
        roundId: round.id,
        checkpointId: String(checkpointId)
      },
      transaction
    })
    
    if (!roundCheckpoint) continue // Checkpoint not in this round
    
    if (roundCheckpoint.scanId !== null) {
      // Already scanned
      continue // Try next round
    }
    
    // Check if scan is within time window
    const onTime = scanTime <= new Date(round.endsAt)
    const inGrace = scanTime > new Date(round.endsAt) && scanTime <= new Date(graceEnd)
    
    if (onTime || inGrace) {
      return {
        roundId: round.id,
        assignmentId: assignment.id,
        onTime,
        slotNumber: i + 1,
        reason: inGrace ? 'grace_period' : 'on_time'
      }
    }
  }
  
  // No suitable round found
  // Check if all rounds already have this checkpoint scanned
  const allRoundCheckpoints = await RoundCheckpoint.findAll({
    where: {
      roundId: { [Op.in]: rounds.map(r => r.id) },
      checkpointId: String(checkpointId)
    },
    transaction
  })
  
  const allScanned = allRoundCheckpoints.length > 0 && 
    allRoundCheckpoints.every(rc => rc.scanId !== null)
  
  if (allScanned) {
    return {
      roundId: null,
      assignmentId: assignment.id,
      onTime: false,
      slotNumber: null,
      reason: 'already_scanned_all_rounds'
    }
  }
  
  // Outside time windows
  return {
    roundId: null,
    assignmentId: assignment.id,
    onTime: false,
    slotNumber: null,
    reason: 'outside_time_window'
  }
}

/**
 * Get human-readable rejection message
 */
export function getRejectionMessage(reason, assignment, details = {}) {
  switch (reason) {
    case 'not_your_checkpoint':
      return 'This checkpoint is not in your assignment.'
    
    case 'assigned_to_other_guard':
      return 'This checkpoint is assigned to another guard.'
    
    case 'shift_not_started':
      if (details.startTime) {
        const formatted = new Date(details.startTime).toLocaleString('en-US', {
          timeZone: 'Africa/Nairobi',
          month: 'short',
          day: 'numeric',
          hour: 'numeric',
          minute: '2-digit',
          hour12: true
        })
        return `Your shift starts at ${formatted}. Please wait.`
      }
      return 'Your shift has not started yet.'
    
    case 'shift_ended':
      if (details.endTime) {
        const formatted = new Date(details.endTime).toLocaleString('en-US', {
          timeZone: 'Africa/Nairobi',
          month: 'short',
          day: 'numeric',
          hour: 'numeric',
          minute: '2-digit',
          hour12: true
        })
        return `Your shift ended at ${formatted}. Contact your supervisor.`
      }
      return 'Your shift has ended. Contact your supervisor.'
    
    case 'no_active_assignment':
      return 'You have no active assignment. Contact your supervisor.'
    
    case 'assignment_cancelled':
      return 'Your assignment was cancelled. Contact your supervisor.'
    
    case 'already_scanned':
      return 'This checkpoint has already been scanned for this time slot.'
    
    case 'outside_time_window':
      if (details.nextSlotStart) {
        const formatted = new Date(details.nextSlotStart).toLocaleString('en-US', {
          timeZone: 'Africa/Nairobi',
          hour: 'numeric',
          minute: '2-digit',
          hour12: true
        })
        return `Next scan window starts at ${formatted}.`
      }
      return 'Outside scan time window.'
    
    default:
      return 'Not authorized to scan this checkpoint.'
  }
}
