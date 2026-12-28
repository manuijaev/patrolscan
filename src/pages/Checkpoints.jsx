import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { toast } from 'react-hot-toast'
import QRCode from 'qrcode'
import { 
  IconMapPin, 
  IconAlertTriangle, 
  IconDownload, 
  IconPencil, 
  IconTrash, 
  IconX,
  IconPlus
} from '@tabler/icons-react'
import api from '../api/axios'
import { getToken, getUser } from '../auth/authStore'
import PageHeader from '../components/ui/PageHeader'

export default function Checkpoints() {
  const navigate = useNavigate()
  const [checkpoints, setCheckpoints] = useState([])
  const [loading, setLoading] = useState(false)
  const [editingId, setEditingId] = useState(null)
  const [editName, setEditName] = useState('')
  const [editLocation, setEditLocation] = useState('')
  const [editDescription, setEditDescription] = useState('')
  const [saving, setSaving] = useState(false)

  // QR code state
  const [qrModalOpen, setQrModalOpen] = useState(false)
  const [selectedCheckpoint, setSelectedCheckpoint] = useState(null)
  const [qrDataUrl, setQrDataUrl] = useState('')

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
      checkpointName: checkpoint.name, // Include name for display in scan messages
      name: checkpoint.name // Fallback field for compatibility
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
        actions={
          <button
            onClick={() => navigate('/checkpoints/create')}
            className="flex items-center gap-2 px-4 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white text-sm font-semibold transition"
          >
            <IconPlus size={18} />
            Create checkpoint
          </button>
        }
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
            <p className="text-sm text-gray-600 dark:text-gray-400 mb-4">
              Add your first checkpoint to get started
            </p>
            <button
              onClick={() => navigate('/checkpoints/create')}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white text-sm font-semibold transition"
            >
              <IconPlus size={18} />
              Create checkpoint
            </button>
          </div>
        )}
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
    </div>
  )
}
