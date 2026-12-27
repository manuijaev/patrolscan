import { useState, useEffect } from 'react'
import { toast } from 'react-hot-toast'
import { IconX, IconAlertTriangle } from '@tabler/icons-react'
import api from '../../api/axios'
import { getToken } from '../../auth/authStore'
import { formatForDateTimeLocal, calculateDuration } from '../../utils/timezone'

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

  return (
    <>
      {/* Mobile: Full screen overlay */}
      <div className="fixed inset-0 bg-black/50 z-50 md:hidden" onClick={onClose}>
        <div className="bg-[color:var(--panel)] h-full overflow-y-auto" onClick={(e) => e.stopPropagation()}>
          <EditPanelContent
            assignment={assignment}
            guardName={guardName}
            guards={guards}
            checkpoints={checkpoints}
            formData={formData}
            setFormData={setFormData}
            warnings={warnings}
            errors={errors}
            canEditGuard={canEditGuard}
            canEditStartTime={canEditStartTime}
            canEditEndTime={canEditEndTime}
            canEditCheckpoints={canEditCheckpoints}
            canEditNotes={canEditNotes}
            handleCheckpointToggle={handleCheckpointToggle}
            handleSave={handleSave}
            onClose={onClose}
            loading={loading}
          />
        </div>
      </div>

      {/* Desktop: Side panel */}
      <div className="hidden md:block fixed inset-0 bg-black/30 z-50" onClick={onClose}>
        <div
          className="absolute right-0 top-0 bottom-0 w-[400px] bg-[color:var(--panel)] border-l border-[color:var(--border)] shadow-xl overflow-y-auto"
          onClick={(e) => e.stopPropagation()}
        >
          <EditPanelContent
            assignment={assignment}
            guardName={guardName}
            guards={guards}
            checkpoints={checkpoints}
            formData={formData}
            setFormData={setFormData}
            warnings={warnings}
            errors={errors}
            canEditGuard={canEditGuard}
            canEditStartTime={canEditStartTime}
            canEditEndTime={canEditEndTime}
            canEditCheckpoints={canEditCheckpoints}
            canEditNotes={canEditNotes}
            handleCheckpointToggle={handleCheckpointToggle}
            handleSave={handleSave}
            onClose={onClose}
            loading={loading}
          />
        </div>
      </div>
    </>
  )
}

