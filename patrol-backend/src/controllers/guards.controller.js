import bcrypt from 'bcrypt'
import {
  createGuard as dbCreateGuard,
  updateGuard as dbUpdateGuard,
  deleteGuard as dbDeleteGuard,
  assignCheckpointsToGuard,
  getGuardsWithCheckpoints,
  unassignCheckpoint as dbUnassignCheckpoint,
  getCheckpointResetDate,
  getGuardById,
  getAllGuards
} from '../db/models/index.js'
import { getAllScans } from '../db/models/index.js'
import { getBranchAdminId, guardBelongsToUser } from '../utils/access.js'
import Admin from '../db/models/Admin.js'
import { Op } from 'sequelize'

export async function listGuards(req, res) {
  const { getBranchAdminId: branchFn, getAccessibleGuardIds } = await import('../utils/access.js')
  const branchAdminId = await branchFn(req.user)
  
  const allGuards = await getGuardsWithCheckpoints()
  const accessibleIds = new Set(await getAccessibleGuardIds(req.user, branchAdminId))
  const accessibleGuards = allGuards.filter(g => accessibleIds.has(g.id) && g.isActive !== false)

  const scans = await getAllScans()
  const guardIdSet = new Set(accessibleGuards.map(g => g.id))
  const accessibleScans = scans.filter(s => guardIdSet.has(Number(s.guardId)))
  
  const now = new Date()
  
  const guardsWithStatus = await Promise.all(accessibleGuards.map(async g => {
    const guardScans = []
    
    for (const cpId of (g.assignedCheckpoints || [])) {
      const resetDate = await getCheckpointResetDate(g.id, cpId)
      const resetDateObj = resetDate ? new Date(resetDate) : null
      
      const hasScan = accessibleScans.some(s => 
        Number(s.guardId) === Number(g.id) && 
        String(s.checkpointId) === String(cpId) &&
        s.result !== 'failed' &&
        (!resetDateObj || new Date(s.scannedAt) >= resetDateObj)
      )
      
      if (hasScan) guardScans.push(cpId)
    }
    
    return {
      id: g.id,
      name: g.name,
      role: g.role,
      pin: g.pinPlaintext || '****',
      supervisorId: g.supervisorId || null,
      assignedCheckpoints: g.assignedCheckpoints || [],
      completedCheckpoints: guardScans,
    }
  }))

  res.json(guardsWithStatus)
}

export async function createGuard(req, res) {
  const { name, pin, supervisorId: requestedSupervisorId } = req.body

  if (!name || typeof name !== 'string') {
    return res.status(400).json({ message: 'Name is required' })
  }

  if (!pin || !/^\d{4}$/.test(pin)) {
    return res.status(400).json({ message: 'PIN must be 4 digits' })
  }

  // Check if PIN is already in use by another active guard
  const allGuards = await getAllGuards()
  const pinInUse = allGuards.some(g => g.pinPlaintext === pin && g.isActive !== false)
  
  if (pinInUse) {
    return res.status(400).json({ 
      message: `PIN ${pin} is already in use by another guard. Please choose a different PIN.` 
    })
  }

  // Allow admin, super-admin, and supervisor to create guards
  const isSupervisor = req.user?.role === 'supervisor'
  const isAdmin = req.user?.role === 'admin' || req.user?.role === 'super-admin'
  
  let normalizedSupervisorId = null
  
  if (isSupervisor) {
    // Supervisor creates guard under themselves
    normalizedSupervisorId = Number(req.user.id)
  } else if (isAdmin && requestedSupervisorId) {
    // Admin can assign to any supervisor
    normalizedSupervisorId = Number.isFinite(Number(requestedSupervisorId))
      ? Number(requestedSupervisorId)
      : null
  }

  if (!normalizedSupervisorId) {
    return res.status(400).json({ message: 'Supervisor assignment is required' })
  }

  const hashedPin = bcrypt.hashSync(pin, 10)
  console.log('Creating guard:', name, 'PIN:', pin, 'Supervisor:', normalizedSupervisorId)
  
  const guard = await dbCreateGuard({
    name: name.trim(),
    pin: hashedPin,
    pinPlaintext: pin, // Store actual PIN for dashboard display
    supervisorId: normalizedSupervisorId
  })
  
  console.log('Guard created:', guard.name, 'ID:', guard.id, 'PIN:', guard.pinPlaintext)

  return res.status(201).json({
    id: guard.id,
    name: guard.name,
    role: guard.role,
    pin: guard.pinPlaintext, // Return plaintext PIN to show on dashboard
    assignedCheckpoints: [],
  })
}

