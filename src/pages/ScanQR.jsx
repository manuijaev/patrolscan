import { useEffect, useRef, useState, useCallback } from 'react'
import { toast } from 'react-hot-toast'
import { useNavigate, useSearchParams } from 'react-router-dom'
import {
  IconX,
  IconAlertTriangle,
  IconCamera,
  IconPhotoPlus,
  IconCheck
} from '@tabler/icons-react'
import api from '../api/axios'
import { saveOfflineScan } from '../offline/db'
import { getToken, getUser, logout } from '../auth/authStore'
import { useQRScanner } from '../hooks/useQRScanner'
import QRScannerCanvas from '../components/qr/QRScannerCanvas'
import QRExtractCard from '../components/qr/QRExtractCard'
import LocationRadar from '../components/qr/LocationRadar'

const CHECKPOINT_COOLDOWN_MS = 120000 // 2 minutes
const FAIL_COOLDOWN_MS = 10000 // 10 seconds
const SOS_HOLD_DURATION = 2000 // 2 seconds press and hold for SOS

export default function ScanQR() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const qrRef = useRef(null)
  const sosTimerRef = useRef(null)
  const cooldownTimerRef = useRef(null)
  const canvasRef = useRef(null)
  const detectionLockRef = useRef(false)
  const locationWatchRef = useRef(null)

  const [patrolData, setPatrolData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [isOnline, setIsOnline] = useState(navigator.onLine)
  const [userLocation, setUserLocation] = useState(null)
  
  // Scanner states
  const [isScannerOpen, setIsScannerOpen] = useState(false)
  const [cameraError, setCameraError] = useState(null)
  const [scanState, setScanState] = useState('idle') // 'idle', 'scanning', 'detected', 'extracting', 'checking', 'success', 'failed', 'cooldown'
  const [cooldownTime, setCooldownTime] = useState(0)
  
  // Animation states
  const [qrCorners, setQrCorners] = useState(null)
  const [qrImageData, setQrImageData] = useState(null)
  const [qrVideoSize, setQrVideoSize] = useState(null)
  const [extractResult, setExtractResult] = useState(null) // 'checking' | 'success' | 'failed' | 'offline'
  const [extractMessage, setExtractMessage] = useState('')
  const [showLocationRadar, setShowLocationRadar] = useState(false)
  const [isCapturingLocation, setIsCapturingLocation] = useState(false)
  const [lastResult, setLastResult] = useState(null)
  
  // SOS states
  const [sosPressed, setSosPressed] = useState(false)
  const [sosProgress, setSosProgress] = useState(0)
  const [alertTriggered, setAlertTriggered] = useState(false)
  
  // Incident states
  const [showIncidentSheet, setShowIncidentSheet] = useState(false)
  const [incidentCheckpointId, setIncidentCheckpointId] = useState('')
  const [incidentComment, setIncidentComment] = useState('')
  const [incidentImages, setIncidentImages] = useState([])
  const [incidentSubmitting, setIncidentSubmitting] = useState(false)
  const [availableCheckpoints, setAvailableCheckpoints] = useState([])
  
  // History states
  const [showHistorySheet, setShowHistorySheet] = useState(false)
  const [recentScans, setRecentScans] = useState([])

  const user = getUser()

  // QR Scanner hook
  const { videoRef, canvasRef: scannerCanvasRef, startCamera, stopCamera, reset: resetScanner } = useQRScanner({
    onDetected: handleQRDetected,
    isActive: scanState === 'scanning'
  })

  // Load patrol data
  useEffect(() => {
    loadPatrolData()
    getLocation()
    
    // Check URL params
    if (searchParams.get('incident') === 'true') {
      setShowIncidentSheet(true)
    }
    if (searchParams.get('history') === 'true') {
      setShowHistorySheet(true)
    }
  }, [searchParams])

  // Network status
  useEffect(() => {
    const handleOnline = () => setIsOnline(true)
    const handleOffline = () => {
      setIsOnline(false)
      toast.warning('Offline mode')
    }

    window.addEventListener('online', handleOnline)
    window.addEventListener('offline', handleOffline)

    return () => {
      window.removeEventListener('online', handleOnline)
      window.removeEventListener('offline', handleOffline)
      stopCamera()
      if (cooldownTimerRef.current) clearInterval(cooldownTimerRef.current)
      if (locationWatchRef.current != null) {
        navigator.geolocation.clearWatch(locationWatchRef.current)
        locationWatchRef.current = null
      }
    }
  }, [stopCamera])

  // QR Code detected - start animation sequence
  async function handleQRDetected({ text, corners, imageData, videoSize }) {
    if (detectionLockRef.current) return
    detectionLockRef.current = true

    setScanState('detected')
    setQrCorners(corners)
    setQrImageData(imageData)
    setQrVideoSize(videoSize)
    
    await new Promise(resolve => setTimeout(resolve, 100))
    
    setScanState('extracting')
    await new Promise(resolve => setTimeout(resolve, 800))
    
    setScanState('checking')
    setExtractResult('checking')
    
    await handleScan(text)
  }

  async function loadPatrolData() {
    try {
      setLoading(true)
      const token = getToken()
      const res = await api.get('/guards/me/patrol', {
        headers: { Authorization: `Bearer ${token}` }
      })
      setPatrolData(res.data)
      
      // Load checkpoints for incident reporting
      const checkpointsRes = await api.get('/checkpoints', {
        headers: { Authorization: `Bearer ${token}` }
      })
      setAvailableCheckpoints(checkpointsRes.data || [])
      
      // Load recent scans
      const scansRes = await api.get('/scans/my-scans', {
        headers: { Authorization: `Bearer ${token}` }
      })
      setRecentScans((scansRes.data || []).slice(0, 10))
    } catch (err) {
      console.error('Failed to load patrol data:', err)
      if (err?.response?.status === 401) {
        toast.error('Session expired')
        logout()
        navigate('/guard-login')
        return
      }
    } finally {
      setLoading(false)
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

  // Check if guard is authorized to scan
  async function checkScanAuthorization() {
    // Extract values at function call time
    const currentHasAssignment = patrolData?.hasAssignment
    
    try {
      const token = getToken()
      const res = await api.get('/guards/me/scan-authorization', {
        headers: { Authorization: `Bearer ${token}` }
      })
      
      return {
        authorized: res.data.authorized || false,
        reason: res.data.reason || 'Not authorized'
      }
    } catch (err) {
      // If endpoint doesn't exist, check locally
      // Guard is authorized if:
      // 1. They have an active assignment, OR
      // 2. Their branch is in SCHEDULED mode and there are open rounds
      
      if (currentHasAssignment) {
        return { authorized: true, reason: 'Active assignment' }
      }
      
      // Check if branch has SCHEDULED mode with open rounds
      try {
        const token = getToken()
        const modeRes = await api.get('/settings/patrol-mode', {
          headers: { Authorization: `Bearer ${token}` }
        }).catch(() => ({ data: { patrolMode: 'FREE' } }))
        
        if (modeRes.data.patrolMode === 'SCHEDULED') {
          // Check for open rounds
          const roundsRes = await api.get('/guards/me/open-rounds', {
            headers: { Authorization: `Bearer ${token}` }
          })
          
          if (roundsRes.data && roundsRes.data.length > 0) {
            return { authorized: true, reason: 'Open rounds available' }
          }
        }
      } catch (err) {
        console.error('Authorization check error:', err)
      }
      
      return { 
        authorized: false, 
        reason: 'You are not assigned to any patrol. Contact your supervisor for assignment.' 
      }
    }
  }

  // Scanner functions
  const startScanner = useCallback(async () => {
    if (scanState === 'checking' || scanState === 'cooldown' || scanState === 'extracting' || scanState === 'detected') return
    
    const authCheck = await checkScanAuthorization()
    
    if (!authCheck.authorized) {
      toast.error(authCheck.reason, { duration: 4000 })
      return
    }

    detectionLockRef.current = false
    setCameraError(null)
    setQrCorners(null)
    setQrImageData(null)
    setQrVideoSize(null)
    setExtractResult(null)
    setExtractMessage('')
    setShowLocationRadar(false)
    setIsCapturingLocation(false)
    setIsScannerOpen(true)
    setScanState('scanning')

    const waitStarted = Date.now()
    while (!videoRef.current && Date.now() - waitStarted < 1500) {
      await new Promise(resolve => requestAnimationFrame(resolve))
    }
    
    const result = await startCamera()
    
    if (!result.success) {
      setIsScannerOpen(false)
      setScanState('idle')
      if (result.error === 'permission-denied') {
        setCameraError('permission-denied')
        toast.error('Camera permission denied')
      } else {
        setCameraError('no-camera')
        toast.error('No camera found')
      }
    }
  }, [scanState, startCamera, patrolData, videoRef])

  const closeScanner = useCallback(async () => {
    await stopCamera()
    detectionLockRef.current = false
    if (locationWatchRef.current != null) {
      navigator.geolocation.clearWatch(locationWatchRef.current)
      locationWatchRef.current = null
    }
    setIsScannerOpen(false)
    setScanState('idle')
    setQrCorners(null)
    setQrImageData(null)
    setQrVideoSize(null)
    setExtractResult(null)
    setExtractMessage('')
    setShowLocationRadar(false)
    setIsCapturingLocation(false)
  }, [stopCamera])

  async function handleScan(decodedText) {
    try {
      const qrData = JSON.parse(decodedText)
      
      if (qrData.type !== 'patrol-checkpoint' || !qrData.id) {
        setExtractResult('failed')
        setExtractMessage('Invalid QR code')
        await new Promise(resolve => setTimeout(resolve, 3200))
        startCooldown(FAIL_COOLDOWN_MS, 'failed')
        return
      }

      const checkpointId = qrData.id
      const checkpointName = qrData.checkpointName || qrData.name || 'Unknown'

      setScanState('locating')
      setShowLocationRadar(true)
      setIsCapturingLocation(true)

      const radarStartedAt = Date.now()
      let currentLocation = null

      try {
        currentLocation = await captureFreshLocation()
        setUserLocation(currentLocation)
      } catch (err) {
        setIsCapturingLocation(false)
        setShowLocationRadar(false)
        setExtractResult('failed')
        setExtractMessage('Location required')
        toast.error('Location required. Enable GPS and try again.')
        await new Promise(resolve => setTimeout(resolve, 2000))
        startCooldown(FAIL_COOLDOWN_MS, 'failed')
        return
      }

      const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
      const minRadarMs = reducedMotion ? 800 : 3600
      const radarElapsed = Date.now() - radarStartedAt
      if (radarElapsed < minRadarMs) {
        await new Promise(resolve => setTimeout(resolve, minRadarMs - radarElapsed))
      }

      setIsCapturingLocation(false)
      await new Promise(resolve => setTimeout(resolve, reducedMotion ? 120 : 700))
      setShowLocationRadar(false)
      if (locationWatchRef.current != null) {
        navigator.geolocation.clearWatch(locationWatchRef.current)
        locationWatchRef.current = null
      }

      const scanPayload = {
        checkpointId,
        checkpointName,
        latitude: currentLocation.latitude,
        longitude: currentLocation.longitude,
        accuracy: currentLocation.accuracy,
        notes: '',
        timestamp: new Date().toISOString()
      }

      if (isOnline) {
        try {
          const token = getToken()
          const res = await api.post('/scans/record', scanPayload, {
            headers: { Authorization: `Bearer ${token}` }
          })

          // Check if scan was successful - either passed validation OR was designated
          const scanPassed = res.data.result === 'passed' || res.data.result !== 'failed'
          
          if (scanPassed) {
            setExtractResult('success')
            setExtractMessage(`Checked in at ${checkpointName}`)
            toast.success(`Checked in at ${checkpointName}`)
            if ('vibrate' in navigator) navigator.vibrate([100, 50, 100])
            
            await new Promise(resolve => setTimeout(resolve, 2000))
            
            // Auto-close scanner and return to dashboard
            await closeScanner()
            setTimeout(() => {
              // Force reload patrol data by passing state
              navigate('/guard-dashboard', { state: { refresh: true }, replace: true })
            }, 300)
          } else {
            const reason = res.data.failureReason || res.data.message || 'Scan did not meet requirements'
            setExtractResult('failed')
            setExtractMessage(reason)
            toast.error(reason, { duration: 5000 })
            await new Promise(resolve => setTimeout(resolve, 3200))
            startCooldown(FAIL_COOLDOWN_MS, 'failed')
          }
        } catch (err) {
          // Handle 403 Forbidden - guard not authorized to scan
          if (err.response?.status === 403) {
            const msg = err.response.data.message || 'You are not authorized to scan. Contact your supervisor.'
            setExtractResult('failed')
            setExtractMessage(msg)
            toast.error(msg, { duration: 6000 })
            
            // Don't start cooldown - guard needs to contact supervisor, not retry
            await new Promise(resolve => setTimeout(resolve, 4000))
            await closeScanner()
            setTimeout(() => {
              navigate('/guard-dashboard', { replace: true })
            }, 300)
            return
          }
          
          if (err.response?.data?.designated === false) {
            const msg = err.response.data.message || 'Not assigned to this checkpoint'
            setExtractResult('failed')
            setExtractMessage(msg)
            toast.error(msg, { duration: 5000 })
            await new Promise(resolve => setTimeout(resolve, 3200))
            startCooldown(FAIL_COOLDOWN_MS, 'failed')
          } else {
            await saveOfflineScan(scanPayload)
            setExtractResult('offline')
            setExtractMessage(`Saved offline: ${checkpointName}`)
            toast.success(`Saved offline: ${checkpointName}`)
            await new Promise(resolve => setTimeout(resolve, 2000))
            
            // Auto-close and return to dashboard for offline scans too
            await closeScanner()
            setTimeout(() => {
              navigate('/guard-dashboard', { state: { refresh: true }, replace: true })
            }, 300)
          }
        }
      } else {
        await saveOfflineScan(scanPayload)
        setExtractResult('offline')
        setExtractMessage(`Saved offline: ${checkpointName}`)
        toast.success(`Saved offline: ${checkpointName}`)
        await new Promise(resolve => setTimeout(resolve, 2000))
        
        // Auto-close and return to dashboard
        await closeScanner()
        setTimeout(() => {
          navigate('/guard-dashboard', { state: { refresh: true }, replace: true })
        }, 300)
      }
    } catch (error) {
      console.error('Scan error:', error)
      setIsCapturingLocation(false)
      setShowLocationRadar(false)
      setExtractResult('failed')
      setExtractMessage('Invalid QR code')
      toast.error('Invalid QR code')
      await new Promise(resolve => setTimeout(resolve, 3200))
      startCooldown(FAIL_COOLDOWN_MS, 'failed')
    }
  }

  function captureFreshLocation() {
    return new Promise((resolve, reject) => {
      if (!('geolocation' in navigator)) {
        reject(new Error('Geolocation unavailable'))
        return
      }

      let settled = false
      let bestLocation = null
      const startedAt = Date.now()

      const finish = (callback) => {
        if (settled) return
        settled = true
        callback()
      }

      const timeoutId = setTimeout(() => {
        if (bestLocation) {
          finish(() => resolve(bestLocation))
          return
        }
        if (locationWatchRef.current != null) {
          navigator.geolocation.clearWatch(locationWatchRef.current)
          locationWatchRef.current = null
        }
        finish(() => reject(new Error('Location timeout')))
      }, 10000)

      locationWatchRef.current = navigator.geolocation.watchPosition(
        (position) => {
          const nextLocation = {
            latitude: position.coords.latitude,
            longitude: position.coords.longitude,
            accuracy: position.coords.accuracy
          }
          if (!bestLocation || nextLocation.accuracy <= bestLocation.accuracy) {
            bestLocation = nextLocation
          }
          setUserLocation(nextLocation)

          const elapsed = Date.now() - startedAt
          if (bestLocation.accuracy <= 50 || elapsed >= 4000) {
            clearTimeout(timeoutId)
            finish(() => resolve(bestLocation))
          }
        },
        (error) => {
          if (bestLocation) {
            clearTimeout(timeoutId)
            finish(() => resolve(bestLocation))
            return
          }
          clearTimeout(timeoutId)
          if (locationWatchRef.current != null) {
            navigator.geolocation.clearWatch(locationWatchRef.current)
            locationWatchRef.current = null
          }
          finish(() => reject(error))
        },
        {
          enableHighAccuracy: true,
          timeout: 10000,
          maximumAge: 0
        }
      )
    })
  }

  function startCooldown(duration, result = 'failed') {
    if (cooldownTimerRef.current) clearInterval(cooldownTimerRef.current)
    const endTime = Date.now() + duration
    setLastResult(result)
    setCooldownTime(Math.ceil(duration / 1000))
    setScanState('cooldown')
    setIsScannerOpen(false)
    stopCamera()
    
    setQrCorners(null)
    setQrImageData(null)
    setQrVideoSize(null)
    setExtractResult(null)
    setExtractMessage('')
    setShowLocationRadar(false)
    setIsCapturingLocation(false)
    detectionLockRef.current = false

    cooldownTimerRef.current = setInterval(() => {
      const remaining = Math.ceil((endTime - Date.now()) / 1000)
      setCooldownTime(remaining)

      if (remaining <= 0) {
        clearInterval(cooldownTimerRef.current)
        setScanState('idle')
        setCooldownTime(0)
        setLastResult(null)
        resetScanner()
      }
    }, 1000)
  }

  // SOS functions
  function handleSosStart() {
    setSosPressed(true)
    setSosProgress(0)
    
    const startTime = Date.now()
    const interval = 50 // Update every 50ms
    
    const updateProgress = setInterval(() => {
      const elapsed = Date.now() - startTime
      const progress = Math.min((elapsed / SOS_HOLD_DURATION) * 100, 100)
      setSosProgress(progress)
      
      if (progress >= 100) {
        clearInterval(updateProgress)
        triggerSOS()
      }
    }, interval)
    
    sosTimerRef.current = updateProgress
  }

  function handleSosEnd() {
    setSosPressed(false)
    setSosProgress(0)
    if (sosTimerRef.current) {
      clearInterval(sosTimerRef.current)
      sosTimerRef.current = null
    }
  }

  async function triggerSOS() {
    try {
      setAlertTriggered(true)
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
    } catch (error) {
      console.error('SOS error:', error)
      toast.error('Failed to send SOS. Try again.')
    } finally {
      setSosPressed(false)
      setSosProgress(0)
    }
  }

  // Incident functions
  async function handleIncidentSubmit() {
    if (!incidentCheckpointId || !incidentComment.trim()) {
      toast.error('Select checkpoint and enter description')
      return
    }

    try {
      setIncidentSubmitting(true)
      const token = getToken()
      
      await api.post('/incidents', {
        checkpointId: incidentCheckpointId,
        comment: incidentComment.trim(),
        images: incidentImages
      }, {
        headers: { Authorization: `Bearer ${token}` }
      })

      toast.success('Incident reported')
      setShowIncidentSheet(false)
      setIncidentCheckpointId('')
      setIncidentComment('')
      setIncidentImages([])
    } catch (error) {
      console.error('Incident error:', error)
      toast.error('Failed to report incident')
    } finally {
      setIncidentSubmitting(false)
    }
  }

  function handleImageCapture(e) {
    const files = Array.from(e.target.files || [])
    
    files.forEach(file => {
      if (incidentImages.length >= 10) {
        toast.error('Maximum 10 images')
        return
      }
      
      const reader = new FileReader()
      reader.onload = (event) => {
        setIncidentImages(prev => [...prev, event.target.result])
      }
      reader.readAsDataURL(file)
    })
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

  // Extract patrol data values
  const hasAssignment = patrolData?.hasAssignment
  const assignment = patrolData?.assignment
  const currentRound = patrolData?.currentRound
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
                <div className={`w-2 h-2 rounded-full ${isOnline ? 'bg-green-500' : 'bg-orange-500'}`}></div>
                <span>{isOnline ? 'Online' : 'Offline'} · GPS {userLocation ? 'ready' : 'waiting'}</span>
              </div>
            </div>
          </div>

          <button
            onTouchStart={handleSosStart}
            onTouchEnd={handleSosEnd}
            onMouseDown={handleSosStart}
            onMouseUp={handleSosEnd}
            onMouseLeave={handleSosEnd}
            className={`relative px-6 py-3 rounded-xl font-bold text-white overflow-hidden ${
              alertTriggered ? 'bg-red-700' : 'bg-red-600'
            }`}
            disabled={alertTriggered}
          >
            {sosPressed && (
              <div
                className="absolute inset-0 bg-red-800 transition-all"
                style={{ width: `${sosProgress}%` }}
              ></div>
            )}
            <span className="relative z-10">SOS</span>
          </button>
        </div>
      </header>

      <div className="p-4 space-y-4">
        {/* Round Info */}
        {hasAssignment && currentRound && (
          <div className="mb-6">
            <p className="text-sm text-zinc-400 mb-2">
              {mode === 'SCHEDULED' 
                ? `Slot ${patrolData?.currentSlot?.slotNumber || currentRound.slotNumber || '?'} of ${assignment?.totalSlots || assignment?.totalRounds || '?'} · due ${formatTime(currentRound.dueAt)}`
                : `Shift ${formatTime(assignment?.startsAt)} – ${formatTime(assignment?.endsAt)}`
              }
            </p>
            
            {/* Timer - would calculate real-time */}
            <div className="text-6xl font-bold mb-4">
              {mode === 'FREE' ? `${assignment?.progress?.percentage || 0}%` : '18 min left'}
            </div>

            {/* Progress Bar */}
            <div className="flex gap-1 mb-4">
              {currentRound.checkpoints && currentRound.checkpoints.map((checkpoint) => (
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
        {hasAssignment && currentRound && currentRound.checkpoints && (
          <div className="space-y-3 mb-6">
            {currentRound.checkpoints.map((checkpoint) => {
              const isCompleted = checkpoint.completed || checkpoint.scanned || false
              
              return (
                <div
                  key={checkpoint.id}
                  className="flex items-center gap-4 p-4 rounded-xl transition-colors bg-zinc-900"
                >
                  <div
                    className={`flex-shrink-0 w-8 h-8 rounded-full flex items-center justify-center ${
                      isCompleted
                        ? 'bg-green-500 text-white'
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
                  
                  {checkpoint.scannedAt && (
                    <span className="text-sm text-zinc-400">{formatTime(checkpoint.scannedAt)}</span>
                  )}
                </div>
              )
            })}
          </div>
        )}

        {/* Scanner Section */}
        {!isScannerOpen && scanState !== 'cooldown' && (
          <div className="space-y-3">
            <button
              onClick={startScanner}
              disabled={scanState === 'processing'}
              className="w-full flex items-center justify-center gap-2 bg-red-600 text-white py-4 rounded-xl hover:bg-red-700 transition-colors font-semibold text-lg disabled:opacity-50"
            >
              Scan checkpoint
            </button>

            <div className="flex gap-3">
              <button
                onClick={() => setShowIncidentSheet(true)}
                className="flex-1 py-3 rounded-xl border border-zinc-700 hover:bg-zinc-900 transition-colors font-medium"
              >
                Report incident
              </button>
              <button
                onClick={() => setShowHistorySheet(true)}
                className="flex-1 py-3 rounded-xl border border-zinc-700 hover:bg-zinc-900 transition-colors font-medium"
              >
                History
              </button>
            </div>
          </div>
        )}

        {/* Scanner Active */}
        {isScannerOpen && (
          <div className="space-y-4">
            {/* Scanner canvas with animations */}
            <div className="relative aspect-square max-w-md mx-auto rounded-2xl overflow-hidden bg-black">
              {/* Hidden canvas for QR detection */}
              <canvas ref={scannerCanvasRef} className="hidden" />
              
              {/* Scanner overlay with brackets and sweep */}
              <QRScannerCanvas
                videoRef={videoRef}
                scannerSize={Math.min(250, window.innerWidth - 100)}
                isScanning={scanState === 'scanning'}
                lockedCorners={scanState !== 'scanning' ? qrCorners : null}
                videoSize={qrVideoSize}
              />

              {qrCorners && qrImageData && (
                <QRExtractCard
                  corners={qrCorners}
                  imageData={qrImageData}
                  videoSize={qrVideoSize}
                  result={extractResult}
                  resultMessage={extractMessage}
                />
              )}

              {showLocationRadar && (
                <div className="absolute inset-0 bg-black/90 flex items-center justify-center z-20">
                  <LocationRadar
                    accuracy={userLocation?.accuracy}
                    isCapturing={isCapturingLocation}
                  />
                </div>
              )}
            </div>

            <button
              onClick={closeScanner}
              className="w-full py-3 rounded-xl border border-zinc-700 hover:bg-zinc-900 transition-colors font-medium"
            >
              {scanState === 'checking' || scanState === 'locating' ? 'Processing...' : 'Close scanner'}
            </button>
          </div>
        )}

        {/* Camera Error */}
        {cameraError && !isScannerOpen && scanState !== 'cooldown' && (
          <div className="bg-amber-900/20 border border-amber-700 rounded-xl p-4">
            <div className="flex items-start gap-3">
              <IconAlertTriangle size={24} className="text-amber-500 flex-shrink-0 mt-0.5" />
              <div className="flex-1">
                <p className="font-medium text-amber-200 mb-1">
                  {cameraError === 'no-camera' 
                    ? 'No camera found on this device' 
                    : 'Camera permission denied'
                  }
                </p>
                <p className="text-sm text-amber-300">
                  {cameraError === 'no-camera' 
                    ? 'Scan with your phone or contact support.' 
                    : 'Enable camera access in settings and try again.'
                  }
                </p>
              </div>
            </div>
            
            <button
              onClick={() => {
                setCameraError(null)
                startScanner()
              }}
              className="w-full mt-3 py-2.5 rounded-lg bg-red-600 hover:bg-red-700 font-medium"
            >
              Try camera again
            </button>
          </div>
        )}

        {/* Cooldown */}
        {scanState === 'cooldown' && (
          <div className="text-center py-8">
            <div className={`w-20 h-20 mx-auto mb-4 rounded-full flex items-center justify-center ${
              lastResult === 'success' || lastResult === 'offline' ? 'bg-zinc-100 text-zinc-950' : 'bg-red-600'
            }`}>
              {lastResult === 'success' || lastResult === 'offline' ? <IconCheck size={40} /> : <IconX size={40} />}
            </div>
            <p className="text-lg font-medium mb-2">
              {lastResult === 'success' ? 'Scan recorded!' : lastResult === 'offline' ? 'Saved offline' : 'Scan failed'}
            </p>
            <p className="text-sm text-zinc-400">
              Wait {cooldownTime}s before next scan
            </p>
          </div>
        )}
      </div>

      {/* Incident Bottom Sheet */}
      {showIncidentSheet && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-end" onClick={() => setShowIncidentSheet(false)}>
          <div className="bg-zinc-900 w-full rounded-t-3xl p-6 max-h-[80vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-xl font-bold">Report incident</h2>
              <button
                onClick={() => setShowIncidentSheet(false)}
                className="p-2 hover:bg-zinc-800 rounded-lg"
              >
                <IconX size={24} />
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium mb-2">Checkpoint</label>
                <select
                  value={incidentCheckpointId}
                  onChange={(e) => setIncidentCheckpointId(e.target.value)}
                  className="w-full px-4 py-3 bg-zinc-800 border border-zinc-700 rounded-lg"
                >
                  <option value="">Select checkpoint</option>
                  {availableCheckpoints.map(cp => (
                    <option key={cp.id} value={cp.id}>{cp.name}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium mb-2">Description</label>
                <textarea
                  value={incidentComment}
                  onChange={(e) => setIncidentComment(e.target.value)}
                  placeholder="Describe what happened..."
                  rows={4}
                  className="w-full px-4 py-3 bg-zinc-800 border border-zinc-700 rounded-lg resize-none"
                ></textarea>
              </div>

              <div>
                <label className="block text-sm font-medium mb-2">Photos ({incidentImages.length}/10)</label>
                <div className="flex gap-2">
                  <label className="flex-1 flex flex-col items-center justify-center gap-2 py-4 border-2 border-dashed border-zinc-700 rounded-lg cursor-pointer hover:border-zinc-600">
                    <IconCamera size={24} />
                    <span className="text-sm">Camera</span>
                    <input
                      type="file"
                      accept="image/*"
                      capture="environment"
                      onChange={handleImageCapture}
                      className="hidden"
                    />
                  </label>
                  <label className="flex-1 flex flex-col items-center justify-center gap-2 py-4 border-2 border-dashed border-zinc-700 rounded-lg cursor-pointer hover:border-zinc-600">
                    <IconPhotoPlus size={24} />
                    <span className="text-sm">Gallery</span>
                    <input
                      type="file"
                      accept="image/*"
                      multiple
                      onChange={handleImageCapture}
                      className="hidden"
                    />
                  </label>
                </div>
                {incidentImages.length > 0 && (
                  <div className="grid grid-cols-5 gap-2 mt-2">
                    {incidentImages.map((img, idx) => (
                      <div key={idx} className="relative aspect-square">
                        <img src={img} alt="" className="w-full h-full object-cover rounded" />
                        <button
                          onClick={() => setIncidentImages(prev => prev.filter((_, i) => i !== idx))}
                          className="absolute -top-1 -right-1 bg-red-600 rounded-full p-1"
                        >
                          <IconX size={12} />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <button
                onClick={handleIncidentSubmit}
                disabled={incidentSubmitting || !incidentCheckpointId || !incidentComment.trim()}
                className="w-full py-3 bg-red-600 hover:bg-red-700 rounded-lg font-medium disabled:opacity-50"
              >
                {incidentSubmitting ? 'Submitting...' : 'Submit report'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* History Bottom Sheet */}
      {showHistorySheet && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-end" onClick={() => setShowHistorySheet(false)}>
          <div className="bg-zinc-900 w-full rounded-t-3xl p-6 max-h-[80vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-xl font-bold">Recent Scans</h2>
              <button
                onClick={() => setShowHistorySheet(false)}
                className="p-2 hover:bg-zinc-800 rounded-lg transition"
              >
                <IconX size={24} />
              </button>
            </div>

            {recentScans.length === 0 ? (
              <div className="text-center py-12">
                <IconHistory size={48} className="mx-auto mb-3 text-zinc-600" />
                <p className="text-zinc-400">No scans yet</p>
                <p className="text-sm text-zinc-500 mt-1">Your scan history will appear here</p>
              </div>
            ) : (
              <div className="space-y-2">
                {recentScans.map((scan, idx) => {
                  const isPassed = scan.result === 'passed'
                  const checkpointName = scan.checkpointName || 'Unknown Checkpoint'
                  const scanTime = scan.scannedAt || scan.timestamp
                  
                  return (
                    <div key={scan.id || idx} className="flex items-center justify-between p-4 bg-zinc-800 rounded-xl hover:bg-zinc-750 transition">
                      <div className="flex items-center gap-3 flex-1 min-w-0">
                        <div className={`flex-shrink-0 w-10 h-10 rounded-full flex items-center justify-center ${
                          isPassed ? 'bg-green-500/20 text-green-400' : 'bg-red-500/20 text-red-400'
                        }`}>
                          {isPassed ? (
                            <IconCheck size={20} />
                          ) : (
                            <IconAlertCircle size={20} />
                          )}
                        </div>
                        
                        <div className="flex-1 min-w-0">
                          <p className="font-medium text-white truncate">{checkpointName}</p>
                          <p className="text-sm text-zinc-400">{formatTime(scanTime)}</p>
                          {!isPassed && scan.failureReason && (
                            <p className="text-xs text-red-400 mt-1 line-clamp-1">{scan.failureReason}</p>
                          )}
                        </div>
                      </div>
                      
                      <div className="flex-shrink-0 ml-3">
                        <span className={`px-3 py-1 rounded-full text-xs font-medium ${
                          isPassed 
                            ? 'bg-green-500/20 text-green-400 border border-green-500/30' 
                            : 'bg-red-500/20 text-red-400 border border-red-500/30'
                        }`}>
                          {isPassed ? 'Success' : 'Failed'}
                        </span>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
            
            {recentScans.length > 0 && (
              <div className="mt-6 text-center">
                <p className="text-sm text-zinc-500">
                  Showing last {recentScans.length} scans
                </p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
