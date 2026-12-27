import { useState } from 'react'
import { IconCheck, IconClock, IconChevronDown, IconChevronUp, IconAlertCircle } from '@tabler/icons-react'

export default function ScheduledAssignmentCard({ assignment, patrolData }) {
  const [showUpcoming, setShowUpcoming] = useState(false)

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

  const currentSlot = patrolData?.currentRound
  const upcomingSlots = patrolData?.upcomingRounds || []
  const slotNumber = currentSlot?.slotNumber || assignment?.currentRound || 1
  const totalSlots = assignment?.totalRounds || assignment?.totalSlots || 0
  const scansToday = patrolData?.assignment?.scansToday || assignment?.scansToday || 0
  
  // Check if in grace period
  const isInGracePeriod = currentSlot?.status === 'in_grace' || currentSlot?.isLate
  const graceEndsAt = currentSlot?.graceEndsAt
  const isComplete = currentSlot?.status === 'completed' || currentSlot?.isComplete
  const nextSlotTime = upcomingSlots[0]?.startsAt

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
      </div>
      
      {/* Scans Today Count */}
      <div className="mb-4 pb-4 border-b border-zinc-800">
        <p className="text-sm text-zinc-300">
          Scans today: <span className="text-red-500 font-semibold">{scansToday}</span>
        </p>
      </div>
      
      {/* Slot Header */}
      <div className="mb-4">
        <h3 className="text-lg font-semibold mb-2">
          Slot {slotNumber} of {totalSlots}
        </h3>
      </div>

      {/* Current Slot */}
      {currentSlot && !isComplete && (
        <div className="mb-4 p-4 rounded-lg bg-zinc-950/50 border border-zinc-700">
          {/* Time Window */}
          <div className="flex items-center gap-2 text-zinc-300 mb-3">
            <IconClock size={18} />
            <span className="font-medium">
              {formatTime(currentSlot.startsAt)} - {formatTime(currentSlot.endsAt)}
            </span>
          </div>

          {/* Status Message */}
          {isInGracePeriod ? (
            <div className="flex items-center gap-2 text-amber-500 mb-4 text-sm">
              <IconAlertCircle size={18} />
              <span className="font-medium">
                Late: finish by {formatTime(graceEndsAt)}
              </span>
            </div>
          ) : (
            <div className="flex items-center gap-2 text-blue-400 mb-4 text-sm">
              <div className="w-2 h-2 rounded-full bg-blue-400"></div>
              <span className="font-medium">Scan now</span>
            </div>
          )}

          {/* Checkpoint List */}
          {currentSlot.checkpoints && currentSlot.checkpoints.length > 0 && (
            <div className="space-y-2">
              {currentSlot.checkpoints.map((checkpoint, idx) => {
                const isScanned = checkpoint.completed || checkpoint.scannedAt
                const isNext = checkpoint.isNext || (!isScanned && currentSlot.checkpoints.slice(0, idx).every(c => c.completed))
                
                return (
                  <div
                    key={checkpoint.id}
                    className={`flex items-center gap-3 p-2 rounded ${
                      isNext ? 'bg-red-900/20 border border-red-700/50' : ''
                    }`}
                  >
                    <div className={`flex-shrink-0 w-6 h-6 rounded flex items-center justify-center ${
                      isScanned 
                        ? 'bg-green-500 text-white' 
                        : isNext
                        ? 'border-2 border-red-500'
                        : 'border-2 border-zinc-700'
                    }`}>
                      {isScanned && <IconCheck size={16} />}
                    </div>
                    
                    <div className="flex-1 min-w-0 flex items-center gap-2">
                      <p className={`text-sm ${isScanned ? 'text-zinc-500' : 'text-white'}`}>
                        {checkpoint.name}
                      </p>
                      {isNext && (
                        <span className="text-xs bg-red-600 text-white px-2 py-0.5 rounded font-medium whitespace-nowrap">
                          Scan now
                        </span>
                      )}
                    </div>
                    
                    {!isNext && !isScanned && nextSlotTime && (
                      <span className="text-xs text-zinc-500 whitespace-nowrap">
                        Next at {formatTime(nextSlotTime)}
                      </span>
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </div>
      )}

      {/* Slot Complete Message */}
      {isComplete && nextSlotTime && (
        <div className="p-4 rounded-lg bg-green-900/20 border border-green-700/50 mb-4">
          <div className="flex items-center gap-2 text-green-400">
            <IconCheck size={20} />
            <span className="font-medium">
              Done. Next scan at {formatTime(nextSlotTime)}
            </span>
          </div>
        </div>
      )}

      {/* Upcoming Slots */}
      {upcomingSlots.length > 0 && (
        <div className="mt-4">
          <button
            onClick={() => setShowUpcoming(!showUpcoming)}
            className="w-full flex items-center justify-between p-3 rounded-lg hover:bg-zinc-950/50 transition-colors text-sm text-zinc-400"
          >
            <span>See all upcoming slots</span>
            {showUpcoming ? <IconChevronUp size={18} /> : <IconChevronDown size={18} />}
          </button>
          
          {showUpcoming && (
            <div className="mt-2 space-y-2">
              {upcomingSlots.slice(0, 10).map((slot, idx) => (
                <div
                  key={slot.id || idx}
                  className="flex items-center gap-2 p-2 rounded bg-zinc-950/30 text-sm"
                >
                  <IconClock size={16} className="text-zinc-600" />
                  <span className="text-zinc-400">
                    {formatTime(slot.startsAt)}
                  </span>
                </div>
              ))}
              {upcomingSlots.length > 10 && (
                <p className="text-xs text-zinc-600 text-center pt-2">
                  +{upcomingSlots.length - 10} more slots
                </p>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
