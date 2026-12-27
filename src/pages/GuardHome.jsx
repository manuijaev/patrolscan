import { useEffect, useState, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import { toast } from 'react-hot-toast'
import {
  IconScan,
  IconClipboardList,
  IconHistory,
  IconMenu2,
  IconLogout,
  IconAlertCircle
} from '@tabler/icons-react'
import api from '../api/axios'
import { getToken, getUser, logout } from '../auth/authStore'
import GuardHeader from '../components/guard/GuardHeader'
import FreeAssignmentCard from '../components/guard/FreeAssignmentCard'
import ScheduledAssignmentCard from '../components/guard/ScheduledAssignmentCard'
import NoAssignmentCard from '../components/guard/NoAssignmentCard'
import ScannerOverlay from '../components/guard/ScannerOverlay'
import IncidentSheet from '../components/guard/IncidentSheet'
import HistorySheet from '../components/guard/HistorySheet'

export default function GuardHome() {
  const navigate = useNavigate()
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [patrolData, setPatrolData] = useState(null)
  const [isOnline, setIsOnline] = useState(navigator.onLine)
  const [userLocation, setUserLocation] = useState(null)
  
  // Modal states
  const [scannerOpen, setScannerOpen] = useState(false)
  const [incidentSheetOpen, setIncidentSheetOpen] = useState(false)
  const [historySheetOpen, setHistorySheetOpen] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const [sosPressed, setSosPressed] = useState(false)
  const [sosProgress, setSosProgress] = useState(0)
  
  const user = getUser()

  useEffect(() => {
    loadPatrolData()
    getLocation()
    
    // Set up refresh interval
    const interval = setInterval(() => {
      loadPatrolData(true)
    }, 30000) // Refresh every 30 seconds
    
    return () => clearInterval(interval)
  }, [])

  // Network status
  useEffect(() => {
    const handleOnline = () => setIsOnline(true)
    const handleOffline = () => {
      setIsOnline(false)
      toast.warning('You are offline')
    }

    window.addEventListener('online', handleOnline)
    window.addEventListener('offline', handleOffline)

    return () => {
      window.removeEventListener('online', handleOnline)
      window.removeEventListener('offline', handleOffline)
    }
  }, [])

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
      if (!isRefresh) {
        toast.error('Failed to load patrol information')
      }
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }

  async function getLocation() {
    if ('geolocation' in navigator) {
      try {
        const position = await new Promise((resolve, reject) => {
          navigator.geolocation.getCurrentPosition(resolve, reject, {
            enableHighAccuracy: true,
            timeout: 5000,
            maximumAge: 0
          })
        })
        setUserLocation({
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
          accuracy: position.coords.accuracy
        })
      } catch (err) {
        console.log('Location not available:', err)
      }
    }
  }

  async function handleScanClick() {
    // Check authorization first
    try {
      const token = getToken()
      const res = await api.get('/guards/me/scan-authorization', {
        headers: { Authorization: `Bearer ${token}` }
      })
      
      if (!res.data.authorized) {
        toast.error(res.data.reason || 'Not authorized to scan', { duration: 4000 })
        return
      }
    } catch (err) {
      // If endpoint doesn't exist, check locally
      if (!patrolData?.hasAssignment) {
        // Check if SCHEDULED mode has open rounds
        try {
          const token = getToken()
          const modeRes = await api.get('/settings/patrol-mode', {
            headers: { Authorization: `Bearer ${token}` }
          }).catch(() => ({ data: { patrolMode: 'FREE' } }))
          
          if (modeRes.data.patrolMode === 'FREE') {
            // Allow scanning in FREE mode even without assignment
          } else {
            toast.error('You are not assigned to any patrol. Contact your supervisor.', { duration: 4000 })
            return
          }
        } catch (err) {
          console.error('Authorization check error:', err)
        }
      }
    }
    
    // Open scanner
    setScannerOpen(true)
  }

  function handleScanComplete() {
    setScannerOpen(false)
    // Reload patrol data after successful scan
    loadPatrolData(true)
  }

  function handleLogout() {
    logout()
    navigate('/guard-login', { replace: true })
  }

  const SOS_HOLD_DURATION = 2000 // 2 seconds
  let sosTimerRef = null

  function handleSosStart() {
    setSosPressed(true)
    setSosProgress(0)
    
    const startTime = Date.now()
    const interval = 50
    
    const updateProgress = setInterval(() => {
      const elapsed = Date.now() - startTime
      const progress = Math.min((elapsed / SOS_HOLD_DURATION) * 100, 100)
      setSosProgress(progress)
      
      if (progress >= 100) {
        clearInterval(updateProgress)
        triggerSOS()
      }
    }, interval)
    
    sosTimerRef = updateProgress
  }

  function handleSosEnd() {
    setSosPressed(false)
    setSosProgress(0)
    if (sosTimerRef) {
      clearInterval(sosTimerRef)
      sosTimerRef = null
    }
  }

  async function triggerSOS() {
    try {
      const token = getToken()
      await api.post('/scans/alert', {
        guardId: user?.id,
        guardName: user?.name,
        type: 'emergency_alert',
        severity: 'critical',
        message: 'EMERGENCY: Guard under attack! Immediate assistance required.',
        timestamp: new Date().toISOString()
      }, {
        headers: { Authorization: `Bearer ${token}` }
      })
      
      toast.error('🚨 SOS ALERT SENT! Supervisors notified.')
      if ('vibrate' in navigator) {
        navigator.vibrate([200, 100, 200, 100, 200])
      }
      setMenuOpen(false)
    } catch (error) {
      console.error('SOS error:', error)
      toast.error('Failed to send SOS. Try again.')
    } finally {
      setSosPressed(false)
      setSosProgress(0)
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-zinc-950 flex items-center justify-center">
        <div className="text-center">
          <div className="inline-block animate-spin rounded-full h-12 w-12 border-4 border-red-600 border-t-transparent mb-4"></div>
          <p className="text-zinc-400">Loading...</p>
        </div>
      </div>
    )
  }

  const hasAssignment = patrolData?.hasAssignment
  const assignment = patrolData?.assignment
  const mode = assignment?.mode || 'FREE'

  return (
    <div className="min-h-screen bg-zinc-950 text-white">
      {/* Header */}
      <GuardHeader
        user={user}
        isOnline={isOnline}
        hasGPS={!!userLocation}
        onMenuClick={() => setMenuOpen(!menuOpen)}
        refreshing={refreshing}
      />

      {/* Menu Dropdown */}
      {menuOpen && (
        <>
          <div 
            className="fixed inset-0 z-40" 
            onClick={() => setMenuOpen(false)}
          />
          <div className="fixed top-16 right-4 z-50 bg-zinc-900 border border-zinc-800 rounded-xl shadow-xl overflow-hidden min-w-[200px]">
            <button
              onTouchStart={handleSosStart}
              onTouchEnd={handleSosEnd}
              onMouseDown={handleSosStart}
              onMouseUp={handleSosEnd}
              onMouseLeave={handleSosEnd}
              className="relative w-full text-left px-4 py-3 hover:bg-zinc-800 transition-colors flex items-center gap-3 overflow-hidden"
            >
              {sosPressed && (
                <div
                  className="absolute inset-0 bg-red-600 transition-all"
                  style={{ width: `${sosProgress}%` }}
                ></div>
              )}
              <IconAlertCircle size={20} className="relative z-10 text-red-500" />
              <span className="relative z-10 font-medium text-red-500">SOS (Hold)</span>
            </button>
            <button
              onClick={handleLogout}
              className="w-full text-left px-4 py-3 hover:bg-zinc-800 transition-colors flex items-center gap-3"
            >
              <IconLogout size={20} />
              <span>Logout</span>
            </button>
          </div>
        </>
      )}

      {/* Main Content */}
      <div className="p-4 space-y-4 max-w-md mx-auto pb-24">
        {/* Assignment Card */}
        {!hasAssignment && <NoAssignmentCard />}
        
        {hasAssignment && mode === 'FREE' && (
          <FreeAssignmentCard 
            assignment={assignment}
            patrolData={patrolData}
          />
        )}
        
        {hasAssignment && mode === 'SCHEDULED' && (
          <ScheduledAssignmentCard 
            assignment={assignment}
            patrolData={patrolData}
          />
        )}

        {/* Large Scan Button - Sticky at bottom on mobile */}
        <div className="fixed bottom-0 left-0 right-0 p-4 bg-gradient-to-t from-zinc-950 via-zinc-950 to-transparent md:relative md:bg-none md:p-0">
          <button
            onClick={handleScanClick}
            disabled={scannerOpen}
            className="w-full max-w-md mx-auto flex items-center justify-center gap-3 bg-red-600 text-white py-4 rounded-xl hover:bg-red-700 transition-colors font-semibold text-lg shadow-lg disabled:opacity-50"
          >
            <IconScan size={24} />
            Scan checkpoint
          </button>
        </div>

        {/* Action Buttons */}
        <div className="flex gap-3 mt-4">
          <button
            onClick={() => setIncidentSheetOpen(true)}
            className="flex-1 py-3 rounded-xl border border-zinc-700 hover:bg-zinc-900 transition-colors font-medium flex items-center justify-center gap-2"
          >
            <IconClipboardList size={20} />
            Report incident
          </button>
          <button
            onClick={() => setHistorySheetOpen(true)}
            className="flex-1 py-3 rounded-xl border border-zinc-700 hover:bg-zinc-900 transition-colors font-medium flex items-center justify-center gap-2"
          >
            <IconHistory size={20} />
            History
          </button>
        </div>
      </div>

      {/* Scanner Overlay */}
      {scannerOpen && (
        <ScannerOverlay
          onClose={() => setScannerOpen(false)}
          onScanComplete={handleScanComplete}
          userLocation={userLocation}
          isOnline={isOnline}
        />
      )}

      {/* Incident Sheet */}
      {incidentSheetOpen && (
        <IncidentSheet
          onClose={() => setIncidentSheetOpen(false)}
          patrolData={patrolData}
        />
      )}

      {/* History Sheet */}
      {historySheetOpen && (
        <HistorySheet
          onClose={() => setHistorySheetOpen(false)}
        />
      )}
    </div>
  )
}
