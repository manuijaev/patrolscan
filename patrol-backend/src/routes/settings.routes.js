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

const router = express.Router()

// Unified endpoint: Update patrol mode and schedule together
router.put('/patrol', requireAuth, requireRole(['admin']), updatePatrolSettings)

// Get current patrol mode
router.get('/patrol-mode', requireAuth, requireRole(['admin']), getPatrolMode)

// Update patrol mode (legacy - use /patrol instead)
router.put('/patrol-mode', requireAuth, requireRole(['admin']), updatePatrolMode)

// Get schedule config
router.get('/schedule-config', requireAuth, requireRole(['admin']), getScheduleConfig)

// Save schedule config (legacy - use /patrol instead)
router.post('/schedule-config', requireAuth, requireRole(['admin']), saveScheduleConfig)

// Preview schedule (generate slots without saving)
router.post('/schedule-preview', requireAuth, requireRole(['admin']), previewSchedule)

export default router
