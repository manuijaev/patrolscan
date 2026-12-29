import { useEffect, useRef, useState } from 'react'
import { toast } from 'react-hot-toast'
import { IconX } from '@tabler/icons-react'
import { useNavigate } from 'react-router-dom'
import api from '../../api/axios'
import { saveOfflineScan } from '../../offline/db'
import { getToken } from '../../auth/authStore'
import { useQRScanner } from '../../hooks/useQRScanner'
import QRScannerCanvas from '../qr/QRScannerCanvas'
import QRExtractCard from '../qr/QRExtractCard'
import LocationRadar from '../qr/LocationRadar'

export default function ScannerOverlay({ onClose, onScanComplete, userLocation: initialLocation, isOnline }) {
  const navigate = useNavigate()
  const detectionLockRef = useRef(false)
  const locationWatchRef = useRef(null)

  const [userLocation, setUserLocation] = useState(initialLocation)
  const [scanState, setScanState] = useState('scanning') // 'scanning', 'detected', 'extracting', 'checking', 'locating'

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

  function goToResult(status, checkpointName, message, details = '') {
    stopCamera()
    if (locationWatchRef.current != null) {
      navigator.geolocation.clearWatch(locationWatchRef.current)
      locationWatchRef.current = null
    }
    navigate('/scan-result', {
      replace: true,
      state: { status, checkpointName, message, details }
    })
  }

  async function handleScan(decodedText) {
    try {
      const qrData = JSON.parse(decodedText)

      if (qrData.type !== 'patrol-checkpoint' || !qrData.id) {
        goToResult('failed', '', 'Invalid QR Code', 'This is not a valid checkpoint QR code')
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
        goToResult('failed', checkpointName, 'Location Required', 'Please enable GPS and try again')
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

          const scanPassed = res.data.result === 'passed' || res.data.result !== 'failed'

          if (scanPassed) {
            goToResult('success', checkpointName, `Checked in at ${checkpointName}`, res.data.message || '')
          } else {
            const reason = res.data.failureReason || res.data.message || 'Scan did not meet requirements'
            goToResult('failed', checkpointName, reason, '')
          }
        } catch (err) {
          if (err.response?.status === 403) {
            const msg = err.response.data.message || 'You are not authorized to scan. Contact your supervisor.'
            goToResult('unauthorized', checkpointName, 'Not Authorized', msg)
          } else if (err.response?.data?.designated === false) {
            const msg = err.response.data.message || 'Not assigned to this checkpoint'
            goToResult('failed', checkpointName, msg, '')
          } else {
            await saveOfflineScan(scanPayload)
            goToResult('offline', checkpointName, `Saved offline: ${checkpointName}`, 'Scan will sync when connection is restored')
          }
        }
      } else {
        await saveOfflineScan(scanPayload)
        goToResult('offline', checkpointName, `Saved offline: ${checkpointName}`, 'Scan will sync when connection is restored')
      }
    } catch (error) {
      console.error('Scan error:', error)
      setIsCapturingLocation(false)
      setShowLocationRadar(false)
      goToResult('failed', '', 'Invalid QR Code', 'Please scan a valid checkpoint QR code')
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
    </div>
  )
}
