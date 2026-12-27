// Convert schedule slots (time-of-day templates) to actual rounds (with dates)
// Uses Africa/Nairobi timezone consistently
import { toZonedTime, fromZonedTime } from 'date-fns-tz'

const NAIROBI_TZ = 'Africa/Nairobi'

/**
 * Create actual patrol rounds from schedule slot templates
 * @param {Array} slots - Slot templates from generateSlots (HH:MM format)
 * @param {Date} startDate - Start of the period (UTC)
 * @param {Date} endDate - End of the period (UTC)
 * @param {number} graceMinutes - Grace period in minutes
 * @returns {Array} Actual rounds with startsAt/endsAt timestamps (UTC)
 */
export function createRoundsFromSlots(slots, startDate, endDate, graceMinutes = 10) {
  const rounds = []
  
  // Convert start date to Nairobi timezone
  let currentDate = toZonedTime(startDate, NAIROBI_TZ)
  currentDate.setHours(0, 0, 0, 0)
  
  const endTimeUtc = new Date(endDate).getTime()
  
  // Generate rounds for each day until we pass endDate
  while (true) {
    for (const slot of slots) {
      // Parse slot times (they're in HH:MM format, Nairobi time)
      const [startH, startM] = slot.startTime.split(':').map(Number)
      const [endH, endM] = slot.endTime.split(':').map(Number)
      
      // Create round start time in Nairobi timezone
      const roundStartNairobi = new Date(currentDate)
      roundStartNairobi.setHours(startH, startM, 0, 0)
      
      // Convert to UTC
      const roundStart = fromZonedTime(roundStartNairobi, NAIROBI_TZ)
      
      // Create round end time in Nairobi timezone
      let roundEndNairobi = new Date(currentDate)
      roundEndNairobi.setHours(endH, endM, 0, 0)
      
      // Handle overnight slots (end time is next day)
      if (endH < startH || (endH === startH && endM <= startM)) {
        roundEndNairobi.setDate(roundEndNairobi.getDate() + 1)
      }
      
      // Convert to UTC
      let roundEnd = fromZonedTime(roundEndNairobi, NAIROBI_TZ)
      
      // Only include rounds that start before endDate and end after startDate
      if (roundStart.getTime() >= startDate.getTime() && 
          roundStart.getTime() < endDate.getTime()) {
        
        // Clip round end to assignment end if necessary
        if (roundEnd.getTime() > endDate.getTime()) {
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
    
    // Move to next day
    currentDate.setDate(currentDate.getDate() + 1)
    
    // Check if we've passed the end date (convert currentDate back to UTC for comparison)
    if (fromZonedTime(currentDate, NAIROBI_TZ).getTime() >= endTimeUtc) {
      break
    }
  }
  
  return rounds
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
 * Calculate how many rounds an assignment will have
 * @param {Date} startsAt - Assignment start
 * @param {Date} endsAt - Assignment end
 * @param {Object} scheduleConfig - Schedule configuration
 * @returns {number} Number of rounds
 */
export function calculateRoundCount(startsAt, endsAt, scheduleConfig) {
  const { generateSlots } = require('./schedule.js')
  
  const slots = generateSlots({
    startTime: scheduleConfig.startTime,
    endTime: scheduleConfig.endTime,
    frequencyMinutes: scheduleConfig.frequencyMinutes
  })
  
  const rounds = createRoundsFromSlots(slots, startsAt, endsAt, scheduleConfig.graceMinutes || 10)
  
  return rounds.length
}
