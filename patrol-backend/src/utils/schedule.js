// Schedule utility - generates time slots for scheduled patrol mode
// Uses Africa/Nairobi timezone consistently (UTC+3)

function formatTimeInNairobi(date) {
  // Format time in Nairobi timezone (HH:MM format)
  const hours = date.getUTCHours().toString().padStart(2, '0')
  const minutes = date.getUTCMinutes().toString().padStart(2, '0')
  return `${hours}:${minutes}`
}

export function generateSlots({ startTime, endTime, frequencyMinutes }) {
  const slots = []
  
  // Parse time strings (format: "HH:MM")
  const [startHour, startMin] = startTime.split(':').map(Number)
  const [endHour, endMin] = endTime.split(':').map(Number)
  
  // Use a fixed reference date in UTC (represents Nairobi time)
  const refDate = new Date('2000-01-01T00:00:00.000Z')
  
  let current = new Date(refDate)
  current.setUTCHours(startHour, startMin, 0, 0)
  
  let end = new Date(refDate)
  end.setUTCHours(endHour, endMin, 0, 0)
  
  // Handle 24/7 schedules (start and end are the same)
  const is24x7 = startHour === endHour && startMin === endMin
  if (is24x7) {
    end = new Date(end.getTime() + 24 * 60 * 60 * 1000) // Full 24 hours
  }
  // Handle overnight schedules: if end time is earlier than start time, it's the next day
  else if (endHour < startHour || (endHour === startHour && endMin < startMin)) {
    end = new Date(end.getTime() + 24 * 60 * 60 * 1000) // Add 24 hours
  }
  // Also handle case where end is midnight (00:00) - treat as next day
  else if (endHour === 0 && endMin === 0) {
    end = new Date(end.getTime() + 24 * 60 * 60 * 1000)
  }
  
  while (current < end) {
    const currentTime = new Date(current)
    const nextTime = new Date(current.getTime() + frequencyMinutes * 60000)
    
    // Handle leftover time: if the next slot would extend past end time,
    // create a shorter final slot instead of dropping it
    if (nextTime > end) {
      const remainingMinutes = (end.getTime() - current.getTime()) / 60000
      // Only add if there's at least 1 minute remaining
      if (remainingMinutes >= 1) {
        slots.push({
          start: currentTime.toISOString(),
          end: end.toISOString(),
          startTime: formatTimeInNairobi(currentTime),
          endTime: formatTimeInNairobi(end),
          isPartial: true // Mark as a partial slot
        })
      }
      break
    }
    
    slots.push({
      start: currentTime.toISOString(),
      end: nextTime.toISOString(),
      startTime: formatTimeInNairobi(currentTime),
      endTime: formatTimeInNairobi(nextTime)
    })
    
    current = nextTime
  }
  
  return slots
}

// Check if a scan time falls within any scheduled slot (using time-of-day only)
// Returns { inSlot: boolean, slotStart: string, slotEnd: string, slotIndex: number }
export function isTimeInScheduledSlot(scanTime, slots) {
  // The scan time is in UTC from the server, but the schedule is in local time (Africa/Nairobi)
  // Convert to Nairobi time (UTC+3) for comparison
  const nairobiOffset = 3 * 60 * 60 * 1000 // +3 hours in ms
  const scanTimeNairobi = new Date(scanTime.getTime() + nairobiOffset)
  
  // Extract hours and minutes from scan time in Nairobi timezone
  const scanHours = scanTimeNairobi.getUTCHours()
  const scanMinutes = scanTimeNairobi.getUTCMinutes()
  const scanTotalMinutes = scanHours * 60 + scanMinutes
  
  for (let i = 0; i < slots.length; i++) {
    const slot = slots[i]
    
    // Parse slot times (these are already in HH:MM format from generateSlots)
    const [startH, startM] = slot.startTime.split(':').map(Number)
    const [endH, endM] = slot.endTime.split(':').map(Number)
    
    const startTotal = startH * 60 + startM
    const endTotal = endH * 60 + endM
    
    // Handle overnight slots
    if (endTotal <= startTotal) {
      // Slot crosses midnight
      if (scanTotalMinutes >= startTotal || scanTotalMinutes < endTotal) {
        return { inSlot: true, slotStart: slot.startTime, slotEnd: slot.endTime, slotIndex: i }
      }
    } else {
      // Normal slot within same day
      if (scanTotalMinutes >= startTotal && scanTotalMinutes < endTotal) {
        return { inSlot: true, slotStart: slot.startTime, slotEnd: slot.endTime, slotIndex: i }
      }
    }
  }
  
  // Find the closest slot for the error message
  let closestSlot = null
  let minDiff = Infinity
  
  for (const slot of slots) {
    const [startH, startM] = slot.startTime.split(':').map(Number)
    const startTotal = startH * 60 + startM
    const diff = Math.abs(scanTotalMinutes - startTotal)
    if (diff < minDiff) {
      minDiff = diff
      closestSlot = slot
    }
  }
  
  return { 
    inSlot: false, 
    slotStart: closestSlot?.startTime || '', 
    slotEnd: closestSlot?.endTime || '',
    slotIndex: -1
  }
}

