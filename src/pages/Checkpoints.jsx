import { useEffect, useState, useRef } from 'react'
import { toast } from 'react-hot-toast'
import QRCode from 'qrcode'
import { 
  IconMapPin, 
  IconAlertTriangle, 
  IconDownload, 
  IconPencil, 
  IconTrash, 
  IconX 
} from '@tabler/icons-react'
import api from '../api/axios'
import { getToken, getUser } from '../auth/authStore'
import PageHeader from '../components/ui/PageHeader'
import LocationRadar from '../components/qr/LocationRadar'

export default function Checkpoints() {
  const [checkpoints, setCheckpoints] = useState([])
  const [loading, setLoading] = useState(false)
  const [editingId, setEditingId] = useState(null)
  const [editName, setEditName] = useState('')
  const [editLocation, setEditLocation] = useState('')
  const [editDescription, setEditDescription] = useState('')
  const [saving, setSaving] = useState(false)

  // Create checkpoint modal
  const [showCreateModal, setShowCreateModal] = useState(false)
  const [createStep, setCreateStep] = useState(1) // 1: Details, 2: Location, 3: Range

  // Create form state
  const [name, setName] = useState('')
  const [location, setLocation] = useState('')
  const [description, setDescription] = useState('')

  // QR code state
  const [qrModalOpen, setQrModalOpen] = useState(false)
  const [selectedCheckpoint, setSelectedCheckpoint] = useState(null)
  const [qrDataUrl, setQrDataUrl] = useState('')

  // Geolocation state
  const [latitude, setLatitude] = useState(null)
  const [longitude, setLongitude] = useState(null)
  const [gpsAccuracy, setGpsAccuracy] = useState(null)
  const [allowedRadius, setAllowedRadius] = useState(25) // Default to 25m
  const [capturingLocation, setCapturingLocation] = useState(false)
  const [showLocationRadar, setShowLocationRadar] = useState(false)

  const user = getUser()
  const canDelete = user?.role === 'admin' || user?.role === 'super-admin'

  async function loadCheckpoints() {
    try {
      const res = await api.get('/checkpoints', {
        headers: { Authorization: `Bearer ${getToken()}` },
      })
      setCheckpoints(res.data)
    } catch (err) {
      console.error('Failed to load checkpoints', err)
      toast.error('Failed to load checkpoints')
    }
  }

  useEffect(() => {
    loadCheckpoints()
  }, [])

  function openCreateModal() {
    setShowCreateModal(true)
    setCreateStep(1)
    setName('')
    setLocation('')
    setDescription('')
    setLatitude(null)
    setLongitude(null)
    setGpsAccuracy(null)
    setAllowedRadius(25)
  }

  function closeCreateModal() {
    setShowCreateModal(false)
    setCreateStep(1)
  }

  async function handleCaptureLocation() {
    if (!navigator.geolocation) {
      toast.error('Geolocation is not supported on this device/browser')
      return
    }

    // Show radar animation immediately
    setShowLocationRadar(true)
    setCapturingLocation(true)

    navigator.geolocation.getCurrentPosition(
      position => {
        const { latitude: lat, longitude: lng, accuracy } = position.coords

        setLatitude(lat)
        setLongitude(lng)
        setGpsAccuracy(accuracy)
        setCapturingLocation(false)

        // Hide radar after capture
        setTimeout(() => {
          setShowLocationRadar(false)
          
          if (accuracy > 30) {
            toast.error('Signal too weak. Please wait and try again.')
          } else {
            toast.success(`Location captured (±${accuracy.toFixed(1)}m)`)
          }
        }, 500)
      },
      error => {
        console.error('Geolocation error', error)
        setCapturingLocation(false)
        setShowLocationRadar(false)
        toast.error(
          error.message || 'Failed to capture location. Please try again.'
        )
      },
      {
        enableHighAccuracy: true,
        maximumAge: 0,
        timeout: 10000,
      }
    )
  }

  async function handleCreate(e) {
    e.preventDefault()
    if (!name.trim()) {
      toast.error('Name is required')
      return
    }

    if (latitude == null || longitude == null || gpsAccuracy == null) {
      toast.error('Please capture a valid GPS location before saving')
      return
    }

    setLoading(true)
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
      closeCreateModal()
      await loadCheckpoints()
    } catch (err) {
      console.error('Failed to create checkpoint', err)
      toast.error(err.response?.data?.error || 'Failed to create checkpoint')
    } finally {
      setLoading(false)
    }
  }

  function startEdit(checkpoint) {
    setEditingId(checkpoint.id)
    setEditName(checkpoint.name)
    setEditLocation(checkpoint.location)
    setEditDescription(checkpoint.description || '')
  }

  function cancelEdit() {
    setEditingId(null)
    setEditName('')
    setEditLocation('')
    setEditDescription('')
  }

  async function saveEdit(checkpointId) {
    if (!editName.trim() || !editLocation.trim()) {
      toast.error('Name and location are required')
      return
    }

    setSaving(true)
    try {
      await api.put(
        `/checkpoints/${checkpointId}`,
        { 
          name: editName.trim(), 
          location: editLocation.trim(), 
          description: editDescription.trim() 
        },
        { headers: { Authorization: `Bearer ${getToken()}` } }
      )
      toast.success('Checkpoint updated successfully')
      setEditingId(null)
      setEditName('')
      setEditLocation('')
      setEditDescription('')
      setSaving(false)
      await loadCheckpoints()
    } catch (err) {
      console.error('Failed to update checkpoint', err)
      toast.error(err.response?.data?.error || 'Failed to update checkpoint')
      setSaving(false)
    }
  }

  async function deleteCheckpoint(checkpointId) {
    if (!confirm('Are you sure you want to delete this checkpoint?')) return

    setLoading(true)
    try {
      await api.delete(
        `/checkpoints/${checkpointId}`,
        { headers: { Authorization: `Bearer ${getToken()}` } }
      )
      toast.success('Checkpoint deleted successfully')
      await loadCheckpoints()
    } catch (err) {
      console.error('Failed to delete checkpoint', err)
      toast.error(err.response?.data?.error || 'Failed to delete checkpoint')
    } finally {
      setLoading(false)
    }
  }

  async function showQrCode(checkpoint) {
    setSelectedCheckpoint(checkpoint)
    setQrModalOpen(true)

    const qrContent = JSON.stringify({
      type: 'patrol-checkpoint',
      id: checkpoint.id,
    })

    try {
      const dataUrl = await QRCode.toDataURL(qrContent, {
        width: 300,
        margin: 2,
        color: {
          dark: '#000000',
          light: '#ffffff'
        }
      })
      setQrDataUrl(dataUrl)
    } catch (err) {
      console.error('Failed to generate QR code', err)
    }
  }

  async function downloadQr() {
    if (!qrDataUrl || !selectedCheckpoint) return

    const canvas = document.createElement('canvas')
    const ctx = canvas.getContext('2d')
    
    canvas.width = 800
    canvas.height = 600
    
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    
    ctx.strokeStyle = '#cccccc'
    ctx.lineWidth = 2
    ctx.strokeRect(10, 10, canvas.width - 20, canvas.height - 20)
    
    const qrImage = new Image()
    qrImage.src = qrDataUrl
    
    await new Promise((resolve) => {
      qrImage.onload = () => {
        const qrSize = 400
        const qrX = (canvas.width - qrSize) / 2
        const qrY = 80
        ctx.drawImage(qrImage, qrX, qrY, qrSize, qrSize)
        
        ctx.fillStyle = '#000000'
        ctx.font = 'bold 32px "IBM Plex Sans", Arial, sans-serif'
        ctx.textAlign = 'center'
        ctx.fillText('CHECKPOINT', canvas.width / 2, 50)
        
        ctx.font = 'bold 36px "IBM Plex Sans", Arial, sans-serif'
        const checkpointName = selectedCheckpoint.name.toUpperCase()
        ctx.fillText(checkpointName, canvas.width / 2, qrY + qrSize + 50)
        
        ctx.font = '20px "IBM Plex Sans", Arial, sans-serif'
        ctx.fillStyle = '#666666'
        ctx.fillText(`ID: ${selectedCheckpoint.id}`, canvas.width / 2, qrY + qrSize + 85)
        
        resolve()
      }
    })
    
    canvas.toBlob((blob) => {
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.download = `checkpoint-${selectedCheckpoint.name.replace(/\s+/g, '-')}-printable.png`
      link.href = url
      link.click()
      URL.revokeObjectURL(url)
    }, 'image/png')
  }

  // Count checkpoints with low radius
  const lowRadiusCheckpoints = checkpoints.filter(cp => cp.allowed_radius < 15)

  return (
    <div className="space-y-6">
      <PageHeader
        title="Checkpoints"
        subtitle={`${checkpoints.length} checkpoint${checkpoints.length !== 1 ? 's' : ''} ready to scan`}
      />

      {/* Warning for existing low-radius checkpoints */}
      {lowRadiusCheckpoints.length > 0 && (
        <div className="bg-yellow-50 dark:bg-yellow-900/20 border border-yellow-200 dark:border-yellow-800 rounded-lg p-4 flex items-start gap-3">
          <IconAlertTriangle size={20} className="text-yellow-600 dark:text-yellow-400 flex-shrink-0 mt-0.5" />
          <div className="text-sm">
            <p className="font-medium text-yellow-800 dark:text-yellow-200">
              {lowRadiusCheckpoints.length} checkpoint{lowRadiusCheckpoints.length !== 1 ? 's' : ''} with radius below 15m
            </p>
            <p className="text-yellow-700 dark:text-yellow-300 mt-1">
              Under 15m can reject real scans, especially indoors. Consider increasing the scan range.
            </p>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-[1fr_400px] gap-6">
        {/* Checkpoints List */}
        <div className="space-y-4">
          {checkpoints.map(checkpoint => (
            <div
              key={checkpoint.id}
              className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg p-6"
            >
              {editingId === checkpoint.id ? (
                // Edit Mode
                <div className="space-y-4">
                  <div className="space-y-2">
                    <label className="text-sm font-medium text-gray-700 dark:text-gray-300">Name</label>
                    <input
                      value={editName}
                      onChange={e => setEditName(e.target.value)}
                      className="w-full rounded-lg px-3 py-2 text-sm"
                      style={{
                        backgroundColor: 'var(--surface)',
                        border: '1px solid var(--border)',
                        color: 'var(--text)'
                      }}
                    />
                  </div>
                  <div className="space-y-2">
                    <label className="text-sm font-medium text-gray-700 dark:text-gray-300">Location</label>
                    <input
                      value={editLocation}
                      onChange={e => setEditLocation(e.target.value)}
                      className="w-full rounded-lg px-3 py-2 text-sm"
                      style={{
                        backgroundColor: 'var(--surface)',
                        border: '1px solid var(--border)',
                        color: 'var(--text)'
                      }}
                    />
                  </div>
                  <div className="space-y-2">
                    <label className="text-sm font-medium text-gray-700 dark:text-gray-300">Description</label>
                    <textarea
                      value={editDescription}
                      onChange={e => setEditDescription(e.target.value)}
                      rows={2}
                      className="w-full rounded-lg px-3 py-2 text-sm resize-none"
                      style={{
                        backgroundColor: 'var(--surface)',
                        border: '1px solid var(--border)',
                        color: 'var(--text)'
                      }}
                    />
                  </div>
                  <div className="flex gap-2 pt-2">
                    <button
                      onClick={() => saveEdit(checkpoint.id)}
                      disabled={!editName.trim() || !editLocation.trim() || saving}
                      className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white transition font-medium disabled:opacity-50"
                    >
                      {saving ? 'Saving...' : 'Save'}
                    </button>
                    <button
                      onClick={cancelEdit}
                      className="px-4 py-2 rounded-lg transition font-medium text-gray-700 dark:text-gray-300"
                      style={{
                        border: '1px solid var(--border)',
                        backgroundColor: 'transparent'
                      }}
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              ) : (
                // View Mode
                <div className="flex items-start gap-4">
                  {/* Visual indicator with radius */}
                  <div className="relative flex-shrink-0">
                    <div 
                      className="w-16 h-16 rounded-full border-4 border-red-200 dark:border-red-800 flex items-center justify-center relative"
                      style={{ borderStyle: 'dashed' }}
                    >
                      <div className="w-3 h-3 rounded-full bg-red-600"></div>
                    </div>
                  </div>

                  {/* Checkpoint info */}
                  <div className="flex-1 min-w-0">
                    <h3 className="text-lg font-bold text-gray-900 dark:text-gray-100">{checkpoint.name}</h3>
                    <p className="text-sm text-gray-600 dark:text-gray-400 mt-0.5">{checkpoint.location || 'Gate A area'}</p>
                    <div className="flex items-center gap-1 mt-2 text-sm text-gray-600 dark:text-gray-400">
                      <IconMapPin size={14} />
                      <span>
                        GPS saved · {checkpoint.allowed_radius}m range
                        {checkpoint.allowed_radius < 15 && (
                          <span className="text-yellow-600 dark:text-yellow-400 ml-1">(below 15m)</span>
                        )}
                      </span>
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="flex items-center gap-2 flex-shrink-0">
                    <button
                      onClick={() => showQrCode(checkpoint)}
                      className="px-4 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white text-sm font-semibold transition"
                    >
                      Print QR
                    </button>
                    <button
                      onClick={() => startEdit(checkpoint)}
                      className="p-2 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-700 transition text-gray-600 dark:text-gray-400"
                      title="Edit"
                    >
                      <IconPencil size={18} />
                    </button>
                    {canDelete && (
                      <button
                        onClick={() => deleteCheckpoint(checkpoint.id)}
                        className="p-2 rounded-lg hover:bg-red-50 dark:hover:bg-red-900/20 transition text-gray-600 dark:text-gray-400 hover:text-red-600 dark:hover:text-red-400"
                        title="Delete"
                      >
                        <IconTrash size={18} />
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
          ))}

          {checkpoints.length === 0 && (
            <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg p-12 text-center">
              <IconMapPin size={48} className="mx-auto text-gray-400 dark:text-gray-500 mb-4" />
              <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100 mb-2">No checkpoints yet</h3>
              <p className="text-sm text-gray-600 dark:text-gray-400">
                Add your first checkpoint to get started
              </p>
            </div>
          )}
        </div>

        {/* Create Form - Side Panel */}
        <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg p-6 h-fit lg:sticky lg:top-6">
          <h3 className="text-lg font-bold text-gray-900 dark:text-gray-100 mb-4">New checkpoint</h3>

          <form onSubmit={handleCreate} className="space-y-6">
            {/* Step 1: Name it */}
            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <div className="w-6 h-6 rounded-full bg-gray-800 dark:bg-gray-300 text-white dark:text-gray-900 flex items-center justify-center text-sm font-bold">
                  1
                </div>
                <h4 className="font-bold text-gray-900 dark:text-gray-100">Name it</h4>
              </div>
              
              <div className="space-y-2 ml-8">
                <label className="text-sm font-medium text-gray-700 dark:text-gray-300">Name</label>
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
                <p className="text-sm text-gray-600 dark:text-gray-400">Use your phone at the checkpoint.</p>
                <button
                  type="button"
                  onClick={handleCaptureLocation}
                  disabled={capturingLocation}
                  className="w-full py-2 rounded-lg border-2 border-red-600 dark:border-red-500 text-red-600 dark:text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20 transition font-semibold disabled:opacity-60"
                >
                  {capturingLocation ? 'Capturing location...' : 'Capture location'}
                </button>
                {latitude != null && longitude != null && (
                  <div className="mt-2 text-xs text-gray-600 dark:text-gray-400 space-y-1">
                    <p className="flex items-center gap-1">
                      <IconMapPin size={12} />
                      {latitude.toFixed(6)}, {longitude.toFixed(6)}
                    </p>
                    {gpsAccuracy != null && (
                      <p className={gpsAccuracy > 30 ? 'text-red-600 dark:text-red-400' : 'text-green-600 dark:text-green-400'}>
                        ±{gpsAccuracy.toFixed(1)}m{' '}
                        {gpsAccuracy > 30 && '(too weak – recapture)'}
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
            <button
              disabled={
                loading ||
                !name.trim() ||
                latitude == null ||
                longitude == null ||
                gpsAccuracy == null
              }
              className="w-full py-3 rounded-lg bg-red-600 hover:bg-red-700 text-white transition font-semibold disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {loading ? 'Saving...' : 'Save and get QR code'}
            </button>
          </form>
        </div>
      </div>

      {/* QR Code Modal */}
      {qrModalOpen && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div 
            className="rounded-xl p-6 max-w-sm w-full shadow-2xl"
            style={{
              backgroundColor: 'var(--panel)',
              border: '1px solid var(--border)'
            }}
          >
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-semibold" style={{ color: 'var(--text)' }}>QR Code</h3>
              <button
                onClick={() => {
                  setQrModalOpen(false)
                  setSelectedCheckpoint(null)
                  setQrDataUrl('')
                }}
                className="p-1 hover:bg-gray-100 dark:hover:bg-gray-700 rounded transition"
              >
                <IconX size={20} />
              </button>
            </div>

            <div className="flex flex-col items-center">
              {qrDataUrl ? (
                <>
                  <img
                    src={qrDataUrl}
                    alt="QR Code"
                    className="w-64 h-64 rounded-lg"
                    style={{ border: '1px solid var(--border)' }}
                  />
                  <p className="mt-4 font-medium text-center" style={{ color: 'var(--text)' }}>{selectedCheckpoint?.name}</p>
                  <p className="text-sm text-center" style={{ color: 'var(--text-muted)' }}>{selectedCheckpoint?.location}</p>
                </>
              ) : (
                <p style={{ color: 'var(--text-muted)' }}>Generating QR code...</p>
              )}
            </div>

            <button
              onClick={downloadQr}
              disabled={!qrDataUrl}
              className="w-full mt-6 py-3 rounded-lg bg-red-600 hover:bg-red-700 text-white transition font-semibold disabled:opacity-50 flex items-center justify-center gap-2"
            >
              <IconDownload size={18} />
              Download for printing
            </button>
          </div>
        </div>
      )}

      {/* Location Radar Modal */}
      {showLocationRadar && (
        <div className="fixed inset-0 bg-black/90 flex items-center justify-center z-50 p-4">
          <div className="max-w-md w-full">
            <LocationRadar
              accuracy={gpsAccuracy}
              isCapturing={capturingLocation}
              onComplete={() => {}}
            />
          </div>
        </div>
      )}
    </div>
  )
}
