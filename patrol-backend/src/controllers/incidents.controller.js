import { Sequelize, Op } from 'sequelize'
import * as db from '../db/models/index.js'
import { getBranchAdminId, getAccessibleGuardIds } from '../utils/access.js'

// Guard creates incident — stamps admin_id for branch tracing
export const create = async (req, res) => {
  try {
    const guardId = req.user.id
    const { checkpointId, comment, images } = req.body
    const normalizedCheckpointId = String(checkpointId || '').trim()
    const normalizedComment = String(comment || '').trim()

    if (!guardId) {
      return res.status(401).json({ error: 'Guard not authenticated' })
    }
    if (!normalizedCheckpointId) {
      return res.status(400).json({ error: 'Checkpoint is required' })
    }
    if (!normalizedComment) {
      return res.status(400).json({ error: 'Incident description is required' })
    }

    const checkpoint = await db.getCheckpointById(normalizedCheckpointId)
    if (!checkpoint) {
      return res.status(404).json({ error: 'Checkpoint not found' })
    }

    const safeImages =
      Array.isArray(images) && images.length
        ? images.slice(0, 10).filter(img => typeof img === 'string' && img.length <= 2_000_000)
        : []

    // Resolve branch admin for this guard
    const branchAdminId = await getBranchAdminId(req.user)

    const Incident = await db.initIncidentModel()
    const newIncident = await Incident.create({
      guardId,
      checkpointId: normalizedCheckpointId,
      comment: normalizedComment,
      images: safeImages,
      admin_id: branchAdminId   // stamp branch
    })

    res.status(201).json(newIncident)
  } catch (error) {
    console.error('Error creating incident:', error)
    const detail =
      error?.original?.detail ||
      error?.original?.message ||
      error?.message ||
      'Failed to create incident'
    res.status(500).json({ error: detail })
  }
}

// Admin / supervisor gets incidents — branch-scoped via guard IDs
export const getAll = async (req, res) => {
  try {
    const branchAdminId = await getBranchAdminId(req.user)
    const accessibleGuardIds = await getAccessibleGuardIds(req.user, branchAdminId)

    if (accessibleGuardIds.length === 0) {
      return res.json([])
    }

    const Incident = await db.initIncidentModel()
    const dbIncidents = await Incident.findAll({
      where: { guardId: { [Op.in]: accessibleGuardIds } },
      order: [['createdAt', 'DESC']]
    })

    const allGuards  = await db.getGuardsWithCheckpoints()
    const allCheckpoints = await db.getAllCheckpoints()

    const enriched = dbIncidents.map(incident => {
      const guard      = allGuards.find(g => g.id === incident.guardId)
      const checkpoint = allCheckpoints.find(cp => cp.id === incident.checkpointId)
      return {
        id:             incident.id,
        guardId:        incident.guardId,
        checkpointId:   incident.checkpointId,
        comment:        incident.comment,
        images:         incident.images,
        createdAt:      incident.createdAt,
        guardName:      guard      ? guard.name      : 'Unknown Guard',
        checkpointName: checkpoint ? checkpoint.name : 'Unknown Checkpoint'
      }
    })

    res.json(enriched)
  } catch (error) {
    console.error('Error fetching incidents:', error)
    res.status(500).json({ error: 'Failed to fetch incidents' })
  }
}

// Delete incident — scope-checked so admins cannot delete across branches
export const remove = async (req, res) => {
  try {
    const branchAdminId = await getBranchAdminId(req.user)
    const accessibleGuardIds = new Set(await getAccessibleGuardIds(req.user, branchAdminId))

    const Incident = await db.initIncidentModel()
    const incident  = await Incident.findByPk(req.params.id)

    if (!incident) {
      return res.status(404).json({ error: 'Incident not found' })
    }

    if (!accessibleGuardIds.has(incident.guardId)) {
      return res.status(403).json({ error: 'Forbidden' })
    }

    await incident.destroy()
    res.json({ message: 'Incident deleted successfully' })
  } catch (error) {
    console.error('Error deleting incident:', error)
    res.status(500).json({ error: 'Failed to delete incident' })
  }
}
