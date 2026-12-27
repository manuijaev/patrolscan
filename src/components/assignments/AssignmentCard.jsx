import { useState, useEffect } from 'react'
import { 
  IconCheckbox, 
  IconSquare, 
  IconClock, 
  IconCheck, 
  IconX,
  IconAlertCircle,
  IconDots,
  IconRefresh,
  IconUserX,
  IconUserPlus
} from '@tabler/icons-react'
import StatusBadge from '../ui/StatusBadge'
import api from '../../api/axios'
import { getToken } from '../../auth/authStore'

export default function AssignmentCard({ 
  assignment, 
  guards, 
  checkpoints, 
  mode,
  onCancel, 
  onReassign, 
  onRefresh,
  isSelected = false,
  onToggleSelect
}) {
  const [showMenu, setShowMenu] = useState(false)
  const [showCancelDialog, setShowCancelDialog] = useState(false)
  const [showReassignDialog, setShowReassignDialog] = useState(false)
  const [cancelReason, setCancelReason] = useState('')
  const [newGuardId, setNewGuardId] = useState('')
  const [reassignNotes, setReassignNotes] = useState('')
  const [rounds, setRounds] = useState([])
  const [loadingRounds, setLoadingRounds] = useState(false)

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

  // Load rounds for SCHEDULED mode visualization
  useEffect(() => {
    if (mode === 'SCHEDULED' && assignment.id && !loadingRounds) {
      loadRounds()
    }
  }, [assignment.id, mode])

  async function loadRounds() {
    try {
      setLoadingRounds(true)
      const token = getToken()
      const response = await api.get(`/assignments/${assignment.id}/rounds`, {
        headers: { Authorization: `Bearer ${token}` }
      })
      setRounds(response.data.rounds || [])
    } catch (err) {
      console.error('Failed to load rounds:', err)
    } finally {
      setLoadingRounds(false)
    }
  }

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

  function getStatusTextColor() {
    switch (assignment.status) {
      case 'in_progress': return 'text-blue-500'
      case 'completed': return 'text-green-500'
      case 'partial': return 'text-yellow-500'
      case 'missed': return 'text-red-500'
      case 'cancelled': return 'text-gray-400'
      default: return 'text-gray-300'
    }
  }

  function formatTime(date) {
    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  }

  function formatDate(date) {
    return date.toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' })
  }

  function getInitials(name) {
    return name
      .split(' ')
      .map(n => n[0])
      .join('')
      .toUpperCase()
      .slice(0, 2)
  }

  function getRoundStatus(round) {
    const now = new Date()
    const startTime = new Date(round.startsAt)
    const endTime = new Date(round.endsAt)
    const graceEnd = new Date(endTime.getTime() + (round.graceMinutes || 10) * 60000)

    if (round.status === 'completed') return 'completed'
    if (round.status === 'completed_late') return 'late'
    if (round.status === 'missed') return 'missed'
    if (round.status === 'cancelled') return 'cancelled'
    if (now < startTime) return 'upcoming'
    if (now >= startTime && now <= graceEnd) return 'current'
    if (now > graceEnd) return 'missed'
    return 'pending'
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
      <div className={`relative bg-[color:var(--panel)] border-2 ${
        isSelected ? 'border-[color:var(--primary)] ring-2 ring-[color:var(--primary)]/20' : 'border-[color:var(--border)]'
      } rounded-xl shadow-sm hover:shadow-md transition-all duration-200`}>
        
        {/* Header Section */}
        <div className="p-4 border-b border-[color:var(--border)]">
          <div className="flex items-start gap-3">
            {/* Selection checkbox */}
            <button
              onClick={(e) => {
                e.stopPropagation()
                onToggleSelect && onToggleSelect()
              }}
              className="mt-1 p-1.5 hover:bg-[color:var(--hover)] rounded transition-colors flex-shrink-0"
            >
              {isSelected ? (
                <IconCheckbox size={20} className="text-[color:var(--primary)]" />
              ) : (
                <IconSquare size={20} className="text-[color:var(--text-secondary)]" />
              )}
            </button>

            {/* Guard Avatar & Info */}
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-3 mb-2">
                {/* Avatar */}
                <div className="w-12 h-12 rounded-full bg-gradient-to-br from-blue-500 to-purple-600 flex items-center justify-center text-white font-bold text-sm flex-shrink-0">
                  {getInitials(guardName)}
                </div>
                
                {/* Name & Status */}
                <div className="flex-1 min-w-0">
                  <h3 className="text-lg font-semibold truncate">{guardName}</h3>
                  <div className="flex items-center gap-2 mt-0.5">
                    <div className={`w-2 h-2 rounded-full ${getStatusColor()}`} />
                    <StatusBadge>
                      {assignment.status === 'completed' && mode === 'FREE' 
                        ? 'All Visited' 
                        : assignment.status}
                    </StatusBadge>
                  </div>
                </div>

                {/* Menu button */}
                {!isCancelled && !isCompleted && (
                  <div className="relative flex-shrink-0">
                    <button
                      onClick={() => setShowMenu(!showMenu)}
                      className="p-2 hover:bg-[color:var(--hover)] rounded-lg transition-colors text-[color:var(--text-secondary)]"
                    >
                      <IconDots size={20} />
                    </button>
                    
                    {showMenu && (
                      <>
                        <div 
                          className="fixed inset-0 z-10" 
                          onClick={() => setShowMenu(false)}
                        />
                        <div className="absolute right-0 mt-1 w-44 bg-[color:var(--panel)] border border-[color:var(--border)] rounded-lg shadow-xl z-20 overflow-hidden">
                          <button
                            onClick={() => {
                              setShowMenu(false)
                              onRefresh()
                            }}
                            className="w-full text-left px-4 py-2.5 text-sm hover:bg-[color:var(--hover)] flex items-center gap-2 text-[color:var(--text)]"
                          >
                            <IconRefresh size={16} />
                            Refresh
                          </button>
                          {isInProgress && (
                            <button
                              onClick={() => {
                                setShowMenu(false)
                                setShowReassignDialog(true)
                              }}
                              className="w-full text-left px-4 py-2.5 text-sm hover:bg-[color:var(--hover)] flex items-center gap-2 text-[color:var(--text)]"
                            >
                              <IconUserPlus size={16} />
                              Reassign
                            </button>
                          )}
                          <button
                            onClick={() => {
                              setShowMenu(false)
                              setShowCancelDialog(true)
                            }}
                            className="w-full text-left px-4 py-2.5 text-sm hover:bg-[color:var(--hover)] flex items-center gap-2 text-[color:var(--danger)]"
                          >
                            <IconUserX size={16} />
                            Cancel
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                )}
              </div>

              {/* Time & Duration */}
              <div className="text-sm text-[color:var(--text-secondary)] space-y-1">
                <div className="flex items-center gap-2">
                  <IconClock size={16} />
                  <span>{formatDate(startDate)}</span>
                  <span>•</span>
                  <span>{formatTime(startDate)} - {formatTime(endDate)}</span>
                </div>
                <div className="text-xs pl-6">
                  Duration: {Math.round((endDate - startDate) / (1000 * 60 * 60) * 10) / 10} hours
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Body Section */}
        <div className="p-4 space-y-4">
          {/* Progress Bar */}
          <div>
            <div className="flex items-center justify-between text-sm mb-2">
              <span className="font-medium text-[color:var(--text)]">
                {mode === 'FREE' ? 'Checkpoints Visited' : 'Progress'}
              </span>
              <span className={`font-bold ${getStatusTextColor()}`}>
                {progress.completed}/{progress.total}
              </span>
            </div>
            <div className="w-full bg-[color:var(--surface)] rounded-full h-3 overflow-hidden">
              <div
                className={`h-3 rounded-full transition-all duration-500 ${getStatusColor()}`}
                style={{ width: `${Math.min(progress.percentage, 100)}%` }}
              />
            </div>
            <div className="flex items-center justify-between text-xs text-[color:var(--text-secondary)] mt-1">
              <span>{progress.percentage}% {mode === 'FREE' ? 'visited' : 'complete'}</span>
              {progress.total - progress.completed > 0 ? (
                <span>
                  {progress.total - progress.completed} not yet visited
                </span>
              ) : mode === 'FREE' ? (
                <span className="text-[color:var(--success)]">
                  All visited • Can continue scanning
                </span>
              ) : (
                <span className="text-[color:var(--success)]">
                  Completed
                </span>
              )}
            </div>
          </div>

          {/* Round Visualization for SCHEDULED mode */}
          {mode === 'SCHEDULED' && rounds.length > 0 && (
            <div className="pb-3 border-b border-[color:var(--border)]">
              <div className="flex items-center justify-between text-xs text-[color:var(--text-secondary)] mb-2">
                <span className="font-medium">Rounds Timeline</span>
                <span>{rounds.length} slots</span>
              </div>
              <div className="flex gap-1 flex-wrap">
                {rounds.slice(0, 24).map((round, idx) => {
                  const status = getRoundStatus(round)
                  
                  let bgColor = 'bg-[color:var(--surface)]'
                  let textColor = 'text-[color:var(--text-muted)]'
                  let icon = null
                  let title = `Round ${idx + 1}`

                  if (status === 'completed') {
                    bgColor = 'bg-green-500'
                    textColor = 'text-white'
                    icon = <IconCheck size={12} />
                    title = `Round ${idx + 1}: Completed`
                  } else if (status === 'late') {
                    bgColor = 'bg-orange-500'
                    textColor = 'text-white'
                    icon = <IconAlertCircle size={12} />
                    title = `Round ${idx + 1}: Completed Late`
                  } else if (status === 'missed') {
                    bgColor = 'bg-red-500'
                    textColor = 'text-white'
                    icon = <IconX size={12} />
                    title = `Round ${idx + 1}: Missed`
                  } else if (status === 'current') {
                    bgColor = 'bg-blue-500 animate-pulse'
                    textColor = 'text-white'
                    icon = <IconClock size={12} />
                    title = `Round ${idx + 1}: In Progress`
                  } else if (status === 'cancelled') {
                    bgColor = 'bg-gray-400'
                    textColor = 'text-white'
                    icon = <IconX size={12} />
                    title = `Round ${idx + 1}: Cancelled`
                  } else {
                    title = `Round ${idx + 1}: Upcoming`
                  }
                  
                  return (
                    <div
                      key={round.id}
                      className={`flex-shrink-0 w-8 h-8 rounded flex items-center justify-center text-xs font-medium transition-all ${bgColor} ${textColor}`}
                      title={title}
                    >
                      {icon || (idx + 1)}
                    </div>
                  )
                })}
                {rounds.length > 24 && (
                  <div className="flex-shrink-0 w-8 h-8 rounded flex items-center justify-center text-xs font-medium bg-[color:var(--surface)] text-[color:var(--text-muted)]">
                    +{rounds.length - 24}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Checkpoint Count & Round Info */}
          <div className="flex items-center justify-between text-sm">
            <div className="flex items-center gap-4 text-[color:var(--text-secondary)]">
              <span>
                <strong className="text-[color:var(--text)]">{assignment.checkpoints?.length || 0}</strong> checkpoint{assignment.checkpoints?.length === 1 ? '' : 's'}
              </span>
              {mode === 'SCHEDULED' && rounds.length > 0 && (
                <span>
                  <strong className="text-[color:var(--text)]">{rounds.length}</strong> rounds
                </span>
              )}
            </div>
            {mode === 'FREE' && (
              <span className="text-xs px-2 py-1 rounded bg-[color:var(--surface)] text-[color:var(--text-secondary)]">
                FREE Mode
              </span>
            )}
          </div>

          {/* Notes */}
          {assignment.notes && (
            <div className="text-xs text-[color:var(--text-secondary)] bg-[color:var(--surface)] rounded-lg p-3 border border-[color:var(--border)]">
              <div className="font-medium text-[color:var(--text)] mb-1">Notes:</div>
              <div className="line-clamp-2">{assignment.notes}</div>
            </div>
          )}

          {/* Cancelled reason */}
          {assignment.cancelledReason && (
            <div className="text-xs text-[color:var(--danger)] bg-red-50 dark:bg-red-950/20 rounded-lg p-3 border border-red-200 dark:border-red-900/50">
              <div className="font-medium mb-1">Cancelled:</div>
              <div>{assignment.cancelledReason}</div>
            </div>
          )}
        </div>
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
