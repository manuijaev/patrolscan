import { useState } from 'react'
import { 
  IconDots, 
  IconEdit, 
  IconUserPlus, 
  IconUserX,
  IconClock,
  IconAlertCircle,
  IconQrcode
} from '@tabler/icons-react'
import StatusBadge from '../ui/StatusBadge'
import { formatNairobiRange } from '../../utils/timezone'

export default function AssignmentRow({ 
  assignment, 
  guards,
  checkpoints,
  mode,
  onEdit,
  onReassign,
  onCancel
}) {
  const [showMenu, setShowMenu] = useState(false)
  const [showQRModal, setShowQRModal] = useState(false)
  const [showRoundsModal, setShowRoundsModal] = useState(false)
  const [rounds, setRounds] = useState([])
  const [loadingRounds, setLoadingRounds] = useState(false)

  const guard = guards.find(g => g.id === assignment.guardId)
  const guardName = guard?.name || assignment.guardName || 'Unknown Guard'
  
  // Get full checkpoint details
  const assignmentCheckpoints = (assignment.checkpoints || [])
    .map(cpId => checkpoints.find(cp => cp.id === cpId))
    .filter(Boolean)

  const isInProgress = assignment.status === 'in_progress'
  const isUpcoming = assignment.status === 'upcoming'
  const isCompleted = assignment.status === 'completed'
  const isCancelled = assignment.status === 'cancelled'
  const isEnded = ['completed', 'partial', 'missed'].includes(assignment.status)

  // Format date range
  const dateRange = formatNairobiRange(assignment.startsAt, assignment.endsAt)
  
  // Load rounds when modal opens
  async function loadRounds() {
    if (loadingRounds || rounds.length > 0) return
    
    try {
      setLoadingRounds(true)
      const token = await import('../../auth/authStore').then(m => m.getToken())
      const api = await import('../../api/axios').then(m => m.default)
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
  
  // Generate initials
  function getInitials(name) {
    return name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2)
  }
  
  // Generate consistent grayscale avatar color
  function getAvatarColor(name) {
    const colors = [
      'bg-gray-300 dark:bg-gray-600 text-gray-700 dark:text-gray-200',
      'bg-gray-400 dark:bg-gray-500 text-gray-800 dark:text-gray-100',
      'bg-gray-200 dark:bg-gray-700 text-gray-600 dark:text-gray-300',
    ]
    const index = name.charCodeAt(0) % colors.length
    return colors[index]
  }

  // Get progress display based on mode
  function getProgressDisplay() {
    const progress = assignment.progress || { completed: 0, total: 0 }
    
    if (assignment.mode === 'FREE') {
      // Show actual scans completed
      return (
        <div className="flex items-center gap-2">
          <span className="text-sm font-medium text-[color:var(--text)]">
            {progress.completed} scan{progress.completed !== 1 ? 's' : ''}
          </span>
          <span className="text-xs text-[color:var(--text-secondary)]">
            completed
          </span>
        </div>
      )
    } else {
      // SCHEDULED mode: Show round progress and make it clickable
      const currentRound = assignment.currentRound || 0
      const totalRounds = assignment.totalRounds || 0
      const completedRounds = Math.floor((progress.completed / (progress.total / totalRounds)) || 0)
      const nextCheckpoint = assignment.nextCheckpoint
      const timeToNext = assignment.timeToNext
      
      return (
        <div className="flex items-center gap-3">
          {/* Progress bar */}
          <div className="flex items-center gap-2">
            <div className="w-24 bg-[color:var(--surface)] rounded-full h-2 overflow-hidden">
              <div
                className="h-2 bg-blue-500 rounded-full transition-all"
                style={{ width: `${Math.min((progress.completed / progress.total) * 100, 100)}%` }}
              />
            </div>
            {/* Clickable round info */}
            <button
              onClick={() => {
                setShowRoundsModal(true)
                loadRounds()
              }}
              className="text-xs text-[color:var(--primary)] hover:underline whitespace-nowrap font-medium"
              title="Click to view round details"
            >
              Round {completedRounds}/{totalRounds}
            </button>
          </div>
          
          {/* Next checkpoint */}
          {nextCheckpoint && isInProgress && (
            <div className="flex items-center gap-1 text-xs text-[color:var(--text-secondary)]">
              <IconClock size={14} />
              <span>Next: {nextCheckpoint.name}</span>
              {timeToNext && (
                <span className="text-[color:var(--text-muted)]">in {timeToNext}</span>
              )}
            </div>
          )}
          
          {/* Actual scans count */}
          <span className="text-xs text-[color:var(--text-secondary)]">
            ({progress.completed} scans)
          </span>
        </div>
      )
    }
  }

  function getStatusColor() {
    switch (assignment.status) {
      case 'in_progress': return 'bg-blue-500'
      case 'upcoming': return 'bg-orange-500'
      case 'completed': return 'bg-green-500'
      case 'ended': return 'bg-green-600'
      case 'cancelled': return 'bg-gray-400'
      default: return 'bg-gray-300'
    }
  }

  function getStatusLabel() {
    switch (assignment.status) {
      case 'in_progress': return 'Active'
      case 'upcoming': return 'Upcoming'
      case 'completed': return 'Completed'
      case 'ended': return 'Ended'
      case 'cancelled': return 'Cancelled'
      default: return assignment.status
    }
  }

  return (
    <div className="bg-[color:var(--panel)] border border-[color:var(--border)] hover:border-[color:var(--primary)]/30 hover:shadow-md transition-all duration-200 rounded-lg">
      {/* Desktop Layout */}
      <div className="hidden lg:flex items-center gap-4 p-4">
        {/* Guard name with avatar */}
        <div className="flex items-center gap-3 min-w-[180px]">
          <div className={`w-10 h-10 rounded-full flex items-center justify-center font-bold text-sm flex-shrink-0 ${getAvatarColor(guardName)}`}>
            {getInitials(guardName)}
          </div>
          <div className="flex-1 min-w-0">
            <p className="font-medium text-[color:var(--text)] truncate">{guardName}</p>
            <p className="text-xs text-[color:var(--text-secondary)]">
              {assignmentCheckpoints.length} checkpoint{assignmentCheckpoints.length === 1 ? '' : 's'}
              {assignmentCheckpoints.length > 0 && (
                <span className="text-[color:var(--text-muted)]">
                  {' '}· {assignmentCheckpoints.map(cp => cp.name).join(', ')}
                </span>
              )}
            </p>
          </div>
        </div>

        {/* Date range */}
        <div className="flex-1 min-w-[200px]">
          <div className="flex items-center gap-2 text-sm text-[color:var(--text-secondary)]">
            <IconClock size={16} />
            <span>{dateRange}</span>
          </div>
        </div>

        {/* Progress */}
        <div className="flex-1 min-w-[200px]">
          {getProgressDisplay()}
        </div>

        {/* Status badge */}
        <div className="min-w-[100px] flex items-center gap-2">
          <StatusBadge variant={assignment.status}>
            {getStatusLabel()}
          </StatusBadge>
          {/* Mode badge */}
          <span className={`text-xs px-2 py-1 rounded font-medium ${
            assignment.mode === 'FREE' 
              ? 'bg-purple-100 dark:bg-purple-900/30 text-purple-700 dark:text-purple-300' 
              : 'bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300'
          }`}>
            {assignment.mode === 'FREE' ? 'FREE' : 'SCHEDULED'}
          </span>
        </div>

        {/* Actions */}
        <div className="flex items-center gap-2 flex-shrink-0">
          {/* View QR Codes button */}
          {assignmentCheckpoints.length > 0 && (
            <button
              onClick={() => setShowQRModal(true)}
              className="px-3 py-1.5 rounded-lg border border-gray-300 dark:border-gray-600 hover:bg-gray-50 dark:hover:bg-gray-700 transition text-sm font-medium flex items-center gap-1.5 text-gray-700 dark:text-gray-300"
              title="View QR codes"
            >
              <IconQrcode size={16} />
              View QR
            </button>
          )}
          
          {/* Edit button */}
          {!isCancelled && (
            <button
              onClick={() => onEdit(assignment)}
              className="p-2 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg transition text-gray-600 dark:text-gray-400"
              title="Edit"
            >
              <IconEdit size={18} />
            </button>
          )}

          {/* Menu */}
          {!isCancelled && !isCompleted && !isEnded && (
            <div className="relative">
              <button
                onClick={() => setShowMenu(!showMenu)}
                className="p-2 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg transition text-gray-600 dark:text-gray-400"
                title="More actions"
              >
                <IconDots size={18} />
              </button>
              
              {showMenu && (
                <>
                  <div 
                    className="fixed inset-0 z-10" 
                    onClick={() => setShowMenu(false)}
                  />
                  <div className="absolute right-0 mt-1 w-44 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg shadow-xl z-20 overflow-hidden">
                    {isInProgress && (
                      <button
                        onClick={() => {
                          setShowMenu(false)
                          onReassign(assignment)
                        }}
                        className="w-full text-left px-4 py-2.5 text-sm hover:bg-gray-50 dark:hover:bg-gray-700 flex items-center gap-2 text-gray-700 dark:text-gray-300"
                      >
                        <IconUserPlus size={16} />
                        Reassign
                      </button>
                    )}
                    <button
                      onClick={() => {
                        setShowMenu(false)
                        onCancel(assignment)
                      }}
                      className="w-full text-left px-4 py-2.5 text-sm text-red-600 dark:text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20 flex items-center gap-2"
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
      </div>

      {/* Mobile Layout */}
      <div className="lg:hidden p-4 space-y-3">
        {/* Header: Guard name, avatar, and status */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 flex-1 min-w-0">
            <div className={`w-10 h-10 rounded-full flex items-center justify-center font-bold text-sm flex-shrink-0 ${getAvatarColor(guardName)}`}>
              {getInitials(guardName)}
            </div>
            <div className="flex-1 min-w-0">
              <p className="font-medium text-[color:var(--text)] truncate">{guardName}</p>
              <p className="text-xs text-[color:var(--text-secondary)] mt-0.5">
                {assignmentCheckpoints.length} checkpoint{assignmentCheckpoints.length === 1 ? '' : 's'}
              </p>
            </div>
          </div>
          <div className="flex flex-col items-end gap-2">
            <StatusBadge variant={assignment.status}>
              {getStatusLabel()}
            </StatusBadge>
            {/* Mode badge */}
            <span className={`text-xs px-2 py-0.5 rounded font-medium ${
              assignment.mode === 'FREE' 
                ? 'bg-purple-100 dark:bg-purple-900/30 text-purple-700 dark:text-purple-300' 
                : 'bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300'
            }`}>
              {assignment.mode === 'FREE' ? 'FREE' : 'SCHEDULED'}
            </span>
          </div>
        </div>

        {/* Checkpoint names */}
        {assignmentCheckpoints.length > 0 && (
          <div className="text-xs text-[color:var(--text-muted)]">
            {assignmentCheckpoints.map(cp => cp.name).join(', ')}
          </div>
        )}

        {/* Date range */}
        <div className="flex items-center gap-2 text-sm text-[color:var(--text-secondary)]">
          <IconClock size={16} className="flex-shrink-0" />
          <span className="break-words">{dateRange}</span>
        </div>

        {/* Progress */}
        <div>
          {getProgressDisplay()}
        </div>

        {/* Actions */}
        <div className="flex items-center gap-2 pt-2 border-t border-[color:var(--border)]">
          {/* View QR Codes button */}
          {assignmentCheckpoints.length > 0 && (
            <button
              onClick={() => setShowQRModal(true)}
              className="flex-1 px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-600 hover:bg-gray-50 dark:hover:bg-gray-700 transition text-sm font-medium flex items-center justify-center gap-1.5 text-gray-700 dark:text-gray-300"
              title="View QR codes"
            >
              <IconQrcode size={16} />
              <span>QR</span>
            </button>
          )}
          
          {/* Edit button */}
          {!isCancelled && (
            <button
              onClick={() => onEdit(assignment)}
              className="flex-1 px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-600 hover:bg-gray-50 dark:hover:bg-gray-700 transition text-sm font-medium flex items-center justify-center gap-1.5 text-gray-700 dark:text-gray-300"
              title="Edit"
            >
              <IconEdit size={16} />
              <span>Edit</span>
            </button>
          )}

          {/* Menu */}
          {!isCancelled && !isCompleted && !isEnded && (
            <div className="relative">
              <button
                onClick={() => setShowMenu(!showMenu)}
                className="px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-600 hover:bg-gray-50 dark:hover:bg-gray-700 transition text-gray-600 dark:text-gray-400"
                title="More actions"
              >
                <IconDots size={18} />
              </button>
              
              {showMenu && (
                <>
                  <div 
                    className="fixed inset-0 z-10" 
                    onClick={() => setShowMenu(false)}
                  />
                  <div className="absolute right-0 bottom-full mb-2 w-44 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg shadow-xl z-20 overflow-hidden">
                    {isInProgress && (
                      <button
                        onClick={() => {
                          setShowMenu(false)
                          onReassign(assignment)
                        }}
                        className="w-full text-left px-4 py-3 text-sm hover:bg-gray-50 dark:hover:bg-gray-700 flex items-center gap-2 text-gray-700 dark:text-gray-300"
                      >
                        <IconUserPlus size={18} />
                        Reassign
                      </button>
                    )}
                    <button
                      onClick={() => {
                        setShowMenu(false)
                        onCancel(assignment)
                      }}
                      className="w-full text-left px-4 py-3 text-sm text-red-600 dark:text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20 flex items-center gap-2"
                    >
                      <IconUserX size={18} />
                      Cancel
                    </button>
                  </div>
                </>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Warning or notes row (optional) */}
      {assignment.cancelledReason && (
        <div className="px-4 pb-4">
          <div className="bg-red-50 dark:bg-red-950/20 border border-red-200 dark:border-red-900/50 rounded-lg p-2 flex items-start gap-2">
            <IconAlertCircle size={16} className="text-[color:var(--danger)] flex-shrink-0 mt-0.5" />
            <div className="flex-1 min-w-0">
              <p className="text-xs font-medium text-[color:var(--danger)]">Cancelled:</p>
              <p className="text-xs text-[color:var(--text-secondary)] truncate">{assignment.cancelledReason}</p>
            </div>
          </div>
        </div>
      )}
      
      {/* QR Codes Modal */}
      {showQRModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4" onClick={() => setShowQRModal(false)}>
          <div className="bg-white dark:bg-gray-800 rounded-xl p-6 max-w-4xl w-full max-h-[80vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-semibold">Checkpoint QR Codes</h3>
              <button
                onClick={() => setShowQRModal(false)}
                className="p-2 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg transition"
              >
                <IconAlertCircle size={20} />
              </button>
            </div>
            
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {assignmentCheckpoints.map(checkpoint => (
                <div key={checkpoint.id} className="border border-gray-200 dark:border-gray-700 rounded-lg p-4 text-center">
                  <h4 className="font-medium mb-2">{checkpoint.name}</h4>
                  {checkpoint.location && (
                    <p className="text-sm text-gray-600 dark:text-gray-400 mb-3">{checkpoint.location}</p>
                  )}
                  <div className="flex justify-center bg-white p-4 rounded-lg">
                    <img
                      src={`https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=${encodeURIComponent(checkpoint.id)}`}
                      alt={`QR code for ${checkpoint.name}`}
                      className="w-48 h-48"
                    />
                  </div>
                  <p className="text-xs text-gray-500 dark:text-gray-400 mt-2 font-mono">{checkpoint.id}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
      
      {/* Rounds Detail Modal (SCHEDULED mode only) */}
      {showRoundsModal && assignment.mode === 'SCHEDULED' && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4" onClick={() => setShowRoundsModal(false)}>
          <div className="bg-white dark:bg-gray-800 rounded-xl p-6 max-w-4xl w-full max-h-[80vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-6">
              <div>
                <h3 className="text-lg font-semibold">Round Details</h3>
                <p className="text-sm text-gray-600 dark:text-gray-400 mt-1">
                  {guardName} · {assignmentCheckpoints.length} checkpoints per round
                </p>
              </div>
              <button
                onClick={() => setShowRoundsModal(false)}
                className="p-2 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg transition"
              >
                ✕
              </button>
            </div>
            
            {loadingRounds ? (
              <div className="text-center py-12 text-gray-500">Loading rounds...</div>
            ) : rounds.length === 0 ? (
              <div className="text-center py-12 text-gray-500">No rounds found</div>
            ) : (
              <div className="space-y-3">
                {rounds.map((round, idx) => {
                  const startTime = new Date(round.startsAt)
                  const endTime = new Date(round.endsAt)
                  const progress = round.progress || { completed: 0, total: 0 }
                  const isCompleted = progress.completed === progress.total && progress.total > 0
                  const isMissed = round.status === 'missed'
                  const isPartial = progress.completed > 0 && progress.completed < progress.total
                  
                  return (
                    <div
                      key={round.id}
                      className={`border rounded-lg p-4 ${
                        isCompleted 
                          ? 'border-green-300 dark:border-green-700 bg-green-50 dark:bg-green-900/20' 
                          : isMissed
                          ? 'border-red-300 dark:border-red-700 bg-red-50 dark:bg-red-900/20'
                          : isPartial
                          ? 'border-yellow-300 dark:border-yellow-700 bg-yellow-50 dark:bg-yellow-900/20'
                          : 'border-gray-200 dark:border-gray-700'
                      }`}
                    >
                      <div className="flex items-start justify-between mb-3">
                        <div className="flex-1">
                          <div className="flex items-center gap-2 mb-1">
                            <h4 className="font-semibold">Slot {idx + 1}</h4>
                            {isCompleted && (
                              <span className="text-xs px-2 py-0.5 rounded bg-green-500 text-white font-medium">
                                ✓ Completed
                              </span>
                            )}
                            {isMissed && (
                              <span className="text-xs px-2 py-0.5 rounded bg-red-500 text-white font-medium">
                                ✗ Missed
                              </span>
                            )}
                            {isPartial && (
                              <span className="text-xs px-2 py-0.5 rounded bg-yellow-500 text-white font-medium">
                                ⚠ Partial
                              </span>
                            )}
                          </div>
                          <div className="text-sm text-gray-600 dark:text-gray-400">
                            {startTime.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} - {endTime.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                            {round.graceMinutes > 0 && (
                              <span className="text-xs ml-2">
                                (+ {round.graceMinutes} min grace)
                              </span>
                            )}
                          </div>
                        </div>
                        <div className="text-right">
                          <div className="text-lg font-bold">
                            {progress.completed}/{progress.total}
                          </div>
                          <div className="text-xs text-gray-500">scans</div>
                        </div>
                      </div>
                      
                      {/* Progress bar */}
                      <div className="w-full bg-gray-200 dark:bg-gray-700 rounded-full h-2 overflow-hidden">
                        <div
                          className={`h-2 rounded-full transition-all ${
                            isCompleted 
                              ? 'bg-green-500' 
                              : isMissed
                              ? 'bg-red-500'
                              : isPartial
                              ? 'bg-yellow-500'
                              : 'bg-blue-500'
                          }`}
                          style={{ width: `${Math.min((progress.completed / progress.total) * 100, 100)}%` }}
                        />
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
            
            {/* Summary at bottom */}
            {!loadingRounds && rounds.length > 0 && (
              <div className="mt-6 pt-6 border-t border-gray-200 dark:border-gray-700">
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-center">
                  <div>
                    <div className="text-2xl font-bold text-gray-900 dark:text-white">
                      {rounds.length}
                    </div>
                    <div className="text-xs text-gray-500 mt-1">Total Rounds</div>
                  </div>
                  <div>
                    <div className="text-2xl font-bold text-green-600 dark:text-green-400">
                      {rounds.filter(r => r.status === 'completed' || r.status === 'completed_late').length}
                    </div>
                    <div className="text-xs text-gray-500 mt-1">Completed</div>
                  </div>
                  <div>
                    <div className="text-2xl font-bold text-yellow-600 dark:text-yellow-400">
                      {rounds.filter(r => r.status === 'partial').length}
                    </div>
                    <div className="text-xs text-gray-500 mt-1">Partial</div>
                  </div>
                  <div>
                    <div className="text-2xl font-bold text-red-600 dark:text-red-400">
                      {rounds.filter(r => r.status === 'missed').length}
                    </div>
                    <div className="text-xs text-gray-500 mt-1">Missed</div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
