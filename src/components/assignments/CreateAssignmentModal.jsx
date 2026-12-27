import { useState } from 'react'
import { toast } from 'react-hot-toast'
import api from '../../api/axios'
import { getToken } from '../../auth/authStore'
import Modal from '../ui/Modal'

export default function CreateAssignmentModal({ guards, checkpoints, patrolMode, preSelectedGuardId, onClose, onSuccess }) {
  const [step, setStep] = useState(1) // 1: form, 2: preview
  const [loading, setLoading] = useState(false)
  const [existingAssignments, setExistingAssignments] = useState([])
  
  const [formData, setFormData] = useState({
    guardId: preSelectedGuardId || '',
    checkpointIds: [],
    startsAt: '',
    endsAt: '',
    notes: ''
  })
  
  const [preview, setPreview] = useState(null)
  
  // Load existing assignments to check for conflicts
  useState(() => {
    loadExistingAssignments()
  }, [])
  
  async function loadExistingAssignments() {
    try {
      const token = getToken()
      const res = await api.get('/assignments', {
        headers: { Authorization: `Bearer ${token}` }
      })
      setExistingAssignments(res.data.assignments || [])
    } catch (err) {
      console.error('Failed to load assignments:', err)
    }
  }
  
  // Check if selected guard has an active/upcoming assignment
  function getGuardAssignmentConflict() {
    if (!formData.guardId) return null
    
    // Find if this guard has an active/upcoming assignment
    const guardAssignment = existingAssignments.find(a => 
      a.guardId === Number(formData.guardId) && 
      (a.status === 'in_progress' || a.status === 'upcoming')
    )
    
    if (!guardAssignment) return null
    
    // Check if this guard's assignment has been replaced by another guard
    // If so, they should be available
    const hasBeenReplaced = existingAssignments.some(a => 
      a.replacesAssignmentId === guardAssignment.id &&
      (a.status === 'in_progress' || a.status === 'upcoming')
    )
    
    // If their assignment was replaced, they're available
    if (hasBeenReplaced) return null
    
    return guardAssignment
  }
  
  const guardConflict = getGuardAssignmentConflict()

  function handleCheckpointToggle(checkpointId) {
    if (formData.checkpointIds.includes(checkpointId)) {
      setFormData({
        ...formData,
        checkpointIds: formData.checkpointIds.filter(id => id !== checkpointId)
      })
    } else {
      setFormData({
        ...formData,
        checkpointIds: [...formData.checkpointIds, checkpointId]
      })
    }
  }

  async function handlePreview() {
    // Validate
    if (!formData.guardId) {
      toast.error('Please select a guard')
      return
    }
    
    if (formData.checkpointIds.length === 0) {
      toast.error('Please select at least one checkpoint')
      return
    }
    
    if (!formData.startsAt || !formData.endsAt) {
      toast.error('Please select start and end times')
      return
    }

    setLoading(true)
    try {
      const token = getToken()
      const res = await api.post('/assignments/preview', formData, {
        headers: { Authorization: `Bearer ${token}` }
      })
      
      setPreview(res.data)
      setStep(2)
    } catch (err) {
      const error = err.response?.data?.error || 'Failed to preview assignment'
      const errors = err.response?.data?.errors
      
      if (Array.isArray(errors)) {
        errors.forEach(e => toast.error(e))
      } else {
        toast.error(error)
      }
      
      // Show overlapping assignment info if available
      if (err.response?.data?.overlapping) {
        const overlap = err.response.data.overlapping
        const startTime = new Date(overlap.startsAt).toLocaleString('en-US', { 
          timeZone: 'Africa/Nairobi',
          month: 'short',
          day: 'numeric',
          hour: 'numeric',
          minute: '2-digit',
          hour12: true
        })
        const endTime = new Date(overlap.endsAt).toLocaleString('en-US', { 
          timeZone: 'Africa/Nairobi',
          hour: 'numeric',
          minute: '2-digit',
          hour12: true
        })
        toast.error(`This guard already has an active assignment (${startTime} - ${endTime}). Cancel or edit that assignment first.`, {
          duration: 6000
        })
      }
    } finally {
      setLoading(false)
    }
  }

  async function handleCreate() {
    setLoading(true)
    try {
      const token = getToken()
      await api.post('/assignments', formData, {
        headers: { Authorization: `Bearer ${token}` }
      })
      
      toast.success('Assignment created successfully')
      onSuccess()
    } catch (err) {
      toast.error('Failed to create assignment')
    } finally {
      setLoading(false)
    }
  }

  const selectedGuard = guards.find(g => g.id === Number(formData.guardId))
  
  const hasUnsavedChanges = formData.guardId || formData.checkpointIds.length > 0 || formData.startsAt || formData.endsAt || formData.notes

  return (
    <Modal
      isOpen={true}
      onClose={onClose}
      title={step === 1 ? 'Create Assignment' : 'Preview Assignment'}
      variant="modal"
      size="lg"
      hasUnsavedChanges={step === 1 && hasUnsavedChanges}
      primaryAction={
        step === 1
          ? {
              label: 'Preview',
              onClick: handlePreview,
              loading: loading,
              disabled: !formData.guardId || formData.checkpointIds.length === 0 || !formData.startsAt || !formData.endsAt || !!guardConflict
            }
          : {
              label: 'Create Assignment',
              onClick: handleCreate,
              loading: loading,
              loadingLabel: 'Creating...'
            }
      }
      secondaryAction={{
        label: step === 1 ? 'Cancel' : 'Back',
        onClick: step === 1 ? onClose : () => setStep(1)
      }}
    >
      {step === 1 ? (
        <div className="space-y-3.5">
          {/* Guard selection */}
          <div>
            <label className="block text-sm font-medium mb-1.5 text-zinc-700 dark:text-zinc-300">Guard</label>
            <select
              value={formData.guardId}
              onChange={(e) => setFormData({ ...formData, guardId: e.target.value })}
              disabled={!!preSelectedGuardId}
              className="w-full px-3 py-2 text-sm rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 disabled:opacity-60 disabled:cursor-not-allowed focus:outline-none focus:ring-2 focus:ring-red-500"
            >
              <option value="">Select guard...</option>
              {guards
                .filter(g => g.isActive !== false)
                .map(g => (
                  <option key={g.id} value={g.id}>{g.name}</option>
                ))}
            </select>
            {preSelectedGuardId && (
              <p className="text-xs text-zinc-500 mt-1">Creating assignment for selected guard</p>
            )}
            
            {/* Guard conflict warning - compact */}
            {guardConflict && (
              <div className="mt-2 p-2.5 bg-amber-50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-900/50 rounded-lg flex items-start gap-2">
                <svg className="w-4 h-4 text-amber-600 dark:text-amber-500 flex-shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                </svg>
                <div className="flex-1">
                  <p className="text-xs font-medium text-amber-800 dark:text-amber-400">Guard already assigned</p>
                  <p className="text-xs text-amber-700 dark:text-amber-500 mt-0.5">
                    This guard has an existing {guardConflict.status === 'in_progress' ? 'active' : 'upcoming'} assignment. 
                    Edit the existing assignment or choose a different guard.
                  </p>
                </div>
              </div>
            )}
          </div>

          {/* Checkpoints selection - compact */}
          <div>
            <label className="block text-sm font-medium mb-1.5 text-zinc-700 dark:text-zinc-300">
              Checkpoints ({formData.checkpointIds.length} selected)
            </label>
            <div className="border border-zinc-300 dark:border-zinc-700 rounded-lg max-h-40 overflow-y-auto p-1.5 bg-white dark:bg-zinc-800">
              {checkpoints.length === 0 ? (
                <p className="text-sm text-zinc-500 p-2">No checkpoints available</p>
              ) : (
                checkpoints.map(cp => (
                  <label key={cp.id} className="flex items-center gap-2 p-1.5 hover:bg-zinc-50 dark:hover:bg-zinc-700/50 rounded cursor-pointer">
                    <input
                      type="checkbox"
                      checked={formData.checkpointIds.includes(cp.id)}
                      onChange={() => handleCheckpointToggle(cp.id)}
                      className="rounded w-4 h-4"
                    />
                    <span className="text-sm flex-1">{cp.name}</span>
                    {cp.location && (
                      <span className="text-xs text-zinc-500">({cp.location})</span>
                    )}
                  </label>
                ))
              )}
            </div>
          </div>

          {/* Time range - compact grid */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium mb-1.5 text-zinc-700 dark:text-zinc-300">Start Time</label>
              <input
                type="datetime-local"
                value={formData.startsAt}
                onChange={(e) => setFormData({ ...formData, startsAt: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 focus:outline-none focus:ring-2 focus:ring-red-500"
              />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1.5 text-zinc-700 dark:text-zinc-300">End Time</label>
              <input
                type="datetime-local"
                value={formData.endsAt}
                onChange={(e) => setFormData({ ...formData, endsAt: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 focus:outline-none focus:ring-2 focus:ring-red-500"
              />
            </div>
          </div>
          <p className="text-xs text-zinc-500 -mt-1.5">🕐 Times in Africa/Nairobi (EAT, UTC+3)</p>

          {/* Notes - compact */}
          <div>
            <label className="block text-sm font-medium mb-1.5 text-zinc-700 dark:text-zinc-300">Notes (optional)</label>
            <textarea
              value={formData.notes}
              onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
              rows={2}
              placeholder="Add any notes..."
              className="w-full px-3 py-2 text-sm rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 focus:outline-none focus:ring-2 focus:ring-red-500 resize-none"
            />
          </div>
        </div>
      ) : (
        preview && (
          <div className="space-y-3">
            {/* Preview - compact */}
            <div className="p-3 bg-zinc-50 dark:bg-zinc-800/50 rounded-lg border border-zinc-200 dark:border-zinc-700">
              <h3 className="font-semibold mb-2.5 text-sm text-zinc-900 dark:text-white">Assignment Summary</h3>
              
              <div className="space-y-1.5 text-sm">
                <div className="flex justify-between">
                  <span className="text-zinc-600 dark:text-zinc-400">Guard</span>
                  <span className="font-medium text-zinc-900 dark:text-white">{selectedGuard?.name}</span>
                </div>
                
                <div className="flex justify-between">
                  <span className="text-zinc-600 dark:text-zinc-400">Mode</span>
                  <span className="font-medium text-zinc-900 dark:text-white">
                    {preview.mode === 'FREE' ? 'Free Patrol' : 'Scheduled'}
                  </span>
                </div>
                
                <div className="flex justify-between">
                  <span className="text-zinc-600 dark:text-zinc-400">Duration</span>
                  <span className="text-zinc-900 dark:text-white">{preview.shift.durationHours}h</span>
                </div>
                
                <div className="flex justify-between">
                  <span className="text-zinc-600 dark:text-zinc-400">Slots</span>
                  <span className="font-medium text-zinc-900 dark:text-white">{preview.rounds.count}</span>
                </div>
                
                <div className="flex justify-between">
                  <span className="text-zinc-600 dark:text-zinc-400">Checkpoints/slot</span>
                  <span className="text-zinc-900 dark:text-white">{preview.rounds.checkpointsPerRound}</span>
                </div>
                
                <div className="flex justify-between border-t border-zinc-200 dark:border-zinc-700 pt-1.5 mt-1.5">
                  <span className="text-zinc-700 dark:text-zinc-300 font-medium">Total scans</span>
                  <span className="font-semibold text-base text-red-600 dark:text-red-500">{preview.rounds.totalScansRequired}</span>
                </div>
              </div>

              {/* Warnings - compact */}
              {preview.warnings && preview.warnings.length > 0 && (
                <div className="mt-2.5 p-2 bg-amber-50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-900/50 rounded">
                  <div className="font-medium text-xs mb-1 text-amber-900 dark:text-amber-400">⚠️ Warnings</div>
                  {preview.warnings.map((warning, idx) => (
                    <div key={idx} className="text-xs text-amber-800 dark:text-amber-500">• {warning}</div>
                  ))}
                </div>
              )}

              {/* Schedule info - compact */}
              {preview.scheduleSnapshot && (
                <div className="mt-2.5 p-2 bg-white dark:bg-zinc-900/50 border border-zinc-200 dark:border-zinc-700 rounded text-xs">
                  <div className="font-medium mb-0.5 text-zinc-700 dark:text-zinc-300">Schedule</div>
                  <div className="text-zinc-600 dark:text-zinc-400">
                    {preview.scheduleSnapshot.startTime}–{preview.scheduleSnapshot.endTime} 
                    {' '}• Every {preview.scheduleSnapshot.frequencyMinutes}min
                    {' '}• Grace {preview.scheduleSnapshot.graceMinutes}min
                  </div>
                </div>
              )}
            </div>
          </div>
        )
      )}
    </Modal>
  )
}
