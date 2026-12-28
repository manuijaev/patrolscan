// Assignment validation utilities
import Assignment from '../db/models/Assignment.js'
import { Op } from 'sequelize'

/**
 * Validate shift duration
 * @param {Date} startsAt 
 * @param {Date} endsAt 
 * @returns {Object} { valid: boolean, durationHours: number, error?: string }
 */
export function validateShiftDuration(startsAt, endsAt) {
  const start = new Date(startsAt)
  const end = new Date(endsAt)
  
  if (end <= start) {
    return {
      valid: false,
      durationHours: 0,
      error: 'End time must be after start time'
    }
  }
  
  const durationMs = end - start
  const durationHours = durationMs / (1000 * 60 * 60)
  
  // Warn if > 24 hours
  const warnings = []
  if (durationHours > 24) {
    warnings.push(`Shift duration is ${Math.round(durationHours)} hours (longer than 24 hours)`)
  }
  
  return {
    valid: true,
    durationHours,
    warnings
  }
}

/**
 * Check for overlapping assignments for the same guard within a set of admins
 * @param {number} guardId 
 * @param {number|number[]} adminIds - Admin ID(s) to scope the check (can be single ID or array)
 * @param {Date} startsAt 
 * @param {Date} endsAt 
 * @param {number} excludeAssignmentId - Optional assignment to exclude (for updates)
 * @param {Transaction} transaction 
 * @returns {Object} { hasOverlap: boolean, conflictingAssignment?: Object }
 */
export async function checkGuardOverlap(guardId, adminIds, startsAt, endsAt, excludeAssignmentId = null, transaction = null) {
  // Handle both single ID and array of IDs
  const adminIdFilter = Array.isArray(adminIds) 
    ? { [Op.in]: adminIds }
    : adminIds
    
  const whereClause = {
    guardId,
    adminId: adminIdFilter,  // Check within specified admin(s)
    status: { [Op.notIn]: ['cancelled'] },
    [Op.or]: [
      // New assignment starts during existing assignment
      {
        startsAt: { [Op.lte]: startsAt },
        endsAt: { [Op.gt]: startsAt }
      },
      // New assignment ends during existing assignment
      {
        startsAt: { [Op.lt]: endsAt },
        endsAt: { [Op.gte]: endsAt }
      },
      // New assignment completely contains existing assignment
      {
        startsAt: { [Op.gte]: startsAt },
        endsAt: { [Op.lte]: endsAt }
      }
    ]
  }
  
  if (excludeAssignmentId) {
    whereClause.id = { [Op.ne]: excludeAssignmentId }
  }
  
  const conflicting = await Assignment.findOne({
    where: whereClause,
    transaction
  })
  
  if (conflicting) {
    return {
      hasOverlap: true,
      conflictingAssignment: conflicting
    }
  }
  
  return { hasOverlap: false }
}

/**
 * Validate checkpoints exist and optionally check branch
 * @param {Array} checkpointIds 
 * @param {Object} guard - Optional, if provided will validate branch
 * @param {Array} allCheckpoints 
 * @returns {Object} { valid: boolean, error?: string, invalidCheckpoints?: Array }
 */
export function validateCheckpoints(checkpointIds, guard, allCheckpoints) {
  if (!checkpointIds || checkpointIds.length === 0) {
    return {
      valid: false,
      error: 'At least one checkpoint is required'
    }
  }
  
  const invalidCheckpoints = []
  
  for (const cpId of checkpointIds) {
    const checkpoint = allCheckpoints.find(c => String(c.id) === String(cpId))
    
    if (!checkpoint) {
      invalidCheckpoints.push({ id: cpId, reason: 'not found' })
      continue
    }
    
    // Only validate branch if guard is provided
    if (guard && checkpoint.adminId !== guard.adminId) {
      invalidCheckpoints.push({ 
        id: cpId, 
        name: checkpoint.name,
        reason: 'different branch' 
      })
      continue
    }
  }
  
  if (invalidCheckpoints.length > 0) {
    return {
      valid: false,
      error: 'Some checkpoints are invalid',
      invalidCheckpoints
    }
  }
  
  return { valid: true }
}

/**
 * Validate what fields can be edited based on assignment status
 * @param {string} status 
 * @param {Object} updates 
 * @returns {Object} { valid: boolean, error?: string, allowedFields: Array }
 */
export function validateStatusPermissions(status, updates) {
  const allowedFieldsByStatus = {
    upcoming: ['guardId', 'startsAt', 'endsAt', 'checkpointIds', 'notes'],
    in_progress: ['endsAt', 'checkpointIds', 'notes'],
    completed: ['notes'],
    partial: ['notes'],
    missed: ['notes'],
    cancelled: ['notes']
  }
  
  const allowedFields = allowedFieldsByStatus[status] || []
  const requestedFields = Object.keys(updates)
  
  const disallowedFields = requestedFields.filter(field => !allowedFields.includes(field))
  
  if (disallowedFields.length > 0) {
    const statusMessages = {
      upcoming: 'All fields can be edited',
      in_progress: 'Only end time, checkpoints, and notes can be edited. Use Reassign to change guard.',
      completed: 'Only notes can be edited',
      partial: 'Only notes can be edited',
      missed: 'Only notes can be edited',
      cancelled: 'Only notes can be edited'
    }
    
    return {
      valid: false,
      error: `Cannot edit ${disallowedFields.join(', ')} for ${status} assignments. ${statusMessages[status]}`,
      allowedFields,
      disallowedFields
    }
  }
  
  return { valid: true, allowedFields }
}

/**
 * Check if assignment can be edited (basic checks)
 * @param {Object} assignment 
 * @returns {Object} { canEdit: boolean, reason?: string }
 */
export function canEditAssignment(assignment) {
  if (!assignment) {
    return { canEdit: false, reason: 'Assignment not found' }
  }
  
  // All statuses can be edited (at least notes)
  return { canEdit: true }
}
