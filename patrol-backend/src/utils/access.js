export function isSuperAdminRole(role) {
  return role === 'super-admin'
}

export function isAdminRole(role) {
  return role === 'admin' || isSuperAdminRole(role)
}

export function matchesRole(userRole, expectedRole) {
  if (!userRole || !expectedRole) return false
  if (expectedRole === 'admin') return isAdminRole(userRole)
  return userRole === expectedRole
}

export function matchesAnyRole(userRole, allowedRoles = []) {
  const roles = Array.isArray(allowedRoles) ? allowedRoles : [allowedRoles]
  return roles.some(role => matchesRole(userRole, role))
}

/**
 * Get the branch admin ID for a user
 * Always queries database to ensure moves take effect immediately
 * 
 * @param {Object} user - User object from req.user (must have id and role)
 * @returns {Promise<number>} Branch admin ID
 * @throws {Error} If user role is invalid or database lookup fails
 */
export async function getBranchAdminId(user) {
  if (!user || !user.id || !user.role) {
    throw new Error('Invalid user object: id and role required')
  }

  // Super-admin and admin are branch admins themselves
  if (user.role === 'super-admin' || user.role === 'admin') {
    return user.id
  }

  // Supervisor: look up their manager_id
  if (user.role === 'supervisor') {
    const { getAdminById } = await import('../db/models/index.js')
    const supervisor = await getAdminById(user.id)
    
    if (!supervisor) {
      throw new Error(`Supervisor not found: ${user.id}`)
    }
    
    // managerId is the Sequelize camelCase alias for manager_id column
    // If no manager assigned, supervisor acts as their own branch admin
    if (!supervisor.managerId) {
      return user.id // Supervisor is their own branch admin
    }
    
    return supervisor.managerId
  }

  // Guard: look up supervisor, then supervisor's manager_id
  if (user.role === 'guard') {
    const { getGuardById, getAdminById } = await import('../db/models/index.js')
    const guard = await getGuardById(user.id)
    
    if (!guard) {
      throw new Error(`Guard not found: ${user.id}`)
    }
    
    if (!guard.supervisorId) {
      throw new Error(`Guard ${user.id} has no supervisor assigned`)
    }
    
    const supervisor = await getAdminById(guard.supervisorId)
    
    if (!supervisor) {
      throw new Error(`Guard's supervisor not found: ${guard.supervisorId}`)
    }
    
    // If supervisor has no manager, supervisor acts as branch admin
    if (!supervisor.managerId) {
      return supervisor.id
    }
    
    return supervisor.managerId
  }

  throw new Error(`Unknown user role: ${user.role}`)
}

export function filterGuardsByUser(user, guards = []) {
  const normalized = Array.isArray(guards) ? guards.filter(g => g.isActive !== false) : []
  if (user?.role === 'supervisor') {
    return normalized.filter(g => Number(g.supervisorId) === Number(user.id))
  }
  return normalized
}

/**
 * Get IDs of guards accessible to a user based on their role and branch
 * Super-admin and admin: all guards in their branch
 * Supervisor: only guards assigned to them
 * 
 * @param {Object} user - User object from req.user
 * @param {number} branchAdminId - Branch admin ID (from getBranchAdminId)
 * @returns {Promise<number[]>} Array of accessible guard IDs
 */
export async function getAccessibleGuardIds(user, branchAdminId) {
  const { getAllGuards, getAdminById } = await import('../db/models/index.js')
  
  // Super-admin can access all guards
  if (user.role === 'super-admin') {
    const allGuards = await getAllGuards()
    return allGuards.filter(g => g.isActive).map(g => g.id)
  }
  
  // Admin can access all guards in their branch
  if (user.role === 'admin') {
    // Get all supervisors in this branch
    const Admin = (await import('../db/models/Admin.js')).default
    const supervisors = await Admin.findAll({
      where: {
        role: 'supervisor',
        managerId: branchAdminId,  // camelCase Sequelize alias for manager_id
        isActive: true
      }
    })
    
    const supervisorIds = supervisors.map(s => s.id)
    
    // Get all guards under these supervisors
    const allGuards = await getAllGuards()
    return allGuards
      .filter(g => g.isActive && supervisorIds.includes(g.supervisorId))
      .map(g => g.id)
  }
  
  // Supervisor can only access their own guards
  if (user.role === 'supervisor') {
    const allGuards = await getAllGuards()
    return allGuards
      .filter(g => g.isActive && g.supervisorId === user.id)
      .map(g => g.id)
  }
  
  // Guards cannot access other guards
  if (user.role === 'guard') {
    return [user.id]
  }
  
  return []
}

/**
 * Get IDs of admins whose assignments should be visible to a user
 * Super-admin: ALL admins
 * Admin: themselves + their supervisors
 * Supervisor: only themselves
 * 
 * @param {Object} user - User object from req.user
 * @param {number} branchAdminId - Branch admin ID (from getBranchAdminId)
 * @returns {Promise<number[]>} Array of accessible admin IDs
 */
export async function getAccessibleAdminIds(user, branchAdminId) {
  const Admin = (await import('../db/models/Admin.js')).default
  
  // Super-admin can see all assignments
  if (user.role === 'super-admin') {
    const allAdmins = await Admin.findAll({
      where: { isActive: true },
      attributes: ['id']
    })
    return allAdmins.map(a => a.id)
  }
  
  // Admin can see their own + their supervisors' assignments
  if (user.role === 'admin') {
    const supervisors = await Admin.findAll({
      where: {
        role: 'supervisor',
        managerId: branchAdminId,
        isActive: true
      },
      attributes: ['id']
    })
    
    return [branchAdminId, ...supervisors.map(s => s.id)]
  }
  
  // Supervisor can see their own + their admin's assignments
  if (user.role === 'supervisor') {
    const Admin = (await import('../db/models/Admin.js')).default
    const supervisor = await Admin.findByPk(user.id)
    
    if (supervisor && supervisor.managerId) {
      // Return supervisor's ID + their manager (admin) ID
      return [user.id, supervisor.managerId]
    }
    
    // If no manager, just return their own
    return [user.id]
  }
  
  return []
}

export function guardBelongsToUser(user, guard) {
  if (!guard) return false
  if (user?.role === 'supervisor') {
    return Number(guard.supervisorId) === Number(user.id)
  }
  return true
}

export function guardIdSet(guards = []) {
  return new Set(guards.map(g => Number(g.id)))
}

export function filterScansByGuardIds(scans = [], guardIds = new Set()) {
  if (!guardIds || guardIds.size === 0) return []
  return scans.filter(scan => guardIds.has(Number(scan.guardId)))
}

export function filterIncidentsByGuardIds(incidents = [], guardIds = new Set()) {
  if (!guardIds || guardIds.size === 0) return []
  return incidents.filter(incident => guardIds.has(Number(incident.guardId)))
}