function EditPanelContent({
  assignment,
  guardName,
  guards,
  checkpoints,
  formData,
  setFormData,
  warnings,
  errors,
  canEditGuard,
  canEditStartTime,
  canEditEndTime,
  canEditCheckpoints,
  canEditNotes,
  handleCheckpointToggle,
  handleSave,
  onClose,
  loading
}) {
  return (
    <div className="flex flex-col h-full">
      {/* Header */}
      <div className="flex items-center justify-between p-4 border-b border-[color:var(--border)]">
        <h2 className="text-lg font-semibold text-[color:var(--text)]">Edit Assignment</h2>
        <button
          onClick={onClose}
          className="p-2 hover:bg-[color:var(--hover)] rounded-lg transition"
        >
          <IconX size={20} />
        </button>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {/* Guard info */}
        <div>
          <p className="text-sm text-[color:var(--text-secondary)] mb-1">Guard</p>
          {canEditGuard ? (
            <select
              value={formData.guardId}
              onChange={(e) => setFormData(prev => ({ ...prev, guardId: Number(e.target.value) }))}
              className="w-full px-3 py-2 bg-[color:var(--surface)] border border-[color:var(--border)] rounded-lg text-[color:var(--text)] focus:outline-none focus:ring-2 focus:ring-[color:var(--primary)]"
            >
              {guards.map(g => (
                <option key={g.id} value={g.id}>{g.name}</option>
              ))}
            </select>
          ) : (
            <p className="text-base font-medium text-[color:var(--text)]">
              {guardName}
              {assignment.status === 'in_progress' && (
                <span className="ml-2 text-xs text-[color:var(--text-secondary)]]">• started {new Date(assignment.startsAt).toLocaleDateString()}</span>
              )}
            </p>
          )}
        </div>

        {/* Start time */}
        {canEditStartTime ? (
          <div>
            <label className="block text-sm text-[color:var(--text-secondary)] mb-1">
              Starts
            </label>
            <input
              type="datetime-local"
              value={formData.startsAt}
              onChange={(e) => setFormData(prev => ({ ...prev, startsAt: e.target.value }))}
              className="w-full px-3 py-2 bg-[color:var(--surface)] border border-[color:var(--border)] rounded-lg text-[color:var(--text)] focus:outline-none focus:ring-2 focus:ring-[color:var(--primary)]"
            />
          </div>
        ) : null}

        {/* End time */}
        {canEditEndTime ? (
          <div>
            <label className="block text-sm text-[color:var(--text-secondary)] mb-1">
              Ends
            </label>
            <input
              type="datetime-local"
              value={formData.endsAt}
              onChange={(e) => setFormData(prev => ({ ...prev, endsAt: e.target.value }))}
              className={`w-full px-3 py-2 bg-[color:var(--surface)] border rounded-lg text-[color:var(--text)] focus:outline-none focus:ring-2 focus:ring-[color:var(--primary)] ${
                errors.endsAt ? 'border-red-500' : 'border-[color:var(--border)]'
              }`}
            />
            {errors.endsAt && (
              <p className="text-xs text-red-500 mt-1">{errors.endsAt}</p>
            )}
          </div>
        ) : null}

        {/* Duration warning */}
        {warnings.length > 0 && (
          <div className="bg-amber-500/10 border border-amber-500/30 rounded-lg p-3 flex items-start gap-2">
            <IconAlertTriangle size={18} className="text-amber-500 flex-shrink-0 mt-0.5" />
            <div className="flex-1">
              {warnings.map((warning, idx) => (
                <p key={idx} className="text-sm text-amber-600 dark:text-amber-400">{warning}</p>
              ))}
            </div>
          </div>
        )}

        {/* Checkpoints */}
        {canEditCheckpoints && (
          <div>
            <label className="block text-sm text-[color:var(--text-secondary)] mb-2">
              Checkpoints
            </label>
            <div className="space-y-2">
              {checkpoints.map(cp => (
                <label
                  key={cp.id}
                  className="flex items-center gap-2 p-2 hover:bg-[color:var(--hover)] rounded-lg cursor-pointer transition"
                >
                  <input
                    type="checkbox"
                    checked={formData.checkpointIds.includes(String(cp.id))}
                    onChange={() => handleCheckpointToggle(cp.id)}
                    className="w-4 h-4 text-[color:var(--primary)] focus:ring-2 focus:ring-[color:var(--primary)] rounded"
                  />
                  <span className="text-sm text-[color:var(--text)]">{cp.name}</span>
                </label>
              ))}
            </div>
            {formData.checkpointIds.length === 0 && (
              <p className="text-xs text-red-500 mt-2">At least one checkpoint is required</p>
            )}
          </div>
        )}

        {/* Notes */}
        <div>
          <label className="block text-sm text-[color:var(--text-secondary)] mb-1">
            Notes
          </label>
          <textarea
            value={formData.notes}
            onChange={(e) => setFormData(prev => ({ ...prev, notes: e.target.value }))}
            disabled={!canEditNotes}
            rows={4}
            className="w-full px-3 py-2 bg-[color:var(--surface)] border border-[color:var(--border)] rounded-lg text-[color:var(--text)] focus:outline-none focus:ring-2 focus:ring-[color:var(--primary)] resize-none"
            placeholder="Add notes about this assignment..."
          />
        </div>

        {/* Guard change message */}
        {!canEditGuard && assignment.status === 'in_progress' && (
          <div className="bg-blue-500/10 border border-blue-500/30 rounded-lg p-3">
            <p className="text-sm text-blue-600 dark:text-blue-400">
              To change the guard, use <strong>Reassign</strong>, so earlier scans stay with {guardName}.
            </p>
          </div>
        )}
      </div>

      {/* Footer */}
      <div className="border-t border-[color:var(--border)] p-4 flex gap-3">
        <button
          onClick={onClose}
          disabled={loading}
          className="flex-1 px-4 py-2 border border-[color:var(--border)] rounded-lg text-[color:var(--text)] hover:bg-[color:var(--hover)] transition disabled:opacity-50"
        >
          Discard
        </button>
        <button
          onClick={handleSave}
          disabled={loading || (canEditCheckpoints && formData.checkpointIds.length === 0) || !!errors.endsAt}
          className="flex-1 px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {loading ? 'Saving...' : 'Save changes'}
        </button>
      </div>
    </div>
  )
}
