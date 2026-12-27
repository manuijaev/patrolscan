import { useEffect, useState } from 'react'
import { useNavigate, useLocation } from 'react-router-dom'
import { toast } from 'react-hot-toast'
import {
  IconScan,
  IconClipboardList,
  IconClock,
  IconCheck,
  IconAlertCircle,
  IconLogout,
  IconRefresh,
  IconHistory
} from '@tabler/icons-react'
import api from '../api/axios'
import { getToken, getUser, logout } from '../auth/authStore'

export default function GuardDashboard() {
  const navigate = useNavigate()
  const location = useLocation()
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [patrolData, setPatrolData] = useState(null)
  const user = getUser()

  useEffect(() => {
    loadPatrolData()
    
    // Auto-refresh every 30 seconds to keep data fresh
    const refreshInterval = setInterval(() => {
      loadPatrolData(true) // Silent refresh
    }, 30000)
    
    return () => clearInterval(refreshInterval)
  }, [])
  
  // Refresh when navigating back from scan or when page becomes visible
  useEffect(() => {
    // Check if navigated from scan with refresh flag
    if (location.state?.refresh) {
      loadPatrolData(true)
      // Clear the state to prevent re-refresh on future navigations
      window.history.replaceState({}, document.title)
    }
    
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        loadPatrolData(true)
      }
    }
    
    document.addEventListener('visibilitychange', handleVisibilityChange)
    return () => document.removeEventListener('visibilitychange', handleVisibilityChange)
  }, [location])

  async function loadPatrolData(isRefresh = false) {
    try {
      if (isRefresh) setRefreshing(true)
      else setLoading(true)

      const token = getToken()
      const res = await api.get('/guards/me/patrol', {
        headers: { Authorization: `Bearer ${token}` }
      })

      setPatrolData(res.data)
    } catch (err) {
      console.error('Failed to load patrol data:', err)
      if (err?.response?.status === 401) {
        toast.error('Session expired. Please sign in again.')
        logout()
        navigate('/guard-login', { replace: true })
        return
      }
      toast.error('Failed to load patrol information')
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }

  async function handleLogout() {
    logout()
    navigate('/guard-login', { replace: true })
  }

  function handleRefresh() {
    loadPatrolData(true)
  }

  function handleOpenScanner() {
    navigate('/scan')
  }

  function formatTime(isoString) {
    if (!isoString) return '--:--'
    try {
      const date = new Date(isoString)
      return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    } catch {
      return '--:--'
    }
  }

  function formatDate(isoString) {
    if (!isoString) return ''
    try {
      const date = new Date(isoString)
      return date.toLocaleDateString([], { month: 'short', day: 'numeric' })
    } catch {
      return ''
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-zinc-950 flex items-center justify-center">
        <div className="text-center">
          <div className="inline-block animate-spin rounded-full h-12 w-12 border-4 border-red-600 border-t-transparent mb-4"></div>
          <p className="text-zinc-400">Loading patrol info...</p>
        </div>
      </div>
    )
  }

  const hasAssignment = patrolData?.hasAssignment
  const assignment = patrolData?.assignment
  const currentRound = patrolData?.currentRound
  const nextRound = patrolData?.nextRound
  const mode = assignment?.mode || 'FREE'

  return (
    <div className="min-h-screen bg-zinc-950 text-white">
      {/* Header */}
      <header className="bg-zinc-900 border-b border-zinc-800 p-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-full bg-zinc-800 flex items-center justify-center text-lg font-bold">
              {(user?.name || 'G').substring(0, 2).toUpperCase()}
            </div>
            <div>
              <h1 className="text-base font-semibold">{user?.name || 'Guard'}</h1>
              <div className="flex items-center gap-2 text-sm text-zinc-400">
                <div className="w-2 h-2 rounded-full bg-green-500"></div>
                <span>Online · GPS ready</span>
              </div>
            </div>
          </div>

          <button
            onClick={handleLogout}
            className="p-2 rounded-lg hover:bg-zinc-800 transition-colors"
            title="Logout"
          >
            <IconLogout size={20} />
          </button>
        </div>
      </header>

      <div className="p-4 space-y-4">
        {/* No Assignment State */}
        {!hasAssignment && (
          <div className="bg-zinc-900 rounded-xl p-6 text-center border border-zinc-800">
            <IconClipboardList size={48} className="mx-auto mb-3 text-zinc-600" />
            <h2 className="text-lg font-semibold mb-2">No Active Assignment</h2>
            <p className="text-sm text-zinc-400 mb-4">
              You don't have any active patrol assignments right now.
            </p>
            <button
              onClick={handleOpenScanner}
              className="inline-flex items-center gap-2 bg-red-600 text-white px-6 py-3 rounded-xl hover:bg-red-700 transition-colors font-medium"
            >
              <IconScan size={20} />
              Open Scanner
            </button>
          </div>
        )}

        {/* Has Assignment */}
        {hasAssignment && (
          <>
            {/* Round Info */}
            {currentRound && (
              <div className="mb-6">
                <p className="text-sm text-zinc-400 mb-2">
                  {mode === 'SCHEDULED' 
                    ? `Round ${currentRound.slotNumber || '?'} of ${assignment?.totalRounds || '?'} · due ${formatTime(currentRound.dueAt)}`
                    : `Shift ${formatTime(assignment?.startsAt)} – ${formatTime(assignment?.endsAt)}`
                  }
                </p>
                
                {/* Timer */}
                <div className="text-6xl font-bold mb-4">
                  {/* This would be calculated in real-time */}
                  18 min left
                </div>

                {/* Progress Bar */}
                <div className="flex gap-1 mb-4">
                  {currentRound.checkpoints && currentRound.checkpoints.map((checkpoint, idx) => (
                    <div
                      key={checkpoint.id}
                      className={`h-2 flex-1 rounded-full ${
                        checkpoint.completed ? 'bg-green-500' : 'bg-zinc-700'
                      }`}
                    ></div>
                  ))}
                </div>
              </div>
            )}

            {/* Checkpoint Checklist */}
            {currentRound && currentRound.checkpoints && (
              <div className="space-y-3 mb-6">
                {currentRound.checkpoints.map((checkpoint) => {
                  const isCompleted = checkpoint.completed || false
                  const isNext = !isCompleted && currentRound.checkpoints.filter(c => c.completed).length === currentRound.checkpoints.indexOf(checkpoint)
                  
                  return (
                    <div
                      key={checkpoint.id}
                      className={`flex items-center gap-4 p-4 rounded-xl transition-colors ${
                        isCompleted
                          ? 'bg-zinc-900'
                          : isNext
                          ? 'bg-zinc-900 border-2 border-red-600'
                          : 'bg-zinc-900'
                      }`}
                    >
                      <div
                        className={`flex-shrink-0 w-8 h-8 rounded-full flex items-center justify-center ${
                          isCompleted
                            ? 'bg-green-500 text-white'
                            : isNext
                            ? 'border-2 border-red-600'
                            : 'border-2 border-zinc-700'
                        }`}
                      >
                        {isCompleted && <IconCheck size={18} />}
                      </div>
                      
                      <div className="flex-1 min-w-0">
                        <p className={`font-medium ${isCompleted ? 'text-zinc-500' : 'text-white'}`}>
                          {checkpoint.name}
                        </p>
                      </div>
                      
                      {isNext && (
                        <span className="text-sm text-zinc-400">Next</span>
                      )}
                      
                      {checkpoint.scannedAt && (
                        <span className="text-sm text-zinc-400">
                          {formatTime(checkpoint.scannedAt)}
                        </span>
                      )}
                    </div>
                  )
                })}
              </div>
            )}

            {/* Action Buttons */}
            <div className="space-y-3">
              <button
                onClick={handleOpenScanner}
                className="w-full flex items-center justify-center gap-2 bg-red-600 text-white py-4 rounded-xl hover:bg-red-700 transition-colors font-semibold text-lg"
              >
                Scan checkpoint
              </button>

              <div className="flex gap-3">
                <button
                  onClick={() => navigate('/scan?incident=true')}
                  className="flex-1 py-3 rounded-xl border border-zinc-700 hover:bg-zinc-900 transition-colors font-medium"
                >
                  Report incident
                </button>
                <button
                  onClick={() => navigate('/scan?history=true')}
                  className="flex-1 py-3 rounded-xl border border-zinc-700 hover:bg-zinc-900 transition-colors font-medium flex items-center justify-center gap-2"
                >
                  <IconHistory size={20} />
                  History
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
