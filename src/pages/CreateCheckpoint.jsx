import { useState, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { toast } from 'react-hot-toast'
import { 
  IconMapPin, 
  IconAlertTriangle,
  IconArrowLeft
} from '@tabler/icons-react'
import api from '../api/axios'
import { getToken } from '../auth/authStore'
import PageHeader from '../components/ui/PageHeader'
import LocationRadar from '../components/qr/LocationRadar'

export default function CreateCheckpoint() {
  const navigate = useNavigate()

  // Form state
  const [name, setName] = useState('')
  const [location, setLocation] = useState('')
  const [description, setDescription] = useState('')

  // Geolocation state
  const [latitude, setLatitude] = useState(null)
  const [longitude, setLongitude] = useState(null)
  const [gpsAccuracy, setGpsAccuracy] = useState(null)
  const [allowedRadius, setAllowedRadius] = useState(25)
  const [capturingLocation, setCapturingLocation] = useState(false)
  const [showLocationRadar, setShowLocationRadar] = useState(false)
  const [locationCaptureState, setLocationCaptureState] = useState('idle')
  const [locationError, setLocationError] = useState(null)
  
  const [saving, setSaving] = useState(false)

  const watchIdRef = useRef(null)
  const timerRef = useRef(null)
  const revealTimersRef = useRef([])

  function cleanupLocationCapture() {
    if (watchIdRef.current != null) {
      navigator.geolocation.clearWatch(watchIdRef.current)
      watchIdRef.current = null
    }
    if (timerRef.current != null) {
      clearTimeout(timerRef.current)
      timerRef.current = null
    }
    revealTimersRef.current.forEach(clearTimeout)
    revealTimersRef.current = []
  }

  function startRevealSequence(finalLat, finalLng, finalAccuracy) {
    setLocationCaptureState('revealing')
    
    // Reveal latitude after 2s
    const timer1 = setTimeout(() => {
      setLatitude(finalLat)
    }, 2000)
    
    // Reveal longitude after 4s
    const timer2 = setTimeout(() => {
      setLongitude(finalLng)
    }, 4000)
    
    // Reveal accuracy after 6s, then complete
    const timer3 = setTimeout(() => {
      setGpsAccuracy(finalAccuracy)
      setLocationCaptureState('complete')
      setCapturingLocation(false)
      
      // Auto-close modal on good reading
      if (finalAccuracy <= 10) {
        setTimeout(() => {
          setShowLocationRadar(false)
          toast.success('Location captured')
        }, 1500)
      }
    }, 6000)
    
    revealTimersRef.current = [timer1, timer2, timer3]
  }

  async function handleCaptureLocation() {
    if (!navigator.geolocation) {
      setLocationError({ type: 'unsupported', message: 'Geolocation is not supported on this device/browser' })
      setLocationCaptureState('error')
      setShowLocationRadar(true)
      return
    }

    // Reset state
    cleanupLocationCapture()
    setLatitude(null)
    setLongitude(null)
    setGpsAccuracy(null)
    setLocationError(null)
    setShowLocationRadar(true)
    setCapturingLocation(true)
    setLocationCaptureState('searching')

    let bestReading = null

    // Start 15-second timeout
    timerRef.current = setTimeout(() => {
      // Time's up - stop watching
      if (watchIdRef.current != null) {
        navigator.geolocation.clearWatch(watchIdRef.current)
        watchIdRef.current = null
      }
      
      if (bestReading) {
        // Got a reading, reveal it
        startRevealSequence(bestReading.latitude, bestReading.longitude, bestReading.accuracy)
      } else {
        // No reading at all
        setLocationError({ type: 'no-reading', message: "Couldn't find your location" })
        setLocationCaptureState('error')
        setCapturingLocation(false)
        toast.error('No GPS signal')
      }
    }, 15000)

    // Start watching position
    watchIdRef.current = navigator.geolocation.watchPosition(
      position => {
        const { latitude: lat, longitude: lng, accuracy: acc } = position.coords

        // Keep the best (most accurate) reading
        if (!bestReading || acc < bestReading.accuracy) {
          bestReading = { latitude: lat, longitude: lng, accuracy: acc }
        }

        // If we hit 10m or better, stop immediately and reveal
        if (acc <= 10) {
          cleanupLocationCapture()
          startRevealSequence(lat, lng, acc)
        }
      },
      error => {
        console.error('Geolocation error', error)
        cleanupLocationCapture()
        
        let errorType = 'error'
        let errorMessage = 'Failed to capture location'
        
        if (error.code === 1) { // PERMISSION_DENIED
          errorType = 'denied'
          errorMessage = 'Location permission denied. Please allow location access in your browser settings.'
        } else if (error.code === 2) { // POSITION_UNAVAILABLE
          errorType = 'no-reading'
          errorMessage = "Couldn't find your location. Try moving outdoors."
        } else if (error.code === 3) { // TIMEOUT
          if (bestReading) {
            // We got a reading before timeout, use it
            startRevealSequence(bestReading.latitude, bestReading.longitude, bestReading.accuracy)
            return
          }
          errorType = 'no-reading'
          errorMessage = "Couldn't find your location in time"
        }
        
        setLocationError({ type: errorType, message: errorMessage })
        setLocationCaptureState('error')
        setCapturingLocation(false)
        toast.error(errorMessage)
      },
      {
        enableHighAccuracy: true,
        maximumAge: 0,
        timeout: 14000,
      }
    )
  }

  function handleRetryLocation() {
    setShowLocationRadar(false)
    setTimeout(() => handleCaptureLocation(), 100)
  }

  function handleUseWeakLocation() {
    setLocationCaptureState('complete')
    setShowLocationRadar(false)
    toast.success('Location saved (weak signal)')
  }

  async function handleSubmit(e) {
    e.preventDefault()
    
    if (!name.trim()) {
      toast.error('Name is required')
      return
    }

    if (latitude == null || longitude == null || gpsAccuracy == null) {
      toast.error('Please capture a valid GPS location before saving')
      return
    }

    setSaving(true)
    try {
      await api.post(
        '/checkpoints',
        {
          name: name.trim(),
          location: location.trim(),
          description: description.trim(),
          latitude,
          longitude,
          accuracy: gpsAccuracy,
          allowed_radius: Number(allowedRadius) || 25,
        },
        { headers: { Authorization: `Bearer ${getToken()}` } }
      )
      toast.success('Checkpoint created successfully')
      navigate('/checkpoints')
    } catch (err) {
      console.error('Failed to create checkpoint', err)
      toast.error(err.response?.data?.error || 'Failed to create checkpoint')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Create checkpoint"
        subtitle="Set up a new patrol checkpoint with GPS location"
      />

      <div className="max-w-2xl">
        {/* Back button */}
        <button
          onClick={() => navigate('/checkpoints')}
          className="flex items-center gap-2 text-sm text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-100 mb-6 transition"
        >
          <IconArrowLeft size={18} />
          Back to checkpoints
        </button>

        <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg p-6">
          <form onSubmit={handleSubmit} className="space-y-6">
            {/* Step 1: Name it */}
            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <div className="w-6 h-6 rounded-full bg-gray-800 dark:bg-gray-300 text-white dark:text-gray-900 flex items-center justify-center text-sm font-bold">
                  1
                </div>
                <h4 className="font-bold text-gray-900 dark:text-gray-100">Name it</h4>
              </div>
              
              <div className="space-y-2 ml-8">
                <label className="text-sm font-medium text-gray-700 dark:text-gray-300">Checkpoint name</label>
                <input
                  value={name}
                  onChange={e => setName(e.target.value)}
                  className="w-full rounded-lg px-3 py-2 text-sm"
                  style={{
                    backgroundColor: 'var(--surface)',
                    border: '1px solid var(--border)',
                    color: 'var(--text)'
                  }}
                  placeholder="Main Lobby"
                  required
                />
                
                <label className="text-sm font-medium text-gray-700 dark:text-gray-300 block mt-3">Where is it? (optional)</label>
                <input
                  value={location}
                  onChange={e => setLocation(e.target.value)}
                  className="w-full rounded-lg px-3 py-2 text-sm"
                  style={{
                    backgroundColor: 'var(--surface)',
                    border: '1px solid var(--border)',
                    color: 'var(--text)'
                  }}
                  placeholder="Building A, north side"
                />

                <label className="text-sm font-medium text-gray-700 dark:text-gray-300 block mt-3">Description (optional)</label>
                <textarea
                  value={description}
                  onChange={e => setDescription(e.target.value)}
                  rows={2}
                  className="w-full rounded-lg px-3 py-2 text-sm resize-none"
                  style={{
                    backgroundColor: 'var(--surface)',
                    border: '1px solid var(--border)',
                    color: 'var(--text)'
                  }}
                  placeholder="Additional notes about this checkpoint"
                />
              </div>
            </div>

            {/* Step 2: Stand at the spot */}
            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <div className="w-6 h-6 rounded-full bg-gray-800 dark:bg-gray-300 text-white dark:text-gray-900 flex items-center justify-center text-sm font-bold">
                  2
                </div>
                <h4 className="font-bold text-gray-900 dark:text-gray-100">Stand at the spot</h4>
              </div>
              
              <div className="ml-8 space-y-2">
                <p className="text-sm text-gray-600 dark:text-gray-400">Use your phone at the checkpoint location.</p>
                <button
                  type="button"
                  onClick={handleCaptureLocation}
                  disabled={capturingLocation || locationCaptureState === 'revealing'}
                  className="w-full py-2 rounded-lg border-2 border-red-600 dark:border-red-500 text-red-600 dark:text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20 transition font-semibold disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  {capturingLocation ? 'Searching...' : locationCaptureState === 'revealing' ? 'Revealing...' : 'Capture location'}
                </button>
                {latitude != null && longitude != null && (
                  <div className="mt-2 text-xs text-gray-600 dark:text-gray-400 space-y-1">
                    <p className="flex items-center gap-1">
                      <IconMapPin size={12} />
                      {latitude.toFixed(6)}, {longitude.toFixed(6)}
                    </p>
                    {gpsAccuracy != null && (
                      <p className={gpsAccuracy > 10 ? 'text-yellow-600 dark:text-yellow-400' : 'text-green-600 dark:text-green-400'}>
                        ±{gpsAccuracy.toFixed(1)}m{' '}
                        {gpsAccuracy > 10 ? '(weak signal)' : '(good)'}
                      </p>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Step 3: Set the scan range */}
            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <div className="w-6 h-6 rounded-full bg-gray-800 dark:bg-gray-300 text-white dark:text-gray-900 flex items-center justify-center text-sm font-bold">
                  3
                </div>
                <h4 className="font-bold text-gray-900 dark:text-gray-100">Set the scan range</h4>
              </div>
              
              <div className="ml-8 space-y-3">
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setAllowedRadius(15)}
                    className={`flex-1 py-2 rounded-lg text-sm font-medium transition ${
                      allowedRadius === 15
                        ? 'bg-gray-800 dark:bg-gray-300 text-white dark:text-gray-900'
                        : 'bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-600'
                    }`}
                  >
                    15 m
                  </button>
                  <button
                    type="button"
                    onClick={() => setAllowedRadius(25)}
                    className={`flex-1 py-2 rounded-lg text-sm font-medium transition ${
                      allowedRadius === 25
                        ? 'bg-gray-800 dark:bg-gray-300 text-white dark:text-gray-900'
                        : 'bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-600'
                    }`}
                  >
                    25 m
                  </button>
                  <button
                    type="button"
                    onClick={() => setAllowedRadius(50)}
                    className={`flex-1 py-2 rounded-lg text-sm font-medium transition ${
                      allowedRadius === 50
                        ? 'bg-gray-800 dark:bg-gray-300 text-white dark:text-gray-900'
                        : 'bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-600'
                    }`}
                  >
                    50 m
                  </button>
                </div>
                {allowedRadius < 15 && (
                  <p className="text-xs text-yellow-600 dark:text-yellow-400 flex items-center gap-1">
                    <IconAlertTriangle size={12} />
                    Under 15m can reject real scans, especially indoors.
                  </p>
                )}
              </div>
            </div>

            {/* Submit Button */}
            <div className="flex gap-3 pt-4">
              <button
                type="button"
                onClick={() => navigate('/checkpoints')}
                className="flex-1 py-3 rounded-lg transition font-semibold text-gray-700 dark:text-gray-300"
                style={{
                  border: '1px solid var(--border)',
                  backgroundColor: 'transparent'
                }}
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={
                  saving ||
                  !name.trim() ||
                  latitude == null ||
                  longitude == null ||
                  gpsAccuracy == null
                }
                className="flex-1 py-3 rounded-lg bg-red-600 hover:bg-red-700 text-white transition font-semibold disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {saving ? 'Saving...' : 'Save checkpoint'}
              </button>
            </div>
          </form>
        </div>
      </div>

      {/* Location Radar Modal */}
      {showLocationRadar && (
        <div className="fixed inset-0 bg-black/90 flex items-center justify-center z-50 p-4">
          <div className="max-w-md w-full">
            <LocationRadar
              captureState={locationCaptureState}
              latitude={latitude}
              longitude={longitude}
              accuracy={gpsAccuracy}
              error={locationError}
              onRetry={handleRetryLocation}
              onUseAnyway={handleUseWeakLocation}
              onClose={() => {
                cleanupLocationCapture()
                setShowLocationRadar(false)
                setLocationCaptureState('idle')
              }}
            />
          </div>
        </div>
      )}
    </div>
  )
}
