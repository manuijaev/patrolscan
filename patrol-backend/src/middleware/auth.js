import jwt from 'jsonwebtoken'
import { matchesAnyRole } from '../utils/access.js'
import { getAdminById } from '../db/models/index.js'

export async function requireAuth(req, res, next) {
  const authHeader = req.headers.authorization || ''
  const [, token] = authHeader.split(' ')

  if (!token) {
    return res.status(401).json({ message: 'Missing token' })
  }

  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET)
    
    // For guards, just validate token (no database lookup needed)
    if (payload.role === 'guard') {
      req.user = payload
      return next()
    }
    
    // For admins, check current status in database
    const admin = await getAdminById(payload.id)
    if (!admin) {
      return res.status(401).json({ message: 'User not found' })
    }
    
    if (!admin.isActive) {
      return res.status(401).json({ message: 'Account deactivated' })
    }
    
    // Use current role from database, not from token
    req.user = {
      id: admin.id,
      email: admin.email,
      role: admin.role,
      name: admin.name
    }
    
    return next()
  } catch (err) {
    return res.status(401).json({ message: 'Invalid token' })
  }
}

export function requireRole(expected) {
  const roles = Array.isArray(expected) ? expected : [expected]
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ message: 'Unauthorized' })
    }

    if (expected && !matchesAnyRole(req.user.role, roles)) {
      return res.status(403).json({ message: 'Forbidden' })
    }

    return next()
  }
}
