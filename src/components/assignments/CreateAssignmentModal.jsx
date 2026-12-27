import { useState } from 'react'
import { toast } from 'react-hot-toast'
import api from '../../api/axios'
import { getToken } from '../../auth/authStore'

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

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4 overflow-y-auto">
      <div className="bg-[color:var(--panel)] rounded-lg p-6 max-w-2xl w-full my-8">
        <h2 className="text-xl font-semibold mb-4">Create Assignment</h2>

        {step === 1 && (
          <>
            {/* Guard selection */}
            <div className="mb-4">
              <label className="block text-sm font-medium mb-2">Guard</label>
              <select
                value={formData.guardId}
                onChange={(e) => setFormData({ ...formData, guardId: e.target.value })}
                disabled={!!preSelectedGuardId}
                className="w-full px-3 py-2 rounded border border-[color:var(--border)] bg-[color:var(--bg-muted)] disabled:opacity-60 disabled:cursor-not-allowed"
              >
                <option value="">Select guard...</option>
                {guards
                  .filter(g => g.isActive !== false)
                  .map(g => (
                    <option key={g.id} value={g.id}>{g.name}</option>
                  ))}
              </select>
              {preSelectedGuardId && (
                <p className="text-xs text-[color:var(--text-secondary)] mt-1">
                  Creating assignment for selected guard
                </p>
              )}
              
              {/* Show warning if guard already assigned */}
              {guardConflict && (
                <div className="mt-2 p-3 bg-amber-50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-900/50 rounded-lg flex items-start gap-2">
                  <svg className="w-5 h-5 text-amber-600 dark:text-amber-500 flex-shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                  </svg>
                  <div className="flex-1">
                    <p className="text-sm font-medium text-amber-800 dark:text-amber-400">
                      Guard already has an assignment
                    </p>
                    <p className="text-xs text-amber-700 dark:text-amber-500 mt-1">
                      This guard has an existing {guardConflict.status === 'in_progress' ? 'active' : 'upcoming'} assignment
                      {guardConflict.startsAt && (
                        <span> starting {new Date(guardConflict.startsAt).toLocaleDateString('en-US', { 
                          month: 'short', 
                          day: 'numeric',
                          hour: 'numeric',
                          minute: '2-digit'
                        })}</span>
                      )}. 
                      {' '}You cannot create overlapping assignments. Please edit the existing assignment or choose a different guard.
                    </p>
                  </div>
                </div>
              )}
            </div>

            {/* Checkpoints selection */}
            <div className="mb-4">
              <label className="block text-sm font-medium mb-2">
                Checkpoints ({formData.checkpointIds.length} selected)
              </label>
              <div className="border border-[color:var(--border)] rounded max-h-48 overflow-y-auto p-2">
                {checkpoints.length === 0 ? (
                  <p className="text-sm text-[color:var(--text-muted)] p-2">No checkpoints available</p>
                ) : (
                  checkpoints.map(cp => (
                    <label key={cp.id} className="flex items-center gap-2 p-2 hover:bg-[color:var(--bg-muted)] rounded cursor-pointer">
                      <input
                        type="checkbox"
                        checked={formData.checkpointIds.includes(cp.id)}
                        onChange={() => handleCheckpointToggle(cp.id)}
                        className="rounded"
                      />
                      <span className="text-sm">{cp.name}</span>
                      {cp.location && (
                        <span className="text-xs text-[color:var(--text-muted)]">({cp.location})</span>
                      )}
                    </label>
                  ))
                )}
              </div>
            </div>

            {/* Time range */}
            <div className="grid grid-cols-2 gap-4 mb-4">
              <div>
                <label className="block text-sm font-medium mb-2">Start Time</label>
                <input
                  type="datetime-local"
                  value={formData.startsAt}
                  onChange={(e) => setFormData({ ...formData, startsAt: e.target.value })}
                  className="w-full px-3 py-2 rounded border border-[color:var(--border)] bg-[color:var(--bg-muted)]"
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-2">End Time</label>
                <input
                  type="datetime-local"
                  value={formData.endsAt}
                  onChange={(e) => setFormData({ ...formData, endsAt: e.target.value })}
                  className="w-full px-3 py-2 rounded border border-[color:var(--border)] bg-[color:var(--bg-muted)]"
                />
              </div>
            </div>
            <p className="text-xs text-[color:var(--text-muted)] mb-4">
              🕐 Times are in Africa/Nairobi timezone (EAT, UTC+3)
            </p>

            {/* Notes */}
            <div className="mb-4">
              <label className="block text-sm font-medium mb-2">Notes (optional)</label>
              <textarea
                value={formData.notes}
                onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                rows={3}
                placeholder="Add any notes about this assignment..."
                className="w-full px-3 py-2 rounded border border-[color:var(--border)] bg-[color:var(--bg-muted)]"
              />
            </div>

            {/* Actions */}
            <div className="flex gap-2 justify-end">
              <button
                onClick={onClose}
                className="ui-btn ui-btn-secondary"
              >
                Cancel
              </button>
              <button
                onClick={handlePreview}
                disabled={loading}
                className="ui-btn ui-btn-primary disabled:opacity-50"
              >
                {loading ? 'Loading...' : 'Preview'}
              </button>
            </div>
          </>
        )}

        {step === 2 && preview && (
          <>
            {/* Preview */}
            <div className="mb-4 p-4 bg-[color:var(--bg-muted)] rounded border border-[color:var(--border)]">
              <h3 className="font-semibold mb-3 text-base">Assignment Preview</h3>
              
              <div className="space-y-2.5 text-sm">
                <div className="grid grid-cols-2 gap-2">
                  <span className="text-[color:var(--text-muted)]">Guard</span>
                  <span className="font-medium text-right">{selectedGuard?.name}</span>
                </div>
                
                <div className="grid grid-cols-2 gap-2">
                  <span className="text-[color:var(--text-muted)]">Mode</span>
                  <span className="font-medium text-right">
                    {preview.mode === 'FREE' ? 'Free Patrol' : 'Scheduled'}
                  </span>
                </div>
                
                <div className="grid grid-cols-2 gap-2">
                  <span className="text-[color:var(--text-muted)]">Duration</span>
                  <span className="text-right">{preview.shift.durationHours} hours</span>
                </div>
                
                <div className="grid grid-cols-2 gap-2">
                  <span className="text-[color:var(--text-muted)]">Rounds</span>
                  <span className="font-medium text-right">{preview.rounds.count}</span>
                </div>
                
                <div className="grid grid-cols-2 gap-2">
                  <span className="text-[color:var(--text-muted)]">Checkpoints/round</span>
                  <span className="text-right">{preview.rounds.checkpointsPerRound}</span>
                </div>
                
                <div className="grid grid-cols-2 gap-2 border-t border-[color:var(--border)] pt-2.5 mt-2">
                  <span className="text-[color:var(--text-muted)] font-medium">Total scans</span>
                  <span className="font-semibold text-lg text-right">{preview.rounds.totalScansRequired}</span>
                </div>
              </div>

              {/* Warnings */}
              {preview.warnings && preview.warnings.length > 0 && (
                <div className="mt-3 p-3 bg-[color:var(--warning-soft)] border border-[color:var(--warning)]/30 rounded">
                  <div className="font-medium text-sm mb-1">⚠️ Warnings:</div>
                  {preview.warnings.map((warning, idx) => (
                    <div key={idx} className="text-xs text-[color:var(--text-muted)]">
                      • {warning}
                    </div>
                  ))}
                </div>
              )}

              {/* Schedule info */}
              {preview.scheduleSnapshot && (
                <div className="mt-3 p-3 bg-[color:var(--panel)] border border-[color:var(--border)] rounded text-xs">
                  <div className="font-medium mb-1">Schedule:</div>
                  <div className="text-[color:var(--text-muted)]">
                    {preview.scheduleSnapshot.startTime} - {preview.scheduleSnapshot.endTime}
                    {' '}• Every {preview.scheduleSnapshot.frequencyMinutes} min
                    {' '}• Grace: {preview.scheduleSnapshot.graceMinutes} min
                  </div>
                </div>
              )}
            </div>

            {/* Actions */}
            <div className="flex gap-2 justify-end">
              <button
                onClick={() => setStep(1)}
                className="ui-btn ui-btn-secondary"
              >
                Back
              </button>
              <button
                onClick={handleCreate}
                disabled={loading}
                className="ui-btn ui-btn-primary disabled:opacity-50"
              >
                {loading ? 'Creating...' : 'Create Assignment'}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
