import sequelize from '../config.js'
import Admin from './Admin.js'
import Guard from './Guard.js'
import Checkpoint from './Checkpoint.js'
import Scan from './Scan.js'
import { defineIncidentModel } from './Incident.js'
import ScheduleConfig from './ScheduleConfig.js'
import Assignment from './Assignment.js'
import AssignmentCheckpoint from './AssignmentCheckpoint.js'
import PatrolRound from './PatrolRound.js'
import RoundCheckpoint from './RoundCheckpoint.js'
import ActivityLog from './ActivityLog.js'

let Incident = null

async function ensureIncidentCheckpointIdColumnType() {
  try {
    const queryInterface = sequelize.getQueryInterface()
    const table = await queryInterface.describeTable('incidents')
    const checkpointIdColumn = table?.checkpointId

    if (!checkpointIdColumn?.type) return

    const normalizedType = String(checkpointIdColumn.type).toUpperCase()
    const isTextLike = normalizedType.includes('CHAR') || normalizedType.includes('TEXT')

    if (!isTextLike) {
      await sequelize.query(
        'ALTER TABLE "incidents" ALTER COLUMN "checkpointId" TYPE TEXT USING "checkpointId"::text'
      )
    }
  } catch (error) {
    console.error('Failed to normalize incidents.checkpointId column type:', error)
  }
}

export async function initIncidentModel() {
  if (!Incident) {
    Incident = await defineIncidentModel()
    // Ensure the incident table exists.
    await Incident.sync()
    // Keep legacy deployments compatible with string checkpoint IDs (cp-...).
    await ensureIncidentCheckpointIdColumnType()
  }
  return Incident
}

export function getIncident() { return Incident }

// Set up model associations
Assignment.hasMany(PatrolRound, { foreignKey: 'assignmentId', as: 'rounds' })
PatrolRound.belongsTo(Assignment, { foreignKey: 'assignmentId', as: 'assignment' })

PatrolRound.hasMany(RoundCheckpoint, { foreignKey: 'roundId', as: 'checkpoints' })
RoundCheckpoint.belongsTo(PatrolRound, { foreignKey: 'roundId', as: 'round' })

Assignment.hasMany(AssignmentCheckpoint, { foreignKey: 'assignmentId', as: 'checkpoints' })
AssignmentCheckpoint.belongsTo(Assignment, { foreignKey: 'assignmentId', as: 'assignment' })

// Export models
export { Admin, Guard, Checkpoint, Scan, ScheduleConfig, Assignment, AssignmentCheckpoint, PatrolRound, RoundCheckpoint }

// ==================== GUARD OPERATIONS ====================

// Get all guards
export async function getAllGuards() {
  return await Guard.findAll({
    order: [['id', 'ASC']]
  })
}

// Get guard by ID
export async function getGuardById(id) {
  return await Guard.findByPk(id)
}

// Get guard by name
export async function getGuardByName(name) {
  return await Guard.findOne({ where: { name } })
}

// Create a new guard
export async function createGuard({ name, pin, pinPlaintext, supervisorId = null }) {
  const existingGuards = await Guard.findAll()
  const maxId = existingGuards.length > 0 
    ? Math.max(...existingGuards.map(g => g.id)) 
    : 0
  const normalizedSupervisorId = supervisorId ? Number(supervisorId) : null
  
  const guard = await Guard.create({
    id: maxId + 1,
    name: name.trim(),
    pin,
    pinPlaintext: pinPlaintext || null,
    supervisorId: normalizedSupervisorId,
    role: 'guard',
    isActive: true,
    assignedCheckpoints: [],
    checkpointResetDates: {}
  })
  return guard
}

// Update guard
export async function updateGuard(id, { name, pin, pinPlaintext, supervisorId }) {
  const guard = await Guard.findByPk(id)
  if (!guard) return null
  
  if (name) guard.name = name
  if (pin) guard.pin = pin
  if (pinPlaintext !== undefined) guard.pinPlaintext = pinPlaintext
  if (supervisorId !== undefined) {
    guard.supervisorId = supervisorId ? Number(supervisorId) : null
  }
  
  await guard.save()
  return guard
}

// Delete guard (soft delete - set isActive to false)
export async function deleteGuard(id) {
  const guard = await Guard.findByPk(id)
  if (!guard) return false
  
  guard.isActive = false
  await guard.save()
  return true
}

// Assign checkpoints to guard
export async function assignCheckpointsToGuard(guardId, checkpointIds) {
  const guard = await Guard.findByPk(guardId)
  if (!guard) return false
  
  const resetDates = { ...(guard.checkpointResetDates || {}) }
  
  // Set reset date for each checkpoint
  checkpointIds.forEach(cpId => {
    if (!resetDates[cpId]) {
      resetDates[cpId] = new Date().toISOString()
    }
  })
  
  guard.assignedCheckpoints = checkpointIds
  guard.checkpointResetDates = resetDates
  guard.changed('assignedCheckpoints', true)
  guard.changed('checkpointResetDates', true)
  
  await guard.save()
  return true
}

// Reset checkpoint assignment
export async function resetCheckpointAssignment(guardId, checkpointId) {
  const guard = await Guard.findByPk(guardId)
  if (!guard) return false
  
  const resetDates = { ...(guard.checkpointResetDates || {}) }
  resetDates[checkpointId] = new Date().toISOString()
  guard.checkpointResetDates = resetDates
  guard.changed('checkpointResetDates', true)
  
  await guard.save()
  return true
}

