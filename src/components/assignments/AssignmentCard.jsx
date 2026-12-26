import { useState } from 'react'
import StatusBadge from '../ui/StatusBadge'

export default function AssignmentCard({ 
  assignment, 
  guards, 
  checkpoints, 
  mode,
  onCancel, 
  onReassign, 
  onRefresh 
}) {
  const [showMenu, setShowMenu] = useState(false)
  const [showCancelDialog, setShowCancelDialog] = useState(false)
  const [showReassignDialog, setShowReassignDialog] = useState(false)
  const [cancelReason, setCancelReason] = useState('')
  const [newGuardId, setNewGuardId] = useState('')
  const [reassignNotes, setReassignNotes] = useState('')

  const guard = guards.find(g => g.id === assignment.guardId)
  const guardName = guard?.name || assignment.guardName || 'Unknown Guard'

  const startDate = new Date(assignment.startsAt)
  const endDate = new Date(assignment.endsAt)
  const now = new Date()

  const isInProgress = assignment.status === 'in_progress'
  const isUpcoming = assignment.status === 'upcoming'
  const isCompleted = assignment.status === 'completed'
  const isCancelled = assignment.status === 'cancelled'

  const progress = assignment.progress || { completed: 0, total: 0, percentage: 0 }

  function getStatusColor() {
    switch (assignment.status) {
      case 'in_progress': return 'bg-blue-500'
      case 'completed': return 'bg-green-500'
      case 'partial': return 'bg-yellow-500'
      case 'missed': return 'bg-red-500'
      case 'cancelled': return 'bg-gray-400'
      default: return 'bg-gray-300'
    }
  }

  function formatTime(date) {
    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  }

  function formatDate(date) {
    return date.toLocaleDateString([], { month: 'short', day: 'numeric' })
  }

  async function handleCancelSubmit() {
    await onCancel(assignment.id, cancelReason)
    setShowCancelDialog(false)
    setCancelReason('')
  }

  async function handleReassignSubmit() {
    if (!newGuardId) return
    await onReassign(assignment.id, Number(newGuardId), reassignNotes)
    setShowReassignDialog(false)
    setNewGuardId('')
    setReassignNotes('')
  }

  return (
    <>
      <div className="relative bg-[color:var(--panel)] border border-[color:var(--border)] rounded-lg p-4 hover:shadow-md transition">
        {/* Status indicator */}
        <div className="flex items-start justify-between mb-3">
          <div className="flex items-center gap-2">
            <div className={`w-2 h-2 rounded-full ${getStatusColor()}`} />
            <StatusBadge>{assignment.status}</StatusBadge>
          </div>
          
          {/* Menu button */}
          {!isCancelled && !isCompleted && (
            <div className="relative">
              <button
                onClick={() => setShowMenu(!showMenu)}
                className="text-[color:var(--text-muted)] hover:text-[color:var(--text)] p-1"
              >
                <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 20 20">
                  <path d="M10 6a2 2 0 110-4 2 2 0 010 4zM10 12a2 2 0 110-4 2 2 0 010 4zM10 18a2 2 0 110-4 2 2 0 010 4z" />
                </svg>
              </button>
              
              {showMenu && (
                <div className="absolute right-0 mt-1 w-40 bg-[color:var(--panel)] border border-[color:var(--border)] rounded shadow-lg z-10">
                  <button
                    onClick={() => {
                      setShowMenu(false)
                      onRefresh()
                    }}
                    className="w-full text-left px-4 py-2 text-sm hover:bg-[color:var(--bg-muted)]"
                  >
                    Refresh
                  </button>
                  {isInProgress && (
                    <button
                      onClick={() => {
                        setShowMenu(false)
                        setShowReassignDialog(true)
                      }}
                      className="w-full text-left px-4 py-2 text-sm hover:bg-[color:var(--bg-muted)]"
                    >
                      Reassign
                    </button>
                  )}
                  <button
                    onClick={() => {
                      setShowMenu(false)
                      setShowCancelDialog(true)
                    }}
                    className="w-full text-left px-4 py-2 text-sm text-[color:var(--danger)] hover:bg-[color:var(--danger-soft)]"
                  >
                    Cancel
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Guard name */}
        <h3 className="text-lg font-semibold mb-2">{guardName}</h3>

        {/* Time */}
        <div className="text-sm text-[color:var(--text-muted)] mb-3">
          <div>{formatDate(startDate)} • {formatTime(startDate)} - {formatTime(endDate)}</div>
          <div className="text-xs mt-1">
            {Math.round((endDate - startDate) / (1000 * 60 * 60) * 10) / 10} hours
          </div>
        </div>

        {/* Progress */}
        <div className="mb-3">
          <div className="flex items-center justify-between text-sm mb-1">
            <span className="text-[color:var(--text-muted)]">Progress</span>
            <span className="font-medium">{progress.completed}/{progress.total}</span>
          </div>
          <div className="w-full bg-[color:var(--bg-muted)] rounded-full h-2">
            <div
              className={`h-2 rounded-full transition-all ${getStatusColor()}`}
              style={{ width: `${progress.percentage}%` }}
            />
          </div>
          <div className="text-xs text-[color:var(--text-muted)] mt-1">
            {progress.percentage}% complete
          </div>
        </div>

        {/* Checkpoints */}
        <div className="text-xs text-[color:var(--text-muted)]">
          {assignment.checkpoints?.length || 0} checkpoint{assignment.checkpoints?.length === 1 ? '' : 's'}
          {mode === 'SCHEDULED' && assignment.roundCount && (
            <span> • {assignment.roundCount} rounds</span>
          )}
        </div>

        {/* Notes */}
        {assignment.notes && (
          <div className="mt-2 text-xs text-[color:var(--text-muted)] italic border-t border-[color:var(--border)] pt-2">
            {assignment.notes}
          </div>
        )}

        {/* Cancelled reason */}
        {assignment.cancelledReason && (
          <div className="mt-2 text-xs text-[color:var(--danger)] border-t border-[color:var(--border)] pt-2">
            Cancelled: {assignment.cancelledReason}
          </div>
        )}
      </div>

      {/* Cancel dialog */}
      {showCancelDialog && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-[color:var(--panel)] rounded-lg p-6 max-w-md w-full">
            <h3 className="text-lg font-semibold mb-4">Cancel Assignment</h3>
            <p className="text-sm text-[color:var(--text-muted)] mb-4">
              Cancel assignment for {guardName}? This will stop all future rounds.
            </p>
            <input
              type="text"
              placeholder="Reason (optional)"
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
              className="w-full px-3 py-2 rounded border border-[color:var(--border)] bg-[color:var(--bg-muted)] mb-4"
            />
            <div className="flex gap-2 justify-end">
              <button
                onClick={() => setShowCancelDialog(false)}
                className="ui-btn ui-btn-secondary"
              >
                Keep Assignment
              </button>
              <button
                onClick={handleCancelSubmit}
                className="ui-btn bg-[color:var(--danger)] hover:bg-red-700 text-white"
              >
                Cancel Assignment
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Reassign dialog */}
      {showReassignDialog && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-[color:var(--panel)] rounded-lg p-6 max-w-md w-full">
            <h3 className="text-lg font-semibold mb-4">Reassign to Another Guard</h3>
            <p className="text-sm text-[color:var(--text-muted)] mb-4">
              Transfer this assignment to a different guard. Completed work stays with {guardName}.
            </p>
            <select
              value={newGuardId}
              onChange={(e) => setNewGuardId(e.target.value)}
              className="w-full px-3 py-2 rounded border border-[color:var(--border)] bg-[color:var(--bg-muted)] mb-3"
            >
              <option value="">Select guard...</option>
              {guards
                .filter(g => g.id !== assignment.guardId && g.isActive !== false)
                .map(g => (
                  <option key={g.id} value={g.id}>{g.name}</option>
                ))}
            </select>
            <input
              type="text"
              placeholder="Notes (optional)"
              value={reassignNotes}
              onChange={(e) => setReassignNotes(e.target.value)}
              className="w-full px-3 py-2 rounded border border-[color:var(--border)] bg-[color:var(--bg-muted)] mb-4"
            />
            <div className="flex gap-2 justify-end">
              <button
                onClick={() => setShowReassignDialog(false)}
                className="ui-btn ui-btn-secondary"
              >
                Cancel
              </button>
              <button
                onClick={handleReassignSubmit}
                disabled={!newGuardId}
                className="ui-btn ui-btn-primary disabled:opacity-50"
              >
                Reassign
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
