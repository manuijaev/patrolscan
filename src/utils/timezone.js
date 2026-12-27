// Timezone utilities for Africa/Nairobi
import { format, parseISO } from 'date-fns'
import { formatInTimeZone, toZonedTime, fromZonedTime } from 'date-fns-tz'

const NAIROBI_TZ = 'Africa/Nairobi'

/**
 * Format a UTC date as Nairobi time
 * @param {string|Date} utcDate 
 * @param {string} formatStr - date-fns format string
 * @returns {string}
 */
export function formatNairobiTime(utcDate, formatStr = 'dd MMM HH:mm') {
  if (!utcDate) return '--'
  
  try {
    const date = typeof utcDate === 'string' ? parseISO(utcDate) : utcDate
    return formatInTimeZone(date, NAIROBI_TZ, formatStr)
  } catch (error) {
    console.error('Error formatting Nairobi time:', error)
    return '--'
  }
}

/**
 * Format a date/time range in Nairobi time
 * @param {string|Date} start 
 * @param {string|Date} end 
 * @returns {string} e.g., "27 Dec 09:38 - 31 Dec 09:37"
 */
export function formatNairobiRange(start, end) {
  if (!start || !end) return '--'
  
  try {
    const startStr = formatNairobiTime(start, 'dd MMM HH:mm')
    const endStr = formatNairobiTime(end, 'dd MMM HH:mm')
    return `${startStr} - ${endStr}`
  } catch (error) {
    console.error('Error formatting range:', error)
    return '--'
  }
}

/**
 * Format full date and time for datetime-local input
 * @param {string|Date} utcDate 
 * @returns {string} e.g., "2026-12-27T09:38"
 */
export function formatForDateTimeLocal(utcDate) {
  if (!utcDate) return ''
  
  try {
    const date = typeof utcDate === 'string' ? parseISO(utcDate) : utcDate
    const nairobiDate = toZonedTime(date, NAIROBI_TZ)
    return format(nairobiDate, "yyyy-MM-dd'T'HH:mm")
  } catch (error) {
    console.error('Error formatting for datetime-local:', error)
    return ''
  }
}

/**
 * Convert datetime-local input value to UTC
 * @param {string} localDateTimeStr - e.g., "2026-12-27T09:38"
 * @returns {Date} UTC Date object
 */
export function dateTimeLocalToUTC(localDateTimeStr) {
  if (!localDateTimeStr) return null
  
  try {
    // Parse the local string as if it's in Nairobi timezone
    const localDate = new Date(localDateTimeStr)
    return fromZonedTime(localDate, NAIROBI_TZ)
  } catch (error) {
    console.error('Error converting to UTC:', error)
    return null
  }
}

/**
 * Calculate duration between two dates
 * @param {string|Date} start 
 * @param {string|Date} end 
 * @returns {Object} { hours: number, days: number, text: string }
 */
export function calculateDuration(start, end) {
  if (!start || !end) return { hours: 0, days: 0, text: '--' }
  
  try {
    const startDate = typeof start === 'string' ? parseISO(start) : start
    const endDate = typeof end === 'string' ? parseISO(end) : end
    
    const durationMs = endDate - startDate
    const hours = durationMs / (1000 * 60 * 60)
    const days = Math.floor(hours / 24)
    
    let text = ''
    if (days > 0) {
      text = `${days} day${days > 1 ? 's' : ''}`
      const remainingHours = Math.round(hours % 24)
      if (remainingHours > 0) {
        text += ` ${remainingHours} hr${remainingHours > 1 ? 's' : ''}`
      }
    } else {
      text = `${Math.round(hours)} hr${Math.round(hours) !== 1 ? 's' : ''}`
    }
    
    return { hours, days, text }
  } catch (error) {
    console.error('Error calculating duration:', error)
    return { hours: 0, days: 0, text: '--' }
  }
}

/**
 * Get current time in Nairobi
 * @returns {Date}
 */
export function getNairobiNow() {
  return toZonedTime(new Date(), NAIROBI_TZ)
}

/**
 * Check if a date is in the past (Nairobi time)
 * @param {string|Date} date 
 * @returns {boolean}
 */
export function isInPast(date) {
  if (!date) return false
  
  try {
    const checkDate = typeof date === 'string' ? parseISO(date) : date
    const now = new Date()
    return checkDate < now
  } catch (error) {
    return false
  }
}

/**
 * Format closesAt with grace period info for SCHEDULED assignments
 * Shows: "Ends 14:30 · scans accepted until 14:40"
 * Includes date when closesAt crosses midnight
 * 
 * @param {string|Date} endsAt - Assignment end time
 * @param {string|Date} closesAt - When scans are no longer accepted (endsAt + grace)
 * @returns {string}
 */
export function formatClosesAt(endsAt, closesAt) {
  if (!endsAt || !closesAt) return ''
  
  try {
    const endsDate = typeof endsAt === 'string' ? parseISO(endsAt) : endsAt
    const closesDate = typeof closesAt === 'string' ? parseISO(closesAt) : closesAt
    
    // Format shift end time
    const endsTime = formatNairobiTime(endsDate, 'HH:mm')
    
    // Check if closesAt is on a different day
    const endsDay = formatInTimeZone(endsDate, NAIROBI_TZ, 'yyyy-MM-dd')
    const closesDay = formatInTimeZone(closesDate, NAIROBI_TZ, 'yyyy-MM-dd')
    
    const crossesMidnight = endsDay !== closesDay
    
    // Format closes time (with date if it crosses midnight)
    const closesTime = crossesMidnight
      ? formatNairobiTime(closesDate, 'dd MMM, HH:mm')
      : formatNairobiTime(closesDate, 'HH:mm')
    
    // Check if there's actually a grace period
    if (endsDate.getTime() === closesDate.getTime()) {
      // No grace period
      return `Ends ${endsTime}`
    }
    
    return `Ends ${endsTime} · scans accepted until ${closesTime}`
  } catch (error) {
    console.error('Error formatting closesAt:', error)
    return ''
  }
}
