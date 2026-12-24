import jwt from 'jsonwebtoken'
import bcrypt from 'bcrypt'
import { getAdminByEmail, getAdminById, getGuardByName, getAllGuards } from '../db/models/index.js'

function generateToken(user) {
  return jwt.sign(
    { id: user.id, role: user.role, email: user.email },
    process.env.JWT_SECRET,
    { expiresIn: '8h' }
  )
}

function sanitizeUser(admin) {
  return {
    id: admin.id,
    email: admin.email,
    name: admin.name || null,
    phone: admin.phone || null,
    avatar: admin.avatar || null,
    role: admin.role
  }
}

export async function adminLogin(req, res) {
  const { email, password } = req.body

  console.log('Admin login attempt:', email)

  const admin = await getAdminByEmail(email)
  if (!admin) {
    console.log('Admin not found')
    return res.status(401).json({ message: 'Invalid credentials' })
  }
  
  console.log('Admin found:', admin.email)
  
  if (!admin.isActive) {
    console.log('Admin inactive')
    return res.status(401).json({ message: 'Your account has been deactivated. Please contact your administrator.' })
  }

  const match = await bcrypt.compare(password, admin.password)
  console.log('Password match:', match)
  
  if (!match) {
    console.log('Password mismatch')
    return res.status(401).json({ message: 'Invalid credentials' })
  }

  const token = generateToken(admin)
  const response = { token, user: sanitizeUser(admin) }
  
  console.log('Login successful, sending response with user:', response.user)
  res.json(response)
}

// Guard PIN verification - returns guard profile without logging in
export async function verifyGuardPin(req, res) {
  const { pin } = req.body

  if (!pin) {
    return res.status(400).json({ message: 'PIN is required' })
  }

  // Validate PIN format (4 digits)
  if (!/^\d{4}$/.test(pin)) {
    return res.status(400).json({ message: 'Invalid PIN format. PIN must be 4 digits.' })
  }

  // Search for guard by PIN
  const allGuards = await getAllGuards()
  
  console.log('Guard PIN verification attempt')
  
  // Find guard with matching PIN (need to compare hashed PINs)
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

  console.log('Guard found:', guard.name, 'ID:', guard.id)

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
}

// Guard login - completes the login after PIN verification
export async function guardLogin(req, res) {
  const { pin } = req.body

  if (!pin) {
    return res.status(400).json({ message: 'PIN is required' })
  }

  // Validate PIN format (4 digits)
  if (!/^\d{4}$/.test(pin)) {
    return res.status(400).json({ message: 'Invalid PIN format. PIN must be 4 digits.' })
  }

  // Search for guard by PIN
  const allGuards = await getAllGuards()
  
  console.log('Guard login attempt with PIN')
  
  // Find guard with matching PIN (need to compare hashed PINs)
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
}