// Validate schedule config
export function validateScheduleConfig({ startTime, endTime, frequencyMinutes, graceMinutes }) {
  const errors = []
  
  // Validate time format
  const timeRegex = /^([01]?[0-9]|2[0-3]):[0-5][0-9]$/
  
  if (!startTime || !timeRegex.test(startTime)) {
    errors.push('startTime must be in HH:MM format')
  }
  
  if (!endTime || !timeRegex.test(endTime)) {
    errors.push('endTime must be in HH:MM format')
  }
  
  // Parse times to check schedule duration
  if (startTime && endTime) {
    const [startHour, startMin] = startTime.split(':').map(Number)
    const [endHour, endMin] = endTime.split(':').map(Number)
    
    // Check if 24/7 schedule (start and end are the same)
    const is24x7 = startHour === endHour && startMin === endMin
    
    // Check if overnight schedule (end time is earlier than start time)
    const isOvernight = endHour < startHour || (endHour === startHour && endMin < startMin)
    const isMidnight = endHour === 0 && endMin === 0
    
    if (!is24x7 && !isOvernight && !isMidnight) {
      // Same-day schedule: validate duration (1-24 hours)
      const startMinutes = startHour * 60 + startMin
      const endMinutes = endHour * 60 + endMin
      const duration = endMinutes - startMinutes
      
      if (duration <= 0) {
        errors.push('End time must be after start time for same-day schedules')
      }
      if (duration > 1440) { // 24 hours in minutes
        errors.push('Schedule cannot exceed 24 hours')
      }
    }
  }
  
  // Validate frequency
  if (!frequencyMinutes || typeof frequencyMinutes !== 'number') {
    errors.push('frequencyMinutes is required and must be a number')
  }
  
  if (frequencyMinutes < 15) {
    errors.push('frequencyMinutes must be at least 15 minutes')
  }
  
  if (frequencyMinutes > 480) {
    errors.push('frequencyMinutes must not exceed 480 minutes (8 hours)')
  }
  
  // Validate grace period (optional, default 10 minutes)
  if (graceMinutes !== undefined) {
    if (typeof graceMinutes !== 'number') {
      errors.push('graceMinutes must be a number')
    } else if (graceMinutes < 0) {
      errors.push('graceMinutes cannot be negative')
    } else if (graceMinutes >= frequencyMinutes) {
      errors.push('graceMinutes must be shorter than frequencyMinutes')
    }
  }
  
  return errors
}

// Check if current time falls within a slot
export function isTimeInSlot(currentTime, slot) {
  const now = new Date(currentTime)
  const slotStart = new Date(slot.start)
  const slotEnd = new Date(slot.end)
  
  return now >= slotStart && now < slotEnd
}

// Get slot status based on scan
export function getSlotStatus(slot, scan) {
  if (scan && scan.result !== 'failed') {
    return 'completed'
  }
  
  // Check if slot is in the past
  const now = new Date()
  const slotEnd = new Date(slot.end)
  
  if (slotEnd < now) {
    return 'missed'
  }
  
  // Check if slot is current
  if (isTimeInSlot(now, slot)) {
    return 'in_progress'
  }
  
  return 'upcoming'
}
