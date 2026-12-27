// Round rebuilding utilities for assignment edits
import PatrolRound from '../db/models/PatrolRound.js'
import RoundCheckpoint from '../db/models/RoundCheckpoint.js'
import { Op } from 'sequelize'
import { generateFreeRounds, generateScheduledRounds } from './rounds.js'

/**
 * Rebuild rounds for an edited assignment
 * Keeps: past rounds, current round with scans
 * Deletes: future rounds with no scans
 * Creates: new future rounds based on updated schedule
 * 
 * @param {Object} assignment - Updated assignment object
 * @param {Object} oldAssignment - Original assignment before edit
 * @param {Array} newCheckpointIds - Updated checkpoint IDs
 * @param {Object} scheduleConfig - Current schedule settings (for SCHEDULED mode)
 * @param {Transaction} transaction 
 * @returns {Promise<Object>} { deleted: number, created: number, kept: number, rounds: Array }
 */
export async function rebuildAssignmentRounds(assignment, oldAssignment, newCheckpointIds, scheduleConfig, transaction) {
  const now = new Date()
  const stats = {
    deleted: 0,
    created: 0,
    kept: 0,
    updated: 0
  }
  
  // Get all existing rounds for this assignment
  const existingRounds = await PatrolRound.findAll({
    where: { assignmentId: assignment.id },
    include: [{
      model: RoundCheckpoint,
      as: 'checkpoints'
    }],
    transaction
  })
  
  const roundsToKeep = []
  const roundsToDelete = []
  const roundsToUpdate = []
  
  // Categorize existing rounds
  for (const round of existingRounds) {
    const roundStart = new Date(round.startsAt)
    const roundEnd = new Date(round.endsAt)
    
    // Check if round has any scans
    const hasScans = round.checkpoints && round.checkpoints.some(rc => rc.scanId !== null)
    
    // Keep if:
    // 1. Round is in the past (ended before now)
    // 2. Round is current and has scans
    if (roundEnd < now || (roundStart <= now && roundEnd >= now && hasScans)) {
      roundsToKeep.push(round)
      stats.kept++
    }
    // Update if:
    // 1. Round is in future but checkpoints changed
    // 2. Round has no scans yet
    else if (roundStart > now && !hasScans) {
      // Check if checkpoint list changed
      const existingCheckpointIds = round.checkpoints.map(rc => rc.checkpointId)
      const checkpointsChanged = !arraysEqual(
        existingCheckpointIds.sort(),
        newCheckpointIds.map(String).sort()
      )
      
      if (checkpointsChanged) {
        roundsToUpdate.push(round)
      } else {
        roundsToKeep.push(round)
        stats.kept++
      }
    }
    // Delete if:
    // 1. Round is in future
    // 2. Round has no scans
    // 3. Time or checkpoint changes make it obsolete
    else {
      roundsToDelete.push(round)
    }
  }
  
  // Delete obsolete rounds
  if (roundsToDelete.length > 0) {
    const roundIdsToDelete = roundsToDelete.map(r => r.id)
    
    // Delete round checkpoints first
    await RoundCheckpoint.destroy({
      where: { roundId: { [Op.in]: roundIdsToDelete } },
      transaction
    })
    
    // Delete rounds
    await PatrolRound.destroy({
      where: { id: { [Op.in]: roundIdsToDelete } },
      transaction
    })
    
    stats.deleted = roundsToDelete.length
  }
  
  // Update rounds with new checkpoint list
  if (roundsToUpdate.length > 0) {
    for (const round of roundsToUpdate) {
      // Delete old checkpoints
      await RoundCheckpoint.destroy({
        where: { roundId: round.id },
        transaction
      })
      
      // Create new checkpoints
      const newRoundCheckpoints = newCheckpointIds.map(cpId => ({
        roundId: round.id,
        checkpointId: String(cpId),
        scanId: null,
        onTime: null,
        scannedAt: null
      }))
      
      await RoundCheckpoint.bulkCreate(newRoundCheckpoints, { transaction })
      stats.updated++
    }
  }
  
  // Determine what new rounds need to be created
  // For FREE mode: should only have one round covering the entire shift
  // For SCHEDULED mode: generate rounds for future time slots
  
  let newRounds = []
  
  if (assignment.mode === 'FREE') {
    // FREE mode should have exactly one round
    // Check if we still have the main round
    const mainRound = existingRounds.find(r => 
      new Date(r.startsAt).getTime() === new Date(assignment.startsAt).getTime() &&
      new Date(r.endsAt).getTime() === new Date(oldAssignment.endsAt).getTime()
    )
    
    if (!mainRound || roundsToDelete.includes(mainRound)) {
      // Need to recreate the FREE round
      const freeRounds = await generateFreeRounds(assignment, newCheckpointIds, transaction)
      newRounds = freeRounds
      stats.created = freeRounds.length
    } else if (mainRound && roundsToUpdate.includes(mainRound)) {
      // Already updated, just count it
      stats.kept++
    } else if (mainRound) {
      // Check if end time changed
      if (new Date(assignment.endsAt).getTime() !== new Date(oldAssignment.endsAt).getTime()) {
        // Update the round's end time
        await mainRound.update({ endsAt: assignment.endsAt }, { transaction })
        stats.updated++
      }
    }
  } else if (assignment.mode === 'SCHEDULED') {
    // SCHEDULED mode: generate rounds for future time slots only
    // Find the cutoff time (now or last existing round end time)
    const lastKeptRound = roundsToKeep.length > 0
      ? roundsToKeep.reduce((latest, r) => 
          new Date(r.endsAt) > new Date(latest.endsAt) ? r : latest
        )
      : null
    
    const cutoffTime = lastKeptRound 
      ? new Date(lastKeptRound.endsAt)
      : now
    
    // Generate future rounds starting from cutoff
    const futureStartTime = new Date(Math.max(cutoffTime.getTime(), now.getTime()))
    
    // Create a temporary assignment for round generation
    const tempAssignment = {
      ...assignment.toJSON(),
      startsAt: futureStartTime,
      endsAt: assignment.endsAt
    }
    
    // Only generate if there's future time
    if (futureStartTime < new Date(assignment.endsAt)) {
      const result = await generateScheduledRounds(
        tempAssignment,
        newCheckpointIds,
        scheduleConfig,
        transaction
      )
      // generateScheduledRounds now returns { rounds, warnings }
      newRounds = Array.isArray(result) ? result : result.rounds
      stats.created = newRounds.length
    }
  }
  
  // Return statistics and updated round list
  const allRounds = [
    ...roundsToKeep,
    ...roundsToUpdate,
    ...newRounds
  ]
  
  return {
    ...stats,
    rounds: allRounds
  }
}

/**
 * Helper function to compare arrays
 */
function arraysEqual(arr1, arr2) {
  if (arr1.length !== arr2.length) return false
  return arr1.every((val, idx) => String(val) === String(arr2[idx]))
}

/**
 * Check if round rebuilding is needed
 * @param {Object} assignment 
 * @param {Object} updates 
 * @returns {boolean}
 */
export function needsRoundRebuild(assignment, updates) {
  // Need rebuild if:
  // 1. End time changed
  // 2. Checkpoints changed
  // 3. Mode changed (edge case)
  
  const needsRebuild = 
    (updates.endsAt && updates.endsAt !== assignment.endsAt) ||
    (updates.checkpointIds && !arraysEqual(
      updates.checkpointIds.sort(),
      assignment.checkpointIds ? assignment.checkpointIds.sort() : []
    )) ||
    (updates.mode && updates.mode !== assignment.mode)
  
  return needsRebuild
}
