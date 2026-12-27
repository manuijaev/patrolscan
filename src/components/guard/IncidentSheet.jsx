import { useState, useEffect } from 'react'
import { toast } from 'react-hot-toast'
import { IconCamera } from '@tabler/icons-react'
import api from '../../api/axios'
import { getToken } from '../../auth/authStore'
import Modal from '../ui/Modal'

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

  async function handleSubmit() {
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
  
  const hasUnsavedChanges = comment.trim() !== '' || images.length > 0

  return (
    <Modal
      isOpen={true}
      onClose={onClose}
      title="Report Incident"
      variant="sheet"
      size="md"
      hasUnsavedChanges={hasUnsavedChanges}
      allowSwipeDown={true}
      primaryAction={{
        label: 'Submit Report',
        onClick: handleSubmit,
        loading: submitting,
        disabled: !checkpointId || !comment.trim(),
        variant: 'danger'
      }}
      secondaryAction={{
        label: 'Cancel',
        onClick: onClose
      }}
    >
      <div className="space-y-3.5">
        {/* Checkpoint Select */}
        <div>
          <label className="block text-sm font-medium mb-1.5 text-zinc-900 dark:text-white">
            Checkpoint
          </label>
          <select
            value={checkpointId}
            onChange={(e) => setCheckpointId(e.target.value)}
            required
            className="w-full px-3 py-2 bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-red-600 text-zinc-900 dark:text-white"
          >
            <option value="">Select checkpoint...</option>
            {checkpoints.map(cp => (
              <option key={cp.id} value={cp.id}>{cp.name}</option>
            ))}
          </select>
        </div>

        {/* Description */}
        <div>
          <label className="block text-sm font-medium mb-1.5 text-zinc-900 dark:text-white">
            Description
          </label>
          <textarea
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            required
            rows={3}
            placeholder="Describe what happened..."
            className="w-full px-3 py-2 bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-red-600 resize-none text-sm text-zinc-900 dark:text-white placeholder:text-zinc-400 dark:placeholder:text-zinc-500"
          />
        </div>

        {/* Images */}
        <div>
          <label className="block text-sm font-medium mb-1.5 text-zinc-900 dark:text-white">
            Photos <span className="text-xs text-zinc-500">(optional, max 10)</span>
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
                  className="absolute -top-1.5 -right-1.5 bg-red-600 text-white rounded-full w-5 h-5 flex items-center justify-center text-sm font-bold"
                >
                  ×
                </button>
              </div>
            ))}
          </div>
          
          {images.length < 10 && (
            <label className="flex items-center justify-center gap-2 px-3 py-2.5 bg-zinc-50 dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 rounded-lg cursor-pointer hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors">
              <IconCamera size={18} />
              <span className="text-sm font-medium text-zinc-900 dark:text-white">Add photos</span>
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
      </div>
    </Modal>
  )
}
