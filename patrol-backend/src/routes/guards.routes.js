import express from 'express'
import {
  listGuards,
  createGuard,
  updateGuardController,
  removeGuard,
  assignCheckpointsController,
  unassignCheckpointController,
} from '../controllers/guards.controller.js'
import { getMyPatrol, getOpenRounds, getScanAuthorization } from '../controllers/guards-patrol.controller.js'
import { requireAuth, requireRole } from '../middleware/auth.js'

const router = express.Router()

// Guard-only endpoints (authenticated as guard)
router.get('/me/patrol', requireAuth, requireRole(['guard']), getMyPatrol)
router.get('/me/open-rounds', requireAuth, requireRole(['guard']), getOpenRounds)
router.get('/me/scan-authorization', requireAuth, requireRole(['guard']), getScanAuthorization)

// Admin/Supervisor endpoints
router.get('/', requireAuth, requireRole(['admin', 'supervisor']), listGuards)
router.post('/', requireAuth, requireRole(['admin', 'supervisor']), createGuard)
router.put('/:id', requireAuth, requireRole(['admin', 'supervisor']), updateGuardController)
router.delete('/:id', requireAuth, requireRole(['admin', 'supervisor']), removeGuard)
router.put('/:id/assign-checkpoints', requireAuth, requireRole(['admin', 'supervisor']), assignCheckpointsController)
router.delete('/:id/unassign-checkpoint/:checkpointId', requireAuth, requireRole(['admin', 'supervisor']), unassignCheckpointController)

export default router
