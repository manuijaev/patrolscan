import express from 'express'
import bcrypt from 'bcrypt'
import jwt from 'jsonwebtoken'
import crypto from 'crypto'
import { getAdminByEmail, getAllAdmins, createAdmin, getAllGuards, getGuardById } from '../db/models/index.js'
import { sendAdminPasswordResetEmail, sendGuardPinResetEmail } from '../utils/email.js'
import { requireAuth } from '../middleware/auth.middleware.js'

const router = express.Router()

function generateToken(user) {
  return jwt.sign(
    { id: user.id, role: user.role, email: user.email },
    process.env.JWT_SECRET,
    { expiresIn: '8h' }
  )
}

// ─── Admin login ──────────────────────────────────────────────────────────────
router.post('/admin/login', async (req, res) => {
  const { email, password } = req.body

  console.log('Admin login attempt:', email)

  const admin = await getAdminByEmail(email)
  console.log('Admin found:', admin ? admin.email : 'not found')

  if (!admin) return res.status(401).json({ message: 'Invalid credentials' })
  if (admin.isActive === false) {
    return res.status(403).json({ message: 'Your account is disabled' })
  }

  const match = await bcrypt.compare(password, admin.password)
  console.log('Password match:', match)

  if (!match) return res.status(401).json({ message: 'Invalid credentials' })

  const token = generateToken(admin)
  
  // Return user object for frontend
  const user = {
    id: admin.id,
    email: admin.email,
    name: admin.name || null,
    phone: admin.phone || null,
    avatar: admin.avatar || null,
    role: admin.role
  }
  
  console.log('Login successful, sending response with user:', user)
  res.json({ token, user })
})

// ─── Admin registration ───────────────────────────────────────────────────────
router.post('/admin/register', async (req, res) => {
  const { email, password, registrationKey } = req.body

  const normalizedEmail = email?.trim().toLowerCase()
  const trimmedPassword = password?.trim()

  if (!normalizedEmail || !trimmedPassword) {
    return res.status(400).json({ message: 'Email and password are required' })
  }

  if (trimmedPassword.length < 8) {
    return res.status(400).json({ message: 'Password must be at least 8 characters long' })
  }

  const existingAdmin = await getAdminByEmail(normalizedEmail)
  if (existingAdmin) {
    return res.status(409).json({ message: 'Email already in use' })
  }

  const existingAdmins = await getAllAdmins()
  const adminRegistrationKey = process.env.ADMIN_REGISTRATION_KEY?.trim()

  if (existingAdmins.length > 0) {
    if (!adminRegistrationKey) {
      return res.status(403).json({ message: 'Admin registration is closed. Contact an existing admin.' })
    }
    if (!registrationKey || registrationKey !== adminRegistrationKey) {
      return res.status(403).json({ message: 'Invalid admin registration key' })
    }
  }

  const hashedPassword = await bcrypt.hash(trimmedPassword, 10)
  const role = existingAdmins.length === 0 ? 'super-admin' : 'admin'
  const newAdmin = await createAdmin({ email: normalizedEmail, password: hashedPassword, role })

  const token = generateToken(newAdmin)
  return res.status(201).json({ token, role: newAdmin.role || role, message: 'Admin registered successfully' })
})

// ─── Guard PIN verification (shows profile before login) ─────────────────────
router.post('/guard/verify-pin', async (req, res) => {
  const { pin } = req.body

  if (!pin) {
    return res.status(400).json({ message: 'PIN is required' })
  }

  // Validate PIN format (4 digits)
  if (!/^\d{4}$/.test(pin)) {
    return res.status(400).json({ message: 'Invalid PIN format' })
  }

  const allGuards = await getAllGuards()
  
  console.log('Guard PIN verification attempt')
  
  // Find guard with matching PIN
  let guard = null
  for (const g of allGuards) {
    const match = await bcrypt.compare(pin, g.pin)
    if (match) {
      guard = g
      break
    }
  }

  if (!guard) {
    console.log('No guard found with matching PIN')
    return res.status(401).json({ message: 'Invalid PIN' })
  }

  console.log('Guard verified:', guard.name, 'ID:', guard.id)

  // Check if guard account is active
  if (guard.isActive === false) {
    return res.status(401).json({ message: 'This account has been removed. Please contact your administrator.' })
  }

  // Return guard profile (no token yet)
  res.json({ 
    guardId: guard.id, 
    guardName: guard.name,
    message: 'Guard verified'
  })
})

// ─── Guard login ──────────────────────────────────────────────────────────────
router.post('/guard/login', async (req, res) => {
  const { pin } = req.body

  if (!pin) {
    return res.status(400).json({ message: 'PIN is required' })
  }

  // Validate PIN format (4 digits)
  if (!/^\d{4}$/.test(pin)) {
    return res.status(400).json({ message: 'Invalid PIN format' })
  }

  const allGuards = await getAllGuards()
  
  console.log('Guard login attempt')
  
  // Find guard with matching PIN
  let guard = null
  for (const g of allGuards) {
    const match = await bcrypt.compare(pin, g.pin)
    if (match) {
      guard = g
      break
    }
  }

  if (!guard) {
    console.log('No guard found with matching PIN')
    return res.status(401).json({ message: 'Invalid PIN' })
  }

  console.log('Guard logged in:', guard.name, 'ID:', guard.id)

  // Check if guard account is active
  if (guard.isActive === false) {
    return res.status(401).json({ message: 'This account has been removed. Please contact your administrator.' })
  }

  const token = generateToken(guard)
  res.json({ token, role: 'guard', guardId: guard.id, guardName: guard.name })
})

