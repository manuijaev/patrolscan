import { IconCheck, IconClock } from '@tabler/icons-react'

export default function FreeAssignmentCard({ assignment, patrolData }) {
  function formatDateTime(isoString) {
    if (!isoString) return '--:--'
    try {
      const date = new Date(isoString)
      return date.toLocaleString('en-US', { 
        timeZone: 'Africa/Nairobi',
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      })
    } catch {
      return '--:--'
    }
  }
  
  function formatTime(isoString) {
    if (!isoString) return '--:--'
    try {
      const date = new Date(isoString)
      return date.toLocaleTimeString('en-US', { 
        timeZone: 'Africa/Nairobi',
        hour: '2-digit', 
        minute: '2-digit' 
      })
    } catch {
      return '--:--'
    }
  }

  function formatDuration() {
    if (!assignment?.startsAt || !assignment?.endsAt) return ''
    try {
      const start = new Date(assignment.startsAt)
      const end = new Date(assignment.endsAt)
      const hours = Math.round((end - start) / (1000 * 60 * 60))
      return `(${hours} hours)`
    } catch {
      return ''
    }
  }

  // FREE mode: show scansToday only, no rounds display
  const scansToday = patrolData?.assignment?.scansToday || assignment?.scansToday || 0

  return (
    <div className="bg-zinc-900 rounded-xl p-5 border border-zinc-800">
      {/* Shift Info */}
      <div className="mb-4">
        <div className="flex items-center gap-2 text-zinc-400 text-sm mb-2">
          <IconClock size={16} />
          <span>
            {formatDateTime(assignment?.startsAt)} - {formatDateTime(assignment?.endsAt)}
          </span>
        </div>
        <span className="text-zinc-600 text-xs">{formatDuration()}</span>
      </div>

      {/* Instruction */}
      <p className="text-sm text-zinc-300 mb-4 leading-relaxed">
        Scan checkpoints any time during your shift, in any order.
      </p>

      {/* Scans Today Count — no progress bar, rounds, or "1 of 1" */}
      <div className="mb-4">
        <p className="text-lg font-semibold">
          Scans today: <span className="text-red-500">{scansToday}</span>
        </p>
      </div>
    </div>
  )
}
