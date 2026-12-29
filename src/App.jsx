import { Routes, Route, Navigate } from 'react-router-dom'
import Layout from './components/layout/Layout'

import Dashboard from './pages/Dashboard'
import Patrols from './pages/Patrols'
import Guards from './pages/Guards'
import Checkpoints from './pages/Checkpoints'
import CreateCheckpoint from './pages/CreateCheckpoint'
import IncidentReports from './pages/IncidentReports'
import Incidents from './pages/Incidents'
import Analytics from './pages/Analytics'
import ScanQR from './pages/ScanQR'
import ScanResult from './pages/ScanResult'
import GuardDashboard from './pages/GuardDashboard'
import GuardHome from './pages/GuardHome'
import UpcomingAssignments from './pages/UpcomingAssignments'
import SupervisorDashboard from './pages/SupervisorDashboard'
import Settings from './pages/Settings'
import ActivityLog from './pages/ActivityLog'
import AdminLogin from './auth/AdminLogin'
import AdminForgotPassword from './auth/AdminForgotPassword'
import AdminResetPassword from './auth/AdminResetPassword'
import AdminAcceptInvite from './auth/AdminAcceptInvite'
import GuardLogin from './auth/GuardLogin'
import RequireAuth from './auth/RequireAuth'
import { getUser } from './auth/authStore'
import { useState } from 'react'
import { useApplyUpdateOnNavigation } from './utils/pwaUpdate'
import PWAInstallPrompt from './components/PWAInstallPrompt'
import DynamicManifest from './components/DynamicManifest'
import AppSplash, { shouldShowSplash } from './components/AppSplash'

function GuardLoginPage() {
  const user = getUser()
  
  // If guard is already logged in, redirect to guard home
  if (user?.role === 'guard') {
    return <Navigate to="/guard" replace />
  }
  
  // If admin is logged in, redirect to dashboard
  if (user?.role === 'admin') {
    return <Navigate to="/dashboard" replace />
  }

  if (user?.role === 'supervisor') {
    return <Navigate to="/supervisor-dashboard" replace />
  }

  // Not logged in, show guard login
  return <GuardLogin />
}

export default function App() {
  const user = getUser()
  const defaultRoute = user?.role === 'supervisor' ? '/supervisor-dashboard' : '/dashboard'
  const [showSplash, setShowSplash] = useState(() => shouldShowSplash())
  useApplyUpdateOnNavigation()
  return (
    <>
      {showSplash && <AppSplash onDone={() => setShowSplash(false)} />}
      <DynamicManifest />
      <Routes>
      {/* Public */}
      <Route path="/" element={<Navigate to="/guard-login" replace />} />
      <Route path="/admin-login" element={<AdminLogin />} />
      <Route path="/forgot-password" element={<AdminForgotPassword />} />
      <Route path="/reset-password" element={<AdminResetPassword />} />
      <Route path="/accept-invite" element={<AdminAcceptInvite />} />
      <Route path="/guard-login" element={<GuardLoginPage />} />

      {/* Protected */}
      {/* Admin App */}
      <Route
        element={
          <RequireAuth role={["admin", "supervisor"]} loginPath="/admin-login">
            <Layout />
          </RequireAuth>
        }
      >
        <Route index element={<Navigate to={defaultRoute} replace />} />
        <Route path="dashboard" element={<Dashboard />} />
        <Route path="supervisor-dashboard" element={<SupervisorDashboard />} />
        <Route path="guards" element={<Guards />} />
        <Route path="checkpoints" element={<Checkpoints />} />
        <Route path="checkpoints/create" element={<CreateCheckpoint />} />
        <Route path="patrols" element={<Patrols />} />
        <Route path="upcoming-patrols" element={<Navigate to="/assignments" replace />} />
        <Route path="assignments" element={<UpcomingAssignments />} />
        <Route path="reports" element={<IncidentReports />} />
        <Route path="analytics" element={<Analytics />} />
        <Route path="incidents" element={<Incidents />} />
        <Route path="activity-log" element={<ActivityLog />} />
        {/* Settings: admin and super-admin only — supervisors redirected to supervisor-dashboard */}
        <Route
          path="settings"
          element={
            <RequireAuth role={['admin']}>
              <Settings />
            </RequireAuth>
          }
        />
      </Route>

      {/* Admins join by invite only; send old sign-up bookmarks to sign in */}
      <Route path="admin-register" element={<Navigate to="/admin-login" replace />} />

      {/* Guard App */}
      <Route
        path="guard"
        element={
          <RequireAuth role="guard" loginPath="/guard-login">
            <GuardHome />
          </RequireAuth>
        }
      />
      {/* Scan Result Page */}
      <Route
        path="scan-result"
        element={
          <RequireAuth role="guard" loginPath="/guard-login">
            <ScanResult />
          </RequireAuth>
        }
      />
      {/* Redirects for backward compatibility */}
      <Route
        path="guard-dashboard"
        element={
          <RequireAuth role="guard" loginPath="/guard-login">
            <Navigate to="/guard" replace />
          </RequireAuth>
        }
      />
      <Route
        path="scan"
        element={
          <RequireAuth role="guard" loginPath="/guard-login">
            <Navigate to="/guard" replace />
          </RequireAuth>
        }
      />
      </Routes>
      <PWAInstallPrompt />
    </>
  )
}
