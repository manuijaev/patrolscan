import express from 'express'
import {
  getActivityLogs,
  getActivityLogStats,
  getActionTypes,
  exportActivityLogs
} from '../controllers/activity-log.controller.js'
import { requireAuth, requireRole } from '../middleware/auth.js'

const router = express.Router()

// All endpoints require admin or super-admin role
// Supervisors can view logs but not export (security consideration)

// Get activity logs with filters
router.get('/', requireAuth, requireRole(['admin', 'supervisor']), getActivityLogs)

// Get statistics
router.get('/stats', requireAuth, requireRole(['admin', 'supervisor']), getActivityLogStats)

// Get unique action types (for filter dropdown)
router.get('/action-types', requireAuth, requireRole(['admin', 'supervisor']), getActionTypes)

// Export to CSV (admin only)
router.get('/export', requireAuth, requireRole(['admin']), exportActivityLogs)

export default router
