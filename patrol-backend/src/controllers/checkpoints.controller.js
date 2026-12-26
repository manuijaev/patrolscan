import * as checkpointsDb from '../db/models/index.js'

// Get all checkpoints
export const getAll = async (req, res) => {
  try {
    const { getBranchAdminId } = await import('../utils/access.js')
    const branchAdminId = await getBranchAdminId(req.user)
    
    const allCheckpoints = await checkpointsDb.getAllCheckpoints()
    // Filter by branch using adminId (Sequelize camelCase mapping for admin_id)
    const branchCheckpoints = allCheckpoints.filter(cp => cp.adminId === branchAdminId)
    res.json(branchCheckpoints)
  } catch (error) {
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
      return res.status(400).json({ error: 'Name is required' })
    }

    // Require GPS-based creation for new checkpoints (but do not enforce a hard accuracy threshold here)
    if (
      typeof latitude !== 'number' ||
      typeof longitude !== 'number' ||
      typeof accuracy !== 'number' ||
      typeof allowedRadius !== 'number'
    ) {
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
    })

    res.status(201).json(newCheckpoint)
  } catch (error) {
    res.status(500).json({ error: 'Failed to create checkpoint' })
  }
}

// Update checkpoint (metadata only, not GPS truth)
export const update = async (req, res) => {
  try {
    const { name, location, description } = req.body

    const updated = await checkpointsDb.updateCheckpoint(req.params.id, {
      name,
      location,
      description,
    })

    if (!updated) {
      return res.status(404).json({ error: 'Checkpoint not found' })
    }

    res.json(updated)
  } catch (error) {
    res.status(500).json({ error: 'Failed to update checkpoint' })
  }
}

// Delete checkpoint
export const remove = async (req, res) => {
  try {
    const checkpointId = req.params.id
    
    // First, remove this checkpoint from all guard assignments
    const allGuards = await checkpointsDb.getAllGuards()
    const guards = allGuards.filter(g => g.isActive !== false)
    
    for (const guard of guards) {
      if (guard.assignedCheckpoints && guard.assignedCheckpoints.some(id => String(id) === String(checkpointId))) {
        const newAssigned = guard.assignedCheckpoints.filter(id => String(id) !== String(checkpointId))
        await checkpointsDb.assignCheckpointsToGuard(guard.id, newAssigned)
      }
    }
    
    // Then delete the checkpoint from the database
    const deleted = await checkpointsDb.deleteCheckpoint(checkpointId)

    if (!deleted) {
      return res.status(404).json({ error: 'Checkpoint not found' })
    }

    res.json({ message: 'Checkpoint deleted successfully' })
  } catch (error) {
    res.status(500).json({ error: 'Failed to delete checkpoint' })
  }
}
