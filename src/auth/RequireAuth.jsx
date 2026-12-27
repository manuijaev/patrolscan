import { Navigate } from 'react-router-dom'
import { getUser } from './authStore'

function matchesRole(userRole, expectedRole) {
  if (!expectedRole) return true
  if (expectedRole === 'admin') {
    return userRole === 'admin' || userRole === 'super-admin'
  }
  return userRole === expectedRole
}

export default function RequireAuth({
  children,
  role,
  loginPath = '/admin-login',
}) {
  const user = getUser()

  if (!user) {
    return <Navigate to={loginPath} replace />
  }

  if (role) {
    const roles = Array.isArray(role) ? role : [role]
    const allowed = roles.some(expected => matchesRole(user.role, expected))
    if (!allowed) {
      // Redirect to the appropriate home for this role
      const fallback = user.role === 'supervisor' ? '/supervisor-dashboard' : '/dashboard'
      return <Navigate to={fallback} replace />
    }
  }

  return children
}