// Get checkpoint reset date
export async function getCheckpointResetDate(guardId, checkpointId) {
  const guard = await Guard.findByPk(guardId)
  if (!guard || !guard.checkpointResetDates) return null
  return guard.checkpointResetDates[checkpointId] || null
}

// Get all guards with assigned checkpoints
export async function getGuardsWithCheckpoints() {
  return await Guard.findAll()
}

// Get guard with checkpoints
export async function getGuardWithCheckpoints(guardId) {
  return await Guard.findByPk(guardId)
}

// Unassign checkpoint from guard
export async function unassignCheckpoint(guardId, checkpointId) {
  const guard = await Guard.findByPk(guardId)
  if (!guard) return false
  
  const assigned = guard.assignedCheckpoints || []
  guard.assignedCheckpoints = assigned.filter(id => String(id) !== String(checkpointId))
  
  await guard.save()
  return true
}

// ==================== CHECKPOINT OPERATIONS ====================

// Get all checkpoints
export async function getAllCheckpoints() {
  return await Checkpoint.findAll({
    order: [['createdAt', 'DESC']]
  })
}

// Get checkpoint by ID
export async function getCheckpointById(id) {
  return await Checkpoint.findByPk(id)
}

// Create checkpoint
export async function createCheckpoint(checkpoint) {
  const id = `cp-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`
  return await Checkpoint.create({
    id,
    ...checkpoint,
    createdAt: new Date(),
    updatedAt: new Date()
  })
}

// Update checkpoint
export async function updateCheckpoint(id, updates) {
  const checkpoint = await Checkpoint.findByPk(id)
  if (!checkpoint) return null
  
  Object.assign(checkpoint, updates, { updatedAt: new Date() })
  await checkpoint.save()
  return checkpoint
}

// Delete checkpoint
export async function deleteCheckpoint(id) {
  const checkpoint = await Checkpoint.findByPk(id)
  if (!checkpoint) return false
  
  await checkpoint.destroy()
  return true
}

// ==================== SCAN OPERATIONS ====================

// Get all scans
export async function getAllScans() {
  return await Scan.findAll({
    order: [['scannedAt', 'DESC']]
  })
}

// Get scans by guard ID
export async function getScansByGuardId(guardId) {
  const scans = await Scan.findAll({
    where: { guardId },
    order: [['scannedAt', 'DESC']]
  })
  
  // Get all checkpoints to map IDs to names
  const checkpoints = await Checkpoint.findAll()
  const checkpointMap = {}
  checkpoints.forEach(cp => {
    checkpointMap[cp.id] = cp.name
  })
  
  // Add checkpoint name to each scan
  return scans.map(scan => ({
    ...scan.toJSON(),
    checkpointName: checkpointMap[scan.checkpointId] || scan.checkpointId,
    timestamp: scan.scannedAt
  }))
}

// Get scans by checkpoint ID
export async function getScansByCheckpointId(checkpointId) {
  return await Scan.findAll({
    where: { checkpointId },
    order: [['scannedAt', 'DESC']]
  })
}

// Get scans by date range
export async function getScansByDateRange(startDate, endDate) {
  return await Scan.findAll({
    where: {
      scannedAt: {
        [sequelize.Sequelize.Op.between]: [new Date(startDate), new Date(endDate)]
      }
    },
    order: [['scannedAt', 'DESC']]
  })
}

// Create scan
export async function createScan(scan) {
  const id = `scan-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`
  return await Scan.create({
    id,
    ...scan,
    scannedAt: scan.scannedAt || new Date()
  })
}

// Delete scan
export async function deleteScan(id) {
  const scan = await Scan.findByPk(id)
  if (!scan) return false
  
  await scan.destroy()
  return true
}

// Delete scans by ids, optionally scoped to a specific guard
export async function deleteScansByIds(ids = [], options = {}) {
  if (!Array.isArray(ids) || ids.length === 0) return 0

  const where = {
    id: {
      [sequelize.Sequelize.Op.in]: ids
    }
  }

  if (typeof options.guardId === 'number') {
    where.guardId = options.guardId
  }

  return await Scan.destroy({ where })
}

// ==================== ADMIN OPERATIONS ====================

// Get admin by email
export async function getAdminByEmail(email) {
  if (!email) return null
  const normalizedEmail = email.trim().toLowerCase()
  if (!normalizedEmail) return null

  return await Admin.findOne({
    where: sequelize.where(
      sequelize.fn('lower', sequelize.col('email')),
      normalizedEmail
    )
  })
}

// Create admin
export async function createAdmin({ email, password, role = 'admin', isActive = true }) {
  const normalizedEmail = email?.trim().toLowerCase()
  return await Admin.create({ email: normalizedEmail, password, role, isActive })
}

// Get all admins
export async function getAllAdmins() {
  return await Admin.findAll()
}

// Get admin by ID
export async function getAdminById(id) {
  return await Admin.findByPk(id)
}

// Update admin
export async function updateAdmin(id, updates = {}) {
  const admin = await Admin.findByPk(id)
  if (!admin) return null

  if (updates.email) {
    admin.email = updates.email.trim().toLowerCase()
  }

  if (typeof updates.isActive === 'boolean') {
    admin.isActive = updates.isActive
  }

  if (updates.role) {
    admin.role = updates.role
  }

  if (updates.password) {
    admin.password = updates.password
  }

  await admin.save()
  return admin
}

// Delete admin
export async function deleteAdmin(id) {
  const admin = await Admin.findByPk(id)
  if (!admin) return false
  await admin.destroy()
  return true
}
