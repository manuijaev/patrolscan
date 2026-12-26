import jwt from 'jsonwebtoken'
import { matchesAnyRole } from '../utils/access.js'
import Admin from '../db/models/Admin.js'

export function requireAuth(role = null) {
  return async (req, res, next) => {
    const authHeader = req.headers.authorization

    if (!authHeader) {
      return res.status(401).json({ message: 'No token provided' })
    }

    const token = authHeader.split(' ')[1]

    try {
      const decoded = jwt.verify(token, process.env.JWT_SECRET)

      if (role) {
        const roles = Array.isArray(role) ? role : [role]
        if (!matchesAnyRole(decoded.role, roles)) {
          return res.status(403).json({ message: 'Forbidden' })
        }
      }

      // For supervisors load manager_id from DB so getBranchAdminId works
      if (decoded.role === 'supervisor') {
        const record = await Admin.findByPk(decoded.id, {
          attributes: ['id', 'email', 'role', 'name', 'managerId', 'isActive']
        })
        if (!record || !record.isActive) {
          return res.status(401).json({ message: 'Account not found or deactivated' })
        }
        req.user = {
          ...decoded,
          managerId: record.managerId  // camelCase Sequelize alias for manager_id
        }
      } else {
        req.user = decoded
      }

      next()
    } catch {
      return res.status(401).json({ message: 'Invalid token' })
    }
  }
}
