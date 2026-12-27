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

  const checkpoints = patrolData?.currentRound?.checkpoints || []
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
        Scan these any time during your shift, in any order.
      </p>

      {/* Scans Today Count */}
      <div className="mb-4 pb-4 border-b border-zinc-800">
        <p className="text-lg font-semibold">
          Scans today: <span className="text-red-500">{scansToday}</span>
        </p>
      </div>

      {/* Checkpoint List */}
      {checkpoints.length > 0 && (
        <div className="space-y-2">
          {checkpoints.map((checkpoint) => {
            const isScanned = checkpoint.completed || checkpoint.scannedToday
            const scanTime = checkpoint.scannedAt || checkpoint.lastScanTime
            
            return (
              <div
                key={checkpoint.id}
                className="flex items-center gap-3 p-3 rounded-lg bg-zinc-950/50"
              >
                <div className={`flex-shrink-0 w-6 h-6 rounded flex items-center justify-center ${
                  isScanned ? 'bg-green-500 text-white' : 'border-2 border-zinc-700'
                }`}>
                  {isScanned && <IconCheck size={16} />}
                </div>
                
                <div className="flex-1 min-w-0">
                  <p className={`font-medium ${isScanned ? 'text-zinc-500' : 'text-white'}`}>
                    {checkpoint.name}
                  </p>
                </div>
                
                {scanTime && (
                  <span className="text-sm text-zinc-500 flex-shrink-0">
                    {formatTime(scanTime)}
                  </span>
                )}
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