// ─── Admin forgot password ────────────────────────────────────────────────────
router.post('/admin/forgot-password', async (req, res) => {
  const { email } = req.body
  if (!email) return res.status(400).json({ message: 'Email is required' })

  try {
    const admin = await getAdminByEmail(email.trim().toLowerCase())
    if (admin && admin.isActive !== false) {
      const token = crypto.randomBytes(32).toString('hex')
      const expiry = new Date(Date.now() + 60 * 60 * 1000) // 1 hour

      admin.resetToken = token
      admin.resetTokenExpiry = expiry
      await admin.save()

      const appUrl = process.env.APP_URL || 'http://localhost:5173'
      const resetUrl = `${appUrl}/reset-password?token=${token}`

      console.log(`[PatrolScan] Sending reset email to: ${admin.email}`)
      console.log(`[PatrolScan] Reset URL: ${resetUrl}`)
      await sendAdminPasswordResetEmail(admin.email, resetUrl)
      console.log(`[PatrolScan] Reset email dispatched`)
    }

    res.json({ message: 'If that email is registered, a reset link has been sent.' })
  } catch (err) {
    console.error('Forgot password error:', err.message || err)
    res.status(500).json({ message: 'Failed to process request' })
  }
})

// ─── Admin reset password ─────────────────────────────────────────────────────
router.post('/admin/reset-password', async (req, res) => {
  const { token, password } = req.body
  if (!token || !password) {
    return res.status(400).json({ message: 'Token and new password are required' })
  }
  if (password.length < 8) {
    return res.status(400).json({ message: 'Password must be at least 8 characters' })
  }

  try {
    const { Admin } = await import('../db/models/index.js')
    const admin = await Admin.findOne({ where: { resetToken: token } })

    if (!admin) {
      return res.status(400).json({ message: 'Invalid or expired reset link' })
    }
    if (!admin.resetTokenExpiry || new Date() > new Date(admin.resetTokenExpiry)) {
      return res.status(400).json({ message: 'Reset link has expired. Please request a new one.' })
    }

    admin.password = await bcrypt.hash(password, 10)
    admin.resetToken = null
    admin.resetTokenExpiry = null
    await admin.save()

    res.json({ message: 'Password updated successfully. You can now sign in.' })
  } catch (err) {
    console.error('Reset password error:', err.message || err)
    res.status(500).json({ message: 'Failed to reset password' })
  }
})

// ─── Admin: generate guard PIN reset token ────────────────────────────────────
router.post('/guard/request-pin-reset', requireAuth(['admin', 'supervisor']), async (req, res) => {
  const { guardId } = req.body
  if (!guardId) return res.status(400).json({ message: 'guardId is required' })

  try {
    const guard = await getGuardById(Number(guardId))
    if (!guard) return res.status(404).json({ message: 'Guard not found' })
    if (guard.isActive === false) return res.status(400).json({ message: 'Guard account is inactive' })

    const token = String(Math.floor(100000 + Math.random() * 900000))
    const expiry = new Date(Date.now() + 30 * 60 * 1000) // 30 minutes

    guard.pinResetToken = token
    guard.pinResetTokenExpiry = expiry
    await guard.save()

    const admin = await getAdminByEmail(req.user?.email || '')
    const adminEmail = admin?.email || req.user?.email
    if (adminEmail) {
      await sendGuardPinResetEmail(adminEmail, guard.name, token)
    }

    res.json({
      message: `PIN reset token generated for ${guard.name}. It expires in 30 minutes.`,
      token,
      guardName: guard.name,
      expiresAt: expiry.toISOString(),
    })
  } catch (err) {
    console.error('Guard PIN reset request error:', err.message || err)
    res.status(500).json({ message: 'Failed to generate reset token' })
  }
})

// ─── Guard: redeem PIN reset token ────────────────────────────────────────────
router.post('/guard/reset-pin', async (req, res) => {
  const { guardName, token, newPin } = req.body // Changed from "username" to "guardName"

  if (!guardName || !token || !newPin) {
    return res.status(400).json({ message: 'Guard name, token and new PIN are required' })
  }
  if (!/^\d{4}$/.test(newPin)) {
    return res.status(400).json({ message: 'PIN must be exactly 4 digits' })
  }

  try {
    const allGuards = await getAllGuards()
    
    // Find guard by name (case-insensitive)
    const guard = allGuards.find(g => g.name.toLowerCase() === guardName.toLowerCase().trim())

    if (!guard) return res.status(400).json({ message: 'Invalid guard name or token' })
    if (guard.isActive === false) return res.status(400).json({ message: 'Account is inactive' })
    if (!guard.pinResetToken || guard.pinResetToken !== token) {
      return res.status(400).json({ message: 'Invalid or expired token' })
    }
    if (!guard.pinResetTokenExpiry || new Date() > new Date(guard.pinResetTokenExpiry)) {
      return res.status(400).json({ message: 'Token has expired. Ask your supervisor to generate a new one.' })
    }

    // Check if new PIN is already in use by another guard
    const pinInUse = allGuards.some(g => 
      g.id !== guard.id && // Not this guard
      g.pinPlaintext === newPin && 
      g.isActive !== false
    )
    
    if (pinInUse) {
      return res.status(400).json({ 
        message: `PIN ${newPin} is already in use. Please choose a different PIN.` 
      })
    }

    guard.pin = await bcrypt.hash(newPin, 10)
    guard.pinPlaintext = newPin // Store plaintext
    guard.pinResetToken = null
    guard.pinResetTokenExpiry = null
    await guard.save()

    res.json({ message: 'PIN updated successfully. You can now sign in.' })
  } catch (err) {
    console.error('Guard PIN reset error:', err.message || err)
    res.status(500).json({ message: 'Failed to reset PIN' })
  }
})

export default router
