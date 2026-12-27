// Checkpoints controller with activity logging
import * as checkpointsDb from '../db/models/index.js'
import { logActivity } from '../utils/activityLog.js'
import sequelize from '../db/config.js'

// Get all checkpoints
export const getAll = async (req, res) => {
  try {
    const { getBranchAdminId } = await import('../utils/access.js')
    const branchAdminId = await getBranchAdminId(req.user)
    
    const allCheckpoints = await checkpointsDb.getAllCheckpoints()
    
    // For super-admin, return all checkpoints
    if (req.user.role === 'super-admin') {
      return res.json(allCheckpoints)
    }
    
    // Filter by branch using adminId (Sequelize camelCase mapping for admin_id)
    const branchCheckpoints = allCheckpoints.filter(cp => cp.adminId === branchAdminId)
    
    console.log(`[Checkpoints] User ${req.user.email} (role: ${req.user.role}) branchAdminId: ${branchAdminId}`)
    console.log(`[Checkpoints] Total checkpoints: ${allCheckpoints.length}, filtered: ${branchCheckpoints.length}`)
    
    res.json(branchCheckpoints)
  } catch (error) {
    console.error('[Checkpoints] Error:', error.message)
    res.status(500).json({ error: 'Failed to fetch checkpoints' })
  }
}

// Get checkpoint by ID
export const getById = async (req, res) => {
  try {
    const checkpoint = await checkpointsDb.getCheckpointById(req.params.id)
    if (!checkpoint) {
      return res.status(404).json({ error: 'Checkpoint not found' })
    }
    res.json(checkpoint)
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch checkpoint' })
  }
}

// Create new checkpoint with GPS data
export const create = async (req, res) => {
  const transaction = await sequelize.transaction()
  
  try {
    const {
      name,
      location,
      description,
      latitude,
      longitude,
      accuracy,
      allowed_radius: allowedRadius,
    } = req.body

    if (!name) {
      await transaction.rollback()
      return res.status(400).json({ error: 'Name is required' })
    }

    // Require GPS-based creation for new checkpoints (but do not enforce a hard accuracy threshold here)
    if (
      typeof latitude !== 'number' ||
      typeof longitude !== 'number' ||
      typeof accuracy !== 'number' ||
      typeof allowedRadius !== 'number'
    ) {
      await transaction.rollback()
      return res.status(400).json({
        error:
          'Latitude, longitude, accuracy, and allowed_radius are required and must be numbers',
      })
    }

    // Get branch admin ID
    const { getBranchAdminId } = await import('../utils/access.js')
    const branchAdminId = await getBranchAdminId(req.user)

    const newCheckpoint = await checkpointsDb.createCheckpoint({
      name,
      location: location || '',
      description: description || '',
      latitude,
      longitude,
      allowed_radius: allowedRadius,
      gps_accuracy_at_creation: accuracy,
      created_by: req.user?.id || null,
      adminId: branchAdminId  // Set branch ownership (Sequelize camelCase for admin_id)
    }, transaction)

    // Log activity
    await logActivity(transaction, {
      adminId:    branchAdminId,
      actorId:    req.user.id,
      actorRole:  req.user.role,
      action:     'checkpoint.create',
      targetType: 'checkpoint',
      targetId:   newCheckpoint.id,
      details: {
        name,
        location: location || '',
        latitude,
        longitude
      }
    })

    await transaction.commit()
    res.status(201).json(newCheckpoint)
  } catch (error) {
    await transaction.rollback()
    res.status(500).json({ error: 'Failed to create checkpoint' })
  }
}

// Update checkpoint (metadata only, not GPS truth)
export const update = async (req, res) => {
  const transaction = await sequelize.transaction()
  
  try {
    const { name, location, description } = req.body

    // Get branch admin ID
    const { getBranchAdminId } = await import('../utils/access.js')
    const branchAdminId = await getBranchAdminId(req.user)

    const updated = await checkpointsDb.updateCheckpoint(req.params.id, {
      name,
      location,
      description,
    }, transaction)

    if (!updated) {
      await transaction.rollback()
      return res.status(404).json({ error: 'Checkpoint not found' })
    }

    // Log activity
    await logActivity(transaction, {
      adminId:    branchAdminId,
      actorId:    req.user.id,
      actorRole:  req.user.role,
      action:     'checkpoint.update',
      targetType: 'checkpoint',
      targetId:   req.params.id,
      details: {
        name,
        location,
        description
      }
    })

    await transaction.commit()
    res.json(updated)
  } catch (error) {
    await transaction.rollback()
    res.status(500).json({ error: 'Failed to update checkpoint' })
  }
}

// Delete checkpoint
export const remove = async (req, res) => {
  const transaction = await sequelize.transaction()
  
  try {
    const checkpointId = req.params.id
    
    // Get branch admin ID
    const { getBranchAdminId } = await import('../utils/access.js')
    const branchAdminId = await getBranchAdminId(req.user)
    
    // Get checkpoint details before deletion
    const checkpoint = await checkpointsDb.getCheckpointById(checkpointId)
    if (!checkpoint) {
      await transaction.rollback()
      return res.status(404).json({ error: 'Checkpoint not found' })
    }
    
    // First, remove this checkpoint from all guard assignments
    const allGuards = await checkpointsDb.getAllGuards()
    const guards = allGuards.filter(g => g.isActive !== false)
    
    for (const guard of guards) {
      if (guard.assignedCheckpoints && guard.assignedCheckpoints.some(id => String(id) === String(checkpointId))) {
        const newAssigned = guard.assignedCheckpoints.filter(id => String(id) !== String(checkpointId))
        await checkpointsDb.assignCheckpointsToGuard(guard.id, newAssigned, transaction)
      }
    }
    
    // Then delete the checkpoint from the database
    const deleted = await checkpointsDb.deleteCheckpoint(checkpointId, transaction)

    if (!deleted) {
      await transaction.rollback()
      return res.status(404).json({ error: 'Checkpoint not found' })
    }

    // Log activity
    await logActivity(transaction, {
      adminId:    branchAdminId,
      actorId:    req.user.id,
      actorRole:  req.user.role,
      action:     'checkpoint.delete',
      targetType: 'checkpoint',
      targetId:   checkpointId,
      details: {
        name: checkpoint.name,
        location: checkpoint.location
      }
    })

    await transaction.commit()
    res.json({ message: 'Checkpoint deleted successfully' })
  } catch (error) {
    await transaction.rollback()
    res.status(500).json({ error: 'Failed to delete checkpoint' })
  }
}
