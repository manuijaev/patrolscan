// Convert schedule slots (time-of-day templates) to actual rounds (with dates)
// Uses Africa/Nairobi timezone consistently
import { toZonedTime, fromZonedTime } from 'date-fns-tz'
import { generateSlots } from './schedule.js'

const NAIROBI_TZ = 'Africa/Nairobi'

/**
 * Create actual patrol rounds from schedule slot templates.
 *
 * Returns { rounds, warnings } where warnings is an array of human-readable
 * strings for misalignments the supervisor should be told about:
 *   - shift start doesn't land on a slot boundary
 *   - shift end doesn't land on a slot boundary (causes a clipped final slot)
 *
 * @param {Array}  slots        Slot templates from generateSlots (HH:MM format)
 * @param {Date}   startDate    Start of the period (UTC)
 * @param {Date}   endDate      End of the period (UTC)
 * @param {number} graceMinutes Grace period in minutes
 * @returns {{ rounds: Array, warnings: string[] }}
 */
export function createRoundsFromSlots(slots, startDate, endDate, graceMinutes = 10) {
  const rounds = []
  const warnings = []

  // Convert start date to Nairobi timezone
  let currentDate = toZonedTime(startDate, NAIROBI_TZ)
  currentDate.setHours(0, 0, 0, 0)

  const endTimeUtc = new Date(endDate).getTime()

  // Check shift-start alignment: does startDate fall exactly on a slot start?
  const startNairobi = toZonedTime(startDate, NAIROBI_TZ)
  const startHour = startNairobi.getHours()
  const startMin = startNairobi.getMinutes()
  const startOnBoundary = slots.some(s => {
    const [sh, sm] = s.startTime.split(':').map(Number)
    return sh === startHour && sm === startMin
  })
  if (!startNairobi.getSeconds() === 0 || !startOnBoundary) {
    const fmt = `${String(startHour).padStart(2,'0')}:${String(startMin).padStart(2,'0')}`
    warnings.push(
      `Shift starts at ${fmt} EAT which does not align with any slot boundary. ` +
      `The first slot will start at the next slot boundary after ${fmt}.`
    )
  }

  let clippedFinalSlot = false

  // Generate rounds for each day until we pass endDate
  while (true) {
    for (const slot of slots) {
      const [startH, startM] = slot.startTime.split(':').map(Number)
      const [endH, endM] = slot.endTime.split(':').map(Number)

      const roundStartNairobi = new Date(currentDate)
      roundStartNairobi.setHours(startH, startM, 0, 0)
      const roundStart = fromZonedTime(roundStartNairobi, NAIROBI_TZ)

      let roundEndNairobi = new Date(currentDate)
      roundEndNairobi.setHours(endH, endM, 0, 0)
      if (endH < startH || (endH === startH && endM <= startM)) {
        roundEndNairobi.setDate(roundEndNairobi.getDate() + 1)
      }
      let roundEnd = fromZonedTime(roundEndNairobi, NAIROBI_TZ)

      if (
        roundStart.getTime() >= startDate.getTime() &&
        roundStart.getTime() < endDate.getTime()
      ) {
        if (roundEnd.getTime() > endDate.getTime()) {
          // Clip and record warning (only warn once)
          if (!clippedFinalSlot) {
            const endNairobi = toZonedTime(endDate, NAIROBI_TZ)
            const endH2 = endNairobi.getHours()
            const endM2 = endNairobi.getMinutes()
            const fmtEnd = `${String(endH2).padStart(2,'0')}:${String(endM2).padStart(2,'0')}`
            const slotEndNairobi = toZonedTime(roundEnd, NAIROBI_TZ)
            const slotEndH = slotEndNairobi.getHours()
            const slotEndM = slotEndNairobi.getMinutes()
            const fmtSlotEnd = `${String(slotEndH).padStart(2,'0')}:${String(slotEndM).padStart(2,'0')}`
            warnings.push(
              `Shift ends at ${fmtEnd} EAT which does not align with a slot boundary ` +
              `(next boundary: ${fmtSlotEnd} EAT). ` +
              `The last slot is clipped to ${fmtEnd}; consider ending the shift at ${fmtSlotEnd}.`
            )
            clippedFinalSlot = true
          }
          roundEnd = new Date(endDate)
        }

        rounds.push({
          startsAt: roundStart,
          endsAt: roundEnd,
          graceMinutes,
          slotIndex: slots.indexOf(slot)
        })
      }
    }

    currentDate.setDate(currentDate.getDate() + 1)
    if (fromZonedTime(currentDate, NAIROBI_TZ).getTime() >= endTimeUtc) break
  }

  return { rounds, warnings }
}

/**
 * Find which slot a given timestamp falls into
 * @param {Date} timestamp - The time to check
 * @param {Array} slots - Slot templates
 * @returns {Object|null} Slot info or null if not in any slot
 */
export function findSlotForTime(timestamp, slots) {
  const time = new Date(timestamp)
  const hours = time.getHours()
  const minutes = time.getMinutes()
  const totalMinutes = hours * 60 + minutes
  
  for (let i = 0; i < slots.length; i++) {
    const slot = slots[i]
    const [startH, startM] = slot.startTime.split(':').map(Number)
    const [endH, endM] = slot.endTime.split(':').map(Number)
    
    const startTotal = startH * 60 + startM
    let endTotal = endH * 60 + endM
    
    // Handle overnight slots
    if (endTotal <= startTotal) {
      endTotal += 24 * 60 // Add 24 hours
      
      if (totalMinutes >= startTotal || totalMinutes < (endTotal - 24 * 60)) {
        return { slot, index: i }
      }
    } else {
      if (totalMinutes >= startTotal && totalMinutes < endTotal) {
        return { slot, index: i }
      }
    }
  }
  
  return null
}

/**
 * Calculate how many rounds an assignment will have.
 * Returns { count, warnings } so callers can surface alignment warnings.
 */
export function calculateRoundCount(startsAt, endsAt, scheduleConfig) {
  const slots = generateSlots({
    startTime: scheduleConfig.startTime,
    endTime: scheduleConfig.endTime,
    frequencyMinutes: scheduleConfig.frequencyMinutes
  })

  const { rounds, warnings } = createRoundsFromSlots(
    slots,
    startsAt,
    endsAt,
    scheduleConfig.graceMinutes || 10
  )

  return { count: rounds.length, warnings }
}
