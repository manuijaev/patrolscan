import express from 'express'
import {
  updatePatrolMode,
  getPatrolMode,
  saveScheduleConfig,
  getScheduleConfig,
  previewSchedule,
  updatePatrolSettings
} from '../controllers/settings.controller.js'
import { requireAuth, requireRole } from '../middleware/auth.js'
import { requireAuth as requireAuthMw } from '../middleware/auth.middleware.js'

const router = express.Router()

// Unified endpoint: Update patrol mode and schedule together (admin/super-admin only)
router.put('/patrol', requireAuth, requireRole(['admin']), updatePatrolSettings)

// Get current patrol mode (admin/supervisor can read, only admin can write)
router.get('/patrol-mode', requireAuth, requireRole(['admin', 'supervisor']), getPatrolMode)

// Update patrol mode legacy (admin/super-admin only)
router.put('/patrol-mode', requireAuth, requireRole(['admin']), updatePatrolMode)

// Get schedule config (admin/super-admin only)
router.get('/schedule-config', requireAuth, requireRole(['admin']), getScheduleConfig)

// Save schedule config legacy (admin/super-admin only)
router.post('/schedule-config', requireAuth, requireRole(['admin']), saveScheduleConfig)

// Preview schedule (admin/super-admin only)
router.post('/schedule-preview', requireAuth, requireRole(['admin']), previewSchedule)

// Read-only patrol context for supervisors (mode + schedule, no edit)
router.get('/patrol-context', requireAuthMw(['admin', 'supervisor']), getPatrolContext)

async function getPatrolContext(req, res) {
  try {
    const { getBranchAdminId } = await import('../utils/access.js')
    const { getAdminById } = await import('../db/models/index.js')
    const ScheduleConfig = (await import('../db/models/ScheduleConfig.js')).default

    const branchAdminId = await getBranchAdminId(req.user)
    const admin = await getAdminById(branchAdminId)

    if (!admin) {
      return res.status(404).json({ error: 'Branch admin not found' })
    }

    const scheduleConfig = await ScheduleConfig.findOne({
      where: { adminId: branchAdminId }
    })

    res.json({
      patrolMode: admin.patrolMode || 'FREE',
      scheduleConfig: scheduleConfig ? {
        startTime:        scheduleConfig.startTime,
        endTime:          scheduleConfig.endTime,
        frequencyMinutes: scheduleConfig.frequencyMinutes,
        graceMinutes:     scheduleConfig.graceMinutes
      } : null
    })
  } catch (error) {
    console.error('Error getting patrol context:', error)
    res.status(500).json({ error: 'Failed to get patrol context' })
  }
}

export default router
