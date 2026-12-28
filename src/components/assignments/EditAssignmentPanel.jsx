import { useState, useEffect } from 'react'
import { toast } from 'react-hot-toast'
import { IconAlertTriangle } from '@tabler/icons-react'
import api from '../../api/axios'
import { getToken } from '../../auth/authStore'
import { formatForDateTimeLocal, calculateDuration } from '../../utils/timezone'
import Modal from '../ui/Modal'

export default function EditAssignmentPanel({ assignment, guards, checkpoints, onClose, onSave }) {
  const [loading, setLoading] = useState(false)
  const [formData, setFormData] = useState({
    guardId: assignment.guardId,
    startsAt: formatForDateTimeLocal(assignment.startsAt),
    endsAt: formatForDateTimeLocal(assignment.endsAt),
    checkpointIds: [],
    notes: assignment.notes || ''
  })
  const [warnings, setWarnings] = useState([])
  const [errors, setErrors] = useState({})

  // Load checkpoint IDs
  useEffect(() => {
    loadAssignmentCheckpoints()
  }, [assignment.id])

  async function loadAssignmentCheckpoints() {
    try {
      const token = getToken()
      const res = await api.get(`/assignments/${assignment.id}/rounds`, {
        headers: { Authorization: `Bearer ${token}` }
      })
      
      // Extract checkpoint IDs from first round
      if (res.data.rounds && res.data.rounds.length > 0) {
        const firstRound = res.data.rounds[0]
        if (firstRound.checkpoints) {
          const ids = firstRound.checkpoints.map(cp => String(cp.checkpointId))
          setFormData(prev => ({ ...prev, checkpointIds: ids }))
        }
      }
    } catch (err) {
      console.error('Failed to load checkpoints:', err)
    }
  }

  // Determine what can be edited based on status
  const canEditGuard = assignment.status === 'upcoming'
  const canEditStartTime = assignment.status === 'upcoming'
  const canEditEndTime = ['upcoming', 'in_progress'].includes(assignment.status)
  const canEditCheckpoints = ['upcoming', 'in_progress'].includes(assignment.status)
  const canEditNotes = true // Always

  // Validate duration whenever times change
  useEffect(() => {
    if (formData.startsAt && formData.endsAt) {
      const start = new Date(formData.startsAt)
      const end = new Date(formData.endsAt)
      
      const duration = calculateDuration(start, end)
      const newWarnings = []
      const newErrors = {}
      
      // Show warning for long shifts but don't block
      if (duration.hours > 24) {
        newWarnings.push(`This shift lasts ${duration.text}. Check the end date.`)
      } else if (duration.days >= 1) {
        newWarnings.push(`This shift lasts ${duration.text}. Check the end date.`)
      }
      
      if (end <= start) {
        newErrors.endsAt = 'End time must be after start time'
      }
      
      setWarnings(newWarnings)
      setErrors(newErrors)
    }
  }, [formData.startsAt, formData.endsAt])

  function handleCheckpointToggle(checkpointId) {
    setFormData(prev => {
      const ids = prev.checkpointIds
      const isSelected = ids.includes(String(checkpointId))
      
      if (isSelected) {
        return { ...prev, checkpointIds: ids.filter(id => id !== String(checkpointId)) }
      } else {
        return { ...prev, checkpointIds: [...ids, String(checkpointId)] }
      }
    })
  }

  async function handleSave() {
    if (loading) return
    
    // Validate
    if (canEditCheckpoints && formData.checkpointIds.length === 0) {
      toast.error('At least one checkpoint is required')
      return
    }
    
    if (errors.endsAt) {
      toast.error(errors.endsAt)
      return
    }
    
    setLoading(true)
    
    try {
      const token = getToken()
      
      // Build update payload based on what changed
      const updates = {}
      
      if (canEditGuard && formData.guardId !== assignment.guardId) {
        updates.guardId = formData.guardId
      }
      
      if (canEditStartTime && formData.startsAt) {
        // Convert to ISO string
        updates.startsAt = new Date(formData.startsAt).toISOString()
      }
      
      if (canEditEndTime && formData.endsAt) {
        updates.endsAt = new Date(formData.endsAt).toISOString()
      }
      
      if (canEditCheckpoints) {
        // Only include if checkpoints actually changed
        const oldCheckpointIds = assignment.checkpoints?.map(cp => String(cp)) || []
        const newCheckpointIds = formData.checkpointIds.map(id => String(id))
        
        // Sort and compare
        const oldSorted = [...oldCheckpointIds].sort().join(',')
        const newSorted = [...newCheckpointIds].sort().join(',')
        
        if (oldSorted !== newSorted) {
          updates.checkpointIds = newCheckpointIds
        }
      }
      
      if (formData.notes !== assignment.notes) {
        updates.notes = formData.notes
      }
      
      // Check if anything changed
      if (Object.keys(updates).length === 0) {
        toast.error('No changes detected')
        return
      }
      
      const res = await api.patch(`/assignments/${assignment.id}`, updates, {
        headers: { Authorization: `Bearer ${token}` }
      })
      
      // Show success message
      let message = 'Assignment updated'
      if (res.data.rebuiltRounds) {
        const { created, deleted, updated } = res.data.rebuiltRounds
        if (created > 0 || deleted > 0 || updated > 0) {
          message += `. Rounds: ${created} created, ${updated} updated, ${deleted} deleted`
        }
      }
      
      toast.success(message)
      
      onSave(res.data.assignment)
      onClose()
    } catch (err) {
      console.error('Failed to update assignment:', err)
      const errorMessage = err.response?.data?.error || 'Failed to update assignment'
      toast.error(errorMessage)
      
      // Show conflicting assignment info if available
      if (err.response?.data?.conflictingAssignment) {
        const conflict = err.response.data.conflictingAssignment
        const startTime = new Date(conflict.startsAt).toLocaleString('en-US', { 
          timeZone: 'Africa/Nairobi',
          month: 'short',
          day: 'numeric',
          hour: 'numeric',
          minute: '2-digit',
          hour12: true
        })
        const endTime = new Date(conflict.endsAt).toLocaleString('en-US', { 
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

  const guard = guards.find(g => g.id === assignment.guardId)
  const guardName = guard?.name || 'Unknown Guard'
  
  // Check if there are unsaved changes
  const hasUnsavedChanges = 
    (canEditGuard && formData.guardId !== assignment.guardId) ||
    (canEditStartTime && formData.startsAt !== formatForDateTimeLocal(assignment.startsAt)) ||
    (canEditEndTime && formData.endsAt !== formatForDateTimeLocal(assignment.endsAt)) ||
    formData.notes !== (assignment.notes || '')

  return (
    <Modal
      isOpen={true}
      onClose={onClose}
      title="Edit Assignment"
      variant="panel"
      size="md"
      hasUnsavedChanges={hasUnsavedChanges}
      primaryAction={{
        label: 'Save changes',
        onClick: handleSave,
        loading: loading,
        disabled: (canEditCheckpoints && formData.checkpointIds.length === 0) || !!errors.endsAt,
        variant: 'primary'
      }}
      secondaryAction={{
        label: 'Discard',
        onClick: onClose,
        disabled: loading
      }}
    >
      <div className="space-y-3">
        {/* Guard info */}
        <div>
          <p className="text-sm text-zinc-600 dark:text-zinc-400 mb-1.5">Guard</p>
          {canEditGuard ? (
            <select
              value={formData.guardId}
              onChange={(e) => setFormData(prev => ({ ...prev, guardId: Number(e.target.value) }))}
              className="w-full px-3 py-2 bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 rounded-lg text-zinc-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-red-600"
            >
              {guards.map(g => (
                <option key={g.id} value={g.id}>{g.name}</option>
              ))}
            </select>
          ) : (
            <p className="text-base font-medium text-zinc-900 dark:text-white">
              {guardName}
              {assignment.status === 'in_progress' && (
                <span className="ml-2 text-xs text-zinc-500">• started {new Date(assignment.startsAt).toLocaleDateString()}</span>
              )}
            </p>
          )}
        </div>

        {/* Start time */}
        {canEditStartTime && (
          <div>
            <label className="block text-sm text-zinc-600 dark:text-zinc-400 mb-1.5">
              Starts
            </label>
            <input
              type="datetime-local"
              value={formData.startsAt}
              onChange={(e) => setFormData(prev => ({ ...prev, startsAt: e.target.value }))}
              className="w-full px-3 py-2 bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 rounded-lg text-zinc-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-red-600"
            />
          </div>
        )}

        {/* End time */}
        {canEditEndTime && (
          <div>
            <label className="block text-sm text-zinc-600 dark:text-zinc-400 mb-1.5">
              Ends
            </label>
            <input
              type="datetime-local"
              value={formData.endsAt}
              onChange={(e) => setFormData(prev => ({ ...prev, endsAt: e.target.value }))}
              className={`w-full px-3 py-2 bg-white dark:bg-zinc-950 border rounded-lg text-zinc-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-red-600 ${
                errors.endsAt ? 'border-red-500' : 'border-zinc-300 dark:border-zinc-700'
              }`}
            />
            {errors.endsAt && (
              <p className="text-xs text-red-500 mt-1">{errors.endsAt}</p>
            )}
          </div>
        )}

        {/* Duration warning */}
        {warnings.length > 0 && (
          <div className="bg-amber-50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-900 rounded-lg p-2.5 flex items-start gap-2">
            <IconAlertTriangle size={16} className="text-amber-600 dark:text-amber-500 flex-shrink-0 mt-0.5" />
            <div className="flex-1">
              {warnings.map((warning, idx) => (
                <p key={idx} className="text-xs text-amber-700 dark:text-amber-400">{warning}</p>
              ))}
            </div>
          </div>
        )}

        {/* Checkpoints */}
        {canEditCheckpoints && (
          <div>
            <label className="block text-sm text-zinc-600 dark:text-zinc-400 mb-1.5">
              Checkpoints
            </label>
            <div className="space-y-1 max-h-48 overflow-y-auto border border-zinc-200 dark:border-zinc-800 rounded-lg p-2">
              {checkpoints.map(cp => (
                <label
                  key={cp.id}
                  className="flex items-center gap-2 p-1.5 hover:bg-zinc-50 dark:hover:bg-zinc-800 rounded cursor-pointer transition"
                >
                  <input
                    type="checkbox"
                    checked={formData.checkpointIds.includes(String(cp.id))}
                    onChange={() => handleCheckpointToggle(cp.id)}
                    className="w-4 h-4 text-red-600 focus:ring-2 focus:ring-red-600 rounded border-zinc-300 dark:border-zinc-700 flex-shrink-0"
                  />
                  <span className="text-sm text-zinc-900 dark:text-white">{cp.name}</span>
                </label>
              ))}
            </div>
            {formData.checkpointIds.length === 0 && (
              <p className="text-xs text-red-500 mt-1">At least one checkpoint is required</p>
            )}
          </div>
        )}

        {/* Notes */}
        <div>
          <label className="block text-sm text-zinc-600 dark:text-zinc-400 mb-1.5">
            Notes
          </label>
          <textarea
            value={formData.notes}
            onChange={(e) => setFormData(prev => ({ ...prev, notes: e.target.value }))}
            disabled={!canEditNotes}
            rows={2}
            className="w-full px-3 py-2 bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 rounded-lg text-zinc-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-red-600 resize-none text-sm"
            placeholder="Add notes about this assignment..."
          />
        </div>

        {/* Guard change message */}
        {!canEditGuard && assignment.status === 'in_progress' && (
          <div className="bg-blue-50 dark:bg-blue-950/20 border border-blue-200 dark:border-blue-900 rounded-lg p-2.5">
            <p className="text-xs text-blue-700 dark:text-blue-400">
              To change the guard, use <strong>Reassign</strong>, so earlier scans stay with {guardName}.
            </p>
          </div>
        )}
      </div>
    </Modal>
  )
}