export async function updateGuardController(req, res) {
  const { id } = req.params
  const { name, pin, supervisorId } = req.body

  if (!name && !pin && supervisorId === undefined) {
    return res.status(400).json({ message: 'Name, PIN or supervisor is required' })
  }

  const guard = await getGuardById(Number(id))
  if (!guard) {
    return res.status(404).json({ message: 'Guard not found' })
  }

  if (!guardBelongsToUser(req.user, guard)) {
    return res.status(403).json({ message: 'Forbidden' })
  }

  const updates = {}
  if (name) updates.name = name.trim()
  
  if (pin && /^\d{4}$/.test(pin)) {
    // Check if new PIN is already in use by another guard
    const allGuards = await getAllGuards()
    const pinInUse = allGuards.some(g => 
      g.id !== Number(id) && // Not this guard
      g.pinPlaintext === pin && 
      g.isActive !== false
    )
    
    if (pinInUse) {
      return res.status(400).json({ 
        message: `PIN ${pin} is already in use by another guard. Please choose a different PIN.` 
      })
    }
    
    updates.pin = bcrypt.hashSync(pin, 10)
    updates.pinPlaintext = pin // Store plaintext for dashboard
  }

  if (supervisorId !== undefined && req.user?.role !== 'supervisor') {
    updates.supervisorId = Number.isFinite(Number(supervisorId))
      ? Number(supervisorId)
      : null
  }

  const updatedGuard = await dbUpdateGuard(Number(id), updates)

  if (!updatedGuard) {
    return res.status(404).json({ message: 'Guard not found' })
  }

  return res.json({
    id: updatedGuard.id,
    name: updatedGuard.name,
    role: updatedGuard.role,
    supervisorId: updatedGuard.supervisorId,
    pin: updatedGuard.pinPlaintext, // Return plaintext PIN
  })
}

export async function removeGuard(req, res) {
  const { id } = req.params

  const guard = await getGuardById(Number(id))
  if (!guard) {
    return res.status(404).json({ message: 'Guard not found' })
  }

  if (!guardBelongsToUser(req.user, guard)) {
    return res.status(403).json({ message: 'Forbidden' })
  }

  const success = await dbDeleteGuard(Number(id))

  if (!success) {
    return res.status(404).json({ message: 'Guard not found' })
  }

  return res.json({ message: 'Guard deleted successfully' })
}

export async function assignCheckpointsController(req, res) {
  const { id } = req.params
  const { checkpointIds } = req.body

  if (!checkpointIds || !Array.isArray(checkpointIds)) {
    return res.status(400).json({ message: 'checkpointIds array is required' })
  }

  const guard = await getGuardById(Number(id))
  if (!guard) {
    return res.status(404).json({ message: 'Guard not found' })
  }

  if (!guardBelongsToUser(req.user, guard)) {
    return res.status(403).json({ message: 'Forbidden' })
  }

  const success = await assignCheckpointsToGuard(Number(id), checkpointIds)

  if (!success) {
    return res.status(404).json({ message: 'Guard not found' })
  }

  return res.json({ message: 'Checkpoints assigned successfully' })
}

export async function unassignCheckpointController(req, res) {
  const { id, checkpointId } = req.params

  const guard = await getGuardById(Number(id))
  if (!guard) {
    return res.status(404).json({ message: 'Guard not found' })
  }

  if (!guardBelongsToUser(req.user, guard)) {
    return res.status(403).json({ message: 'Forbidden' })
  }

  const success = await dbUnassignCheckpoint(Number(id), checkpointId)

  if (!success) {
    return res.status(404).json({ message: 'Guard or checkpoint not found' })
  }

  return res.json({ message: 'Checkpoint unassigned successfully' })
}
