import { useState } from 'react'
import { 
  IconDots, 
  IconEdit, 
  IconUserPlus, 
  IconUserX,
  IconClock,
  IconAlertCircle
} from '@tabler/icons-react'
import StatusBadge from '../ui/StatusBadge'
import { formatNairobiRange } from '../../utils/timezone'

export default function AssignmentRow({ 
  assignment, 
  guards, 
  mode,
  onEdit,
  onReassign,
  onCancel
}) {
  const [showMenu, setShowMenu] = useState(false)

  const guard = guards.find(g => g.id === assignment.guardId)
  const guardName = guard?.name || assignment.guardName || 'Unknown Guard'

  const isInProgress = assignment.status === 'in_progress'
  const isUpcoming = assignment.status === 'upcoming'
  const isCompleted = assignment.status === 'completed'
  const isCancelled = assignment.status === 'cancelled'
  const isEnded = assignment.status === 'ended'

  // Format date range
  const dateRange = formatNairobiRange(assignment.startsAt, assignment.endsAt)
  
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
    if (mode === 'FREE') {
      // Show scans today only
      const scansToday = assignment.scansToday || 0
      return (
        <div className="flex items-center gap-2">
          <span className="text-sm text-[color:var(--text-secondary)]">
            {scansToday} scan{scansToday !== 1 ? 's' : ''} today
          </span>
        </div>
      )
    } else {
      // SCHEDULED mode: Show round progress and next checkpoint
      const progress = assignment.progress || { completed: 0, total: 0 }
      const currentRound = assignment.currentRound || 0
      const totalRounds = assignment.totalRounds || 0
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
            <span className="text-xs text-[color:var(--text-secondary)] whitespace-nowrap">
              Round {currentRound}/{totalRounds}
            </span>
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
      <div className="flex items-center gap-4 p-4">
        {/* Guard name with avatar */}
        <div className="flex items-center gap-3 min-w-[180px]">
          <div className={`w-10 h-10 rounded-full flex items-center justify-center font-bold text-sm flex-shrink-0 ${getAvatarColor(guardName)}`}>
            {getInitials(guardName)}
          </div>
          <div className="flex-1 min-w-0">
            <p className="font-medium text-[color:var(--text)] truncate">{guardName}</p>
            <p className="text-xs text-[color:var(--text-secondary)]">
              {assignment.checkpoints?.length || 0} checkpoint{assignment.checkpoints?.length === 1 ? '' : 's'}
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
        <div className="min-w-[100px]">
          <StatusBadge variant={assignment.status}>
            {getStatusLabel()}
          </StatusBadge>
        </div>

        {/* Actions */}
        <div className="flex items-center gap-2 flex-shrink-0">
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
    </div>
  )
}
