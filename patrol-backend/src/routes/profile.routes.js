import express from 'express'
import { getMyProfile, updateMyProfile, changeMyPassword } from '../controllers/profile.controller.js'
import { requireAuth } from '../middleware/auth.js'

const router = express.Router()

// All profile routes require authentication
router.get('/me', requireAuth, getMyProfile)
router.put('/me', requireAuth, updateMyProfile)
router.post('/change-password', requireAuth, changeMyPassword)

export default router
