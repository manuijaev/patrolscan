import express from 'express'
import {
  previewAssignment,
  createAssignment,
  getAssignments,
  cancelAssignment,
  reassignAssignment,
  getAssignmentRounds,
  updateAssignment,
  deleteAssignment
} from '../controllers/assignments.controller.js'
import { requireAuth, requireRole } from '../middleware/auth.js'

const router = express.Router()

// Preview assignment before creating
router.post('/preview', requireAuth, requireRole(['admin', 'supervisor']), previewAssignment)

// Create new assignment
router.post('/', requireAuth, requireRole(['admin', 'supervisor']), createAssignment)

// Get assignments (with optional filters)
router.get('/', requireAuth, requireRole(['admin', 'supervisor']), getAssignments)

// Get rounds for a specific assignment
router.get('/:id/rounds', requireAuth, requireRole(['admin', 'supervisor']), getAssignmentRounds)

// Update assignment (new endpoint)
router.patch('/:id', requireAuth, requireRole(['admin', 'supervisor']), updateAssignment)

// Delete assignment
router.delete('/:id', requireAuth, requireRole(['admin', 'supervisor']), deleteAssignment)

// Cancel assignment
router.post('/:id/cancel', requireAuth, requireRole(['admin', 'supervisor']), cancelAssignment)

// Reassign to another guard
router.post('/:id/reassign', requireAuth, requireRole(['admin', 'supervisor']), reassignAssignment)

export default router
