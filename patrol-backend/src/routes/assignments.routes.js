import express from 'express'
import {
  previewAssignment,
  createAssignment,
  getAssignments,
  cancelAssignment,
  reassignAssignment
} from '../controllers/assignments.controller.js'
import { requireAuth, requireRole } from '../middleware/auth.js'

const router = express.Router()

// Preview assignment before creating
router.post('/preview', requireAuth, requireRole(['admin', 'supervisor']), previewAssignment)

// Create new assignment
router.post('/', requireAuth, requireRole(['admin', 'supervisor']), createAssignment)

// Get assignments (with optional filters)
router.get('/', requireAuth, requireRole(['admin', 'supervisor']), getAssignments)

// Cancel assignment
router.post('/:id/cancel', requireAuth, requireRole(['admin', 'supervisor']), cancelAssignment)

// Reassign to another guard
router.post('/:id/reassign', requireAuth, requireRole(['admin', 'supervisor']), reassignAssignment)

export default router
