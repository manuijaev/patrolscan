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
import Modal from '../ui/Modal'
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
          {/* Progress summary — server-computed, no local calculation */}
          <div>
            {mode === 'FREE' ? (
              <p className="text-sm text-[color:var(--text)]">
                Scans today:{' '}
                <span className="font-bold text-[color:var(--text)]">
                  {assignment.scansToday ?? 0}
                </span>
              </p>
            ) : (
              <p className="text-sm text-[color:var(--text)]">
                <span className="font-bold">{assignment.doneSlots ?? 0}</span>
                {' of '}
                <span className="font-bold">{assignment.totalSlots ?? assignment.totalRounds ?? 0}</span>
                {' done'}
                {(assignment.missedSlots ?? 0) > 0 && (
                  <span className="text-[color:var(--danger)]">
                    {', '}{assignment.missedSlots} missed
                  </span>
                )}
              </p>
            )}
          </div>

          {/* Slot timeline — SCHEDULED only, status from server */}
          {mode === 'SCHEDULED' && rounds.length > 0 && (
            <div className="pb-3 border-b border-[color:var(--border)]">
              <div className="flex items-center justify-between text-xs text-[color:var(--text-secondary)] mb-2">
                <span className="font-medium">Slots Timeline</span>
                <span>{rounds.length} slots</span>
              </div>
              <div className="flex gap-1 flex-wrap">
                {rounds.slice(0, 24).map((round, idx) => {
                  const s = round.status   // server-computed, no local derivation
                  let bgColor   = 'bg-[color:var(--surface)]'
                  let textColor = 'text-[color:var(--text-muted)]'
                  let icon      = null
                  let title     = `Slot ${round.slotNumber ?? idx + 1}`

                  if (s === 'completed') {
                    bgColor = 'bg-green-500'; textColor = 'text-white'
                    icon = <IconCheck size={12} />; title += ': Done'
                  } else if (s === 'completed_late') {
                    bgColor = 'bg-orange-500'; textColor = 'text-white'
                    icon = <IconAlertCircle size={12} />; title += ': Done (late)'
                  } else if (s === 'missed') {
                    bgColor = 'bg-red-500'; textColor = 'text-white'
                    icon = <IconX size={12} />; title += ': Missed'
                  } else if (s === 'partial') {
                    bgColor = 'bg-yellow-500'; textColor = 'text-white'
                    icon = <IconAlertCircle size={12} />; title += ': Partial'
                  } else if (s === 'pending') {
                    bgColor = 'bg-blue-500 animate-pulse'; textColor = 'text-white'
                    icon = <IconClock size={12} />; title += ': Open'
                  } else if (s === 'cancelled') {
                    bgColor = 'bg-gray-400'; textColor = 'text-white'
                    icon = <IconX size={12} />; title += ': Cancelled'
                  }

                  return (
                    <div
                      key={round.id}
                      className={`flex-shrink-0 w-8 h-8 rounded flex items-center justify-center text-xs font-medium transition-all ${bgColor} ${textColor}`}
                      title={title}
                    >
                      {icon || (round.slotNumber ?? idx + 1)}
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
      <Modal
        isOpen={showCancelDialog}
        onClose={() => setShowCancelDialog(false)}
        title={`Cancel ${guardName}'s assignment?`}
        variant="dialog"
        size="sm"
        primaryAction={{
          label: `Cancel ${guardName}'s assignment`,
          onClick: handleCancelSubmit,
          variant: 'danger'
        }}
        secondaryAction={{
          label: 'Keep Assignment',
          onClick: () => setShowCancelDialog(false)
        }}
      >
        <div className="space-y-3">
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            This will stop all future slots. Completed scans will remain in the logs.
          </p>
          <div>
            <label className="block text-sm font-medium mb-1.5 text-zinc-700 dark:text-zinc-300">
              Reason (optional)
            </label>
            <input
              type="text"
              placeholder="Why is this being cancelled?"
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 focus:outline-none focus:ring-2 focus:ring-red-500"
              autoFocus
            />
          </div>
        </div>
      </Modal>

      {/* Reassign dialog */}
      <Modal
        isOpen={showReassignDialog}
        onClose={() => setShowReassignDialog(false)}
        title={`Reassign ${guardName}'s assignment`}
        variant="dialog"
        size="sm"
        primaryAction={{
          label: 'Reassign',
          onClick: handleReassignSubmit,
          disabled: !newGuardId
        }}
        secondaryAction={{
          label: 'Cancel',
          onClick: () => setShowReassignDialog(false)
        }}
      >
        <div className="space-y-3">
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            Transfer this assignment to another guard. {guardName}'s completed work will remain in the logs.
          </p>
          <div>
            <label className="block text-sm font-medium mb-1.5 text-zinc-700 dark:text-zinc-300">
              New Guard
            </label>
            <select
              value={newGuardId}
              onChange={(e) => setNewGuardId(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 focus:outline-none focus:ring-2 focus:ring-red-500"
              autoFocus
            >
              <option value="">Select guard...</option>
              {guards
                .filter(g => g.id !== assignment.guardId && g.isActive !== false)
                .map(g => (
                  <option key={g.id} value={g.id}>{g.name}</option>
                ))}
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium mb-1.5 text-zinc-700 dark:text-zinc-300">
              Notes (optional)
            </label>
            <input
              type="text"
              placeholder="Reason for reassignment..."
              value={reassignNotes}
              onChange={(e) => setReassignNotes(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 focus:outline-none focus:ring-2 focus:ring-red-500"
            />
          </div>
        </div>
      </Modal>
    </>
  )
}
