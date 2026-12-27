// Timezone utilities for Africa/Nairobi
import { format, parseISO } from 'date-fns'
import { formatInTimeZone, utcToZonedTime, zonedTimeToUtc } from 'date-fns-tz'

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
    const nairobiDate = utcToZonedTime(date, NAIROBI_TZ)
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
    return zonedTimeToUtc(localDate, NAIROBI_TZ)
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
  return utcToZonedTime(new Date(), NAIROBI_TZ)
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
