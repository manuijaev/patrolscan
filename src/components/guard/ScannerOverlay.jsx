import { useEffect, useRef, useState } from 'react'
import { toast } from 'react-hot-toast'
import { IconX } from '@tabler/icons-react'
import api from '../../api/axios'
import { saveOfflineScan } from '../../offline/db'
import { getToken } from '../../auth/authStore'
import { useQRScanner } from '../../hooks/useQRScanner'
import QRScannerCanvas from '../qr/QRScannerCanvas'
import QRExtractCard from '../qr/QRExtractCard'
import LocationRadar from '../qr/LocationRadar'

const CHECKPOINT_COOLDOWN_MS = 120000 // 2 minutes
const FAIL_COOLDOWN_MS = 10000 // 10 seconds

export default function ScannerOverlay({ onClose, onScanComplete, userLocation: initialLocation, isOnline }) {
  const detectionLockRef = useRef(false)
  const locationWatchRef = useRef(null)
  const cooldownTimerRef = useRef(null)

  const [userLocation, setUserLocation] = useState(initialLocation)
  const [scanState, setScanState] = useState('scanning') // 'scanning', 'detected', 'extracting', 'checking', 'locating'
  const [cooldownTime, setCooldownTime] = useState(0)
  
  // Animation states
  const [qrCorners, setQrCorners] = useState(null)
  const [qrImageData, setQrImageData] = useState(null)
  const [qrVideoSize, setQrVideoSize] = useState(null)
  const [extractResult, setExtractResult] = useState(null)
  const [extractMessage, setExtractMessage] = useState('')
  const [showLocationRadar, setShowLocationRadar] = useState(false)
  const [isCapturingLocation, setIsCapturingLocation] = useState(false)

  // QR Scanner hook
  const { videoRef, canvasRef: scannerCanvasRef, startCamera, stopCamera } = useQRScanner({
    onDetected: handleQRDetected,
    isActive: scanState === 'scanning'
  })

  // Auto-start camera on mount
  useEffect(() => {
    const initCamera = async () => {
      const result = await startCamera()
      
      if (!result.success) {
        if (result.error === 'permission-denied') {
          toast.error('Camera permission denied')
        } else {
          toast.error('No camera found')
        }
        onClose()
      }
    }
    
    initCamera()

    return () => {
      stopCamera()
      if (locationWatchRef.current != null) {
        navigator.geolocation.clearWatch(locationWatchRef.current)
        locationWatchRef.current = null
      }
      if (cooldownTimerRef.current) {
        clearInterval(cooldownTimerRef.current)
      }
    }
  }, [])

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

          if (res.data.result === 'passed' && res.data.designated === true) {
            setExtractResult('success')
            setExtractMessage(`Checked in at ${checkpointName}`)
            toast.success(`Checked in at ${checkpointName}`)
            if ('vibrate' in navigator) navigator.vibrate([100, 50, 100])
            
            await new Promise(resolve => setTimeout(resolve, 3200))
            startCooldown(CHECKPOINT_COOLDOWN_MS, 'success')
          } else {
            const reason = res.data.failureReason || 'Scan did not meet requirements'
            setExtractResult('failed')
            setExtractMessage(reason)
            toast.error(reason)
            await new Promise(resolve => setTimeout(resolve, 3200))
            startCooldown(FAIL_COOLDOWN_MS, 'failed')
          }
        } catch (err) {
          if (err.response?.data?.designated === false) {
            const msg = err.response.data.message || 'Not assigned to this checkpoint'
            setExtractResult('failed')
            setExtractMessage(msg)
            toast.error(msg)
            await new Promise(resolve => setTimeout(resolve, 3200))
            startCooldown(FAIL_COOLDOWN_MS, 'failed')
          } else {
            await saveOfflineScan(scanPayload)
            setExtractResult('offline')
            setExtractMessage(`Saved offline: ${checkpointName}`)
            toast.success(`Saved offline: ${checkpointName}`)
            await new Promise(resolve => setTimeout(resolve, 3200))
            startCooldown(CHECKPOINT_COOLDOWN_MS, 'offline')
          }
        }
      } else {
        await saveOfflineScan(scanPayload)
        setExtractResult('offline')
        setExtractMessage(`Saved offline: ${checkpointName}`)
        toast.success(`Saved offline: ${checkpointName}`)
        await new Promise(resolve => setTimeout(resolve, 3200))
        startCooldown(CHECKPOINT_COOLDOWN_MS, 'offline')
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
    setCooldownTime(Math.ceil(duration / 1000))

    cooldownTimerRef.current = setInterval(() => {
      const remaining = Math.ceil((endTime - Date.now()) / 1000)
      setCooldownTime(remaining)

      if (remaining <= 0) {
        clearInterval(cooldownTimerRef.current)
        // Close overlay and notify parent
        if (result === 'success' || result === 'offline') {
          onScanComplete()
        } else {
          onClose()
        }
      }
    }, 1000)
  }

  const isProcessing = ['checking', 'locating', 'extracting', 'detected'].includes(scanState)

  return (
    <div className="fixed inset-0 z-50 bg-black">
      {/* Scanner Canvas */}
      <div className="relative w-full h-full flex items-center justify-center">
        {/* Hidden canvas for QR detection */}
        <canvas ref={scannerCanvasRef} className="hidden" />
        
        {/* Scanner overlay with brackets and sweep */}
        <QRScannerCanvas
          videoRef={videoRef}
          scannerSize={Math.min(300, Math.min(window.innerWidth, window.innerHeight) - 100)}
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

      {/* Close Button */}
      <button
        onClick={onClose}
        disabled={isProcessing}
        className="absolute top-4 right-4 p-3 rounded-full bg-zinc-900/80 hover:bg-zinc-800 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
      >
        <IconX size={24} className="text-white" />
      </button>

      {/* Cooldown Timer */}
      {cooldownTime > 0 && (
        <div className="absolute bottom-8 left-0 right-0 text-center">
          <div className="inline-block bg-zinc-900/90 px-6 py-3 rounded-full">
            <p className="text-sm text-zinc-400">Wait {cooldownTime}s before next scan</p>
          </div>
        </div>
      )}
    </div>
  )
}
