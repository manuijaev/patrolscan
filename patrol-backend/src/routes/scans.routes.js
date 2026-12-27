import express from 'express'
import {
  getAll,
  getByGuard,
  getByDateRange,
  recordScan,
  remove,
  removeBulk,
  sendAlert,
  getAlerts,
  acknowledgeAlert,
} from '../controllers/scans.controller.js'
import { requireAuth } from '../middleware/auth.middleware.js'

const router = express.Router()

// Guard can record scans
router.post('/record', requireAuth(), recordScan)

// Guard can send emergency alert
router.post('/alert', requireAuth(), sendAlert)

// Guard can get their own scans
router.get('/my-scans', requireAuth(), getByGuard)

// Admin routes
router.get('/', requireAuth(['admin', 'supervisor']), getAll)
router.get('/date-range', requireAuth(['admin', 'supervisor']), getByDateRange)
router.get('/alerts', requireAuth(['admin', 'supervisor']), getAlerts)
router.post('/alerts/:id/acknowledge', requireAuth(['admin', 'supervisor']), acknowledgeAlert)
router.delete('/bulk-delete', requireAuth(['admin', 'supervisor']), removeBulk)
router.delete('/:id', requireAuth(['admin', 'supervisor']), remove)

export default router
