import { useState, useEffect } from 'react'
import { toast } from 'react-hot-toast'
import { IconX, IconCamera } from '@tabler/icons-react'
import api from '../../api/axios'
import { getToken } from '../../auth/authStore'

export default function IncidentSheet({ onClose, patrolData }) {
  const [checkpointId, setCheckpointId] = useState('')
  const [comment, setComment] = useState('')
  const [images, setImages] = useState([])
  const [submitting, setSubmitting] = useState(false)
  const [checkpoints, setCheckpoints] = useState([])

  useEffect(() => {
    loadCheckpoints()
  }, [])

  async function loadCheckpoints() {
    try {
      const token = getToken()
      const res = await api.get('/checkpoints', {
        headers: { Authorization: `Bearer ${token}` }
      })
      setCheckpoints(res.data || [])
    } catch (err) {
      console.error('Failed to load checkpoints:', err)
    }
  }

  async function handleSubmit(e) {
    e.preventDefault()
    
    if (!checkpointId || !comment.trim()) {
      toast.error('Select checkpoint and enter description')
      return
    }

    try {
      setSubmitting(true)
      const token = getToken()
      
      await api.post('/incidents', {
        checkpointId,
        comment: comment.trim(),
        images
      }, {
        headers: { Authorization: `Bearer ${token}` }
      })

      toast.success('Incident reported')
      onClose()
    } catch (error) {
      console.error('Incident error:', error)
      toast.error('Failed to report incident')
    } finally {
      setSubmitting(false)
    }
  }

  function handleImageCapture(e) {
    const files = Array.from(e.target.files || [])
    
    files.forEach(file => {
      if (images.length >= 10) {
        toast.error('Maximum 10 images')
        return
      }
      
      const reader = new FileReader()
      reader.onload = (event) => {
        setImages(prev => [...prev, event.target.result])
      }
      reader.readAsDataURL(file)
    })
  }

  return (
    <>
      {/* Backdrop */}
      <div 
        className="fixed inset-0 bg-black/50 z-40"
        onClick={onClose}
      />
      
      {/* Sheet */}
      <div className="fixed inset-x-0 bottom-0 z-50 bg-zinc-900 rounded-t-2xl max-h-[90vh] overflow-y-auto md:max-w-md md:mx-auto">
        <div className="sticky top-0 bg-zinc-900 border-b border-zinc-800 p-4 flex items-center justify-between">
          <h2 className="text-lg font-semibold">Report Incident</h2>
          <button
            onClick={onClose}
            className="p-2 hover:bg-zinc-800 rounded-lg transition-colors"
          >
            <IconX size={20} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-4 space-y-4">
          {/* Checkpoint Select */}
          <div>
            <label className="block text-sm font-medium mb-2">
              Checkpoint
            </label>
            <select
              value={checkpointId}
              onChange={(e) => setCheckpointId(e.target.value)}
              required
              className="w-full px-3 py-2 bg-zinc-950 border border-zinc-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-red-600"
            >
              <option value="">Select checkpoint...</option>
              {checkpoints.map(cp => (
                <option key={cp.id} value={cp.id}>{cp.name}</option>
              ))}
            </select>
          </div>

          {/* Description */}
          <div>
            <label className="block text-sm font-medium mb-2">
              Description
            </label>
            <textarea
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              required
              rows={4}
              placeholder="Describe what happened..."
              className="w-full px-3 py-2 bg-zinc-950 border border-zinc-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-red-600 resize-none"
            />
          </div>

          {/* Images */}
          <div>
            <label className="block text-sm font-medium mb-2">
              Photos (optional)
            </label>
            <div className="flex flex-wrap gap-2 mb-2">
              {images.map((img, idx) => (
                <div key={idx} className="relative w-20 h-20">
                  <img 
                    src={img} 
                    alt={`Upload ${idx + 1}`}
                    className="w-full h-full object-cover rounded-lg"
                  />
                  <button
                    type="button"
                    onClick={() => setImages(prev => prev.filter((_, i) => i !== idx))}
                    className="absolute -top-2 -right-2 bg-red-600 text-white rounded-full p-1"
                  >
                    <IconX size={12} />
                  </button>
                </div>
              ))}
            </div>
            
            {images.length < 10 && (
              <label className="flex items-center justify-center gap-2 px-4 py-2 bg-zinc-950 border border-zinc-700 rounded-lg cursor-pointer hover:bg-zinc-800 transition-colors">
                <IconCamera size={20} />
                <span className="text-sm">Add photos</span>
                <input
                  type="file"
                  accept="image/*"
                  capture="environment"
                  multiple
                  onChange={handleImageCapture}
                  className="hidden"
                />
              </label>
            )}
          </div>

          {/* Buttons */}
          <div className="flex gap-3 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 px-4 py-3 border border-zinc-700 rounded-lg hover:bg-zinc-800 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="flex-1 px-4 py-3 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors disabled:opacity-50"
            >
              {submitting ? 'Submitting...' : 'Submit Report'}
            </button>
          </div>
        </form>
      </div>
    </>
  )
}
