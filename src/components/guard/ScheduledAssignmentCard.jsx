import { useState } from 'react'
import { IconCheck, IconClock, IconChevronDown, IconChevronUp, IconAlertCircle } from '@tabler/icons-react'
import { formatClosesAt } from '../../utils/timezone'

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

  const currentSlot   = patrolData?.currentSlot ?? patrolData?.currentRound  // server provides slotNumber
  const upcomingSlots = patrolData?.upcomingRounds || []

  // All slot counts come from the server — no local derivation
  const totalSlots  = patrolData?.assignment?.totalSlots  ?? assignment?.totalSlots  ?? assignment?.totalRounds  ?? 0
  const doneSlots   = patrolData?.assignment?.doneSlots   ?? assignment?.doneSlots   ?? 0
  const missedSlots = patrolData?.assignment?.missedSlots ?? assignment?.missedSlots ?? 0
  // Slot position: by the clock, 1-based
  const slotNumber  = currentSlot?.slotNumber ?? null

  // Status from server
  const isInGracePeriod = currentSlot?.isInGracePeriod === true
  const graceEndsAt     = currentSlot?.dueAt
  const isComplete      = currentSlot?.status === 'completed' || currentSlot?.status === 'completed_late'
  const nextSlotTime    = upcomingSlots[0]?.startsAt ?? patrolData?.nextSlot?.startsAt

  return (
    <div className="bg-zinc-900 rounded-xl p-5 border border-zinc-800">
      {/* Shift Info */}
      <div className="mb-4">
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-2 text-zinc-400 text-sm">
            <IconClock size={16} />
            <span>
              {formatDateTime(assignment?.startsAt)} - {formatDateTime(assignment?.endsAt)}
            </span>
          </div>
          {assignment?.closesAt && (
            <div className="text-xs text-zinc-500 pl-6">
              {formatClosesAt(assignment.endsAt, assignment.closesAt)}
            </div>
          )}
        </div>
      </div>
      
      {/* Progress Summary */}
      <div className="mb-4 pb-4 border-b border-zinc-800">
        <div className="flex items-center gap-4 text-sm">
          <div>
            <span className="text-green-500 font-semibold">{doneSlots}</span>
            <span className="text-zinc-400"> done</span>
          </div>
          {missedSlots > 0 && (
            <>
              <span className="text-zinc-700">·</span>
              <div>
                <span className="text-red-500 font-semibold">{missedSlots}</span>
                <span className="text-zinc-400"> missed</span>
              </div>
            </>
          )}
          <span className="text-zinc-700">·</span>
          <div>
            <span className="text-zinc-300 font-semibold">{totalSlots - doneSlots - missedSlots}</span>
            <span className="text-zinc-400"> remaining</span>
          </div>
        </div>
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
              {currentSlot.checkpoints.map((checkpoint) => {
                // Use server-computed scanned status only — no local derivation
                const isScanned = checkpoint.scanned || checkpoint.completed || checkpoint.scannedAt
                
                return (
                  <div
                    key={checkpoint.id}
                    className="flex items-center gap-3 p-2 rounded"
                  >
                    <div className={`flex-shrink-0 w-6 h-6 rounded flex items-center justify-center ${
                      isScanned 
                        ? 'bg-green-500 text-white' 
                        : 'border-2 border-zinc-700'
                    }`}>
                      {isScanned && <IconCheck size={16} />}
                    </div>
                    
                    <div className="flex-1 min-w-0">
                      <p className={`text-sm ${isScanned ? 'text-zinc-500' : 'text-white'}`}>
                        {checkpoint.name}
                      </p>
                    </div>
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
        <div className="mt-4 border border-zinc-800 rounded-lg overflow-hidden">
          <button
            onClick={() => setShowUpcoming(!showUpcoming)}
            className="w-full flex items-center justify-between p-4 hover:bg-zinc-900 active:bg-zinc-800 transition-colors text-sm text-zinc-400 cursor-pointer touch-manipulation"
            type="button"
          >
            <span className="font-medium">See all upcoming slots</span>
            {showUpcoming ? <IconChevronUp size={20} /> : <IconChevronDown size={20} />}
          </button>
          
          {showUpcoming && (
            <div className="border-t border-zinc-800 p-3 space-y-2 bg-zinc-950/30">
              {upcomingSlots.slice(0, 10).map((slot, idx) => (
                <div
                  key={slot.id || idx}
                  className="flex items-center gap-2 p-2 rounded bg-zinc-900 text-sm"
                >
                  <IconClock size={16} className="text-zinc-500" />
                  <span className="text-zinc-300">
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
