// Timezone utilities for Africa/Nairobi (EAT - UTC+3)
import { toZonedTime, fromZonedTime, format } from 'date-fns-tz'

const NAIROBI_TZ = 'Africa/Nairobi'

/**
 * Convert a Nairobi datetime string to UTC Date object
 * @param {string} nairobiDateTimeString - ISO string interpreted as Nairobi time
 * @returns {Date} UTC Date object
 * 
 * Example:
 *   Input: "2026-12-26T06:00:00" (6 AM Nairobi time)
 *   Output: Date object representing 2026-12-26T03:00:00Z (3 AM UTC)
 */
export function nairobiToUtc(nairobiDateTimeString) {
  // Parse the string as if it's in Nairobi timezone
  return fromZonedTime(nairobiDateTimeString, NAIROBI_TZ)
}

/**
 * Convert a UTC Date to Nairobi time Date object
 * @param {Date} utcDate - UTC Date object
 * @returns {Date} Date object representing Nairobi time
 * 
 * Example:
 *   Input: Date representing 2026-12-26T03:00:00Z
 *   Output: Date object representing 2026-12-26T06:00:00 Nairobi time
 */
export function utcToNairobi(utcDate) {
  return toZonedTime(utcDate, NAIROBI_TZ)
}

/**
 * Format a UTC date as Nairobi time string
 * @param {Date} utcDate - UTC Date object
 * @param {string} formatString - date-fns format string
 * @returns {string} Formatted Nairobi time
 * 
 * Example:
 *   formatInNairobi(new Date(), 'yyyy-MM-dd HH:mm:ss')
 */
export function formatInNairobi(utcDate, formatString = 'yyyy-MM-dd HH:mm:ss') {
  return format(utcDate, formatString, { timeZone: NAIROBI_TZ })
}

/**
 * Get current time in Nairobi timezone
 * @returns {Date} Current date/time as Nairobi time
 */
export function getNairobiNow() {
  return toZonedTime(new Date(), NAIROBI_TZ)
}

/**
 * Parse HH:MM time string and apply to a date in Nairobi timezone
 * @param {Date} date - Base date
 * @param {string} timeString - Time in HH:MM format (Nairobi time)
 * @returns {Date} UTC Date object with the specified Nairobi time
 * 
 * Example:
 *   setNairobiTime(new Date('2026-12-26'), '06:00')
 *   Returns: Date representing 2026-12-26T06:00:00 Nairobi = 2026-12-26T03:00:00 UTC
 */
export function setNairobiTime(date, timeString) {
  const [hours, minutes] = timeString.split(':').map(Number)
  
  // Get the date in Nairobi timezone
  const nairobiDate = toZonedTime(date, NAIROBI_TZ)
  
  // Set hours and minutes in Nairobi time
  nairobiDate.setHours(hours, minutes, 0, 0)
  
  // Convert back to UTC
  return fromZonedTime(nairobiDate, NAIROBI_TZ)
}

/**
 * Create a date range in Nairobi timezone
 * @param {Date} startDate - Start date
 * @param {Date} endDate - End date
 * @param {string} startTime - Start time in HH:MM (Nairobi)
 * @param {string} endTime - End time in HH:MM (Nairobi)
 * @returns {Object} { start: Date (UTC), end: Date (UTC) }
 */
export function createNairobiDateRange(startDate, endDate, startTime, endTime) {
  const start = setNairobiTime(startDate, startTime)
  let end = setNairobiTime(endDate, endTime)
  
  // Handle overnight ranges
  if (end <= start) {
    // Add one day
    const nextDay = new Date(endDate)
    nextDay.setDate(nextDay.getDate() + 1)
    end = setNairobiTime(nextDay, endTime)
  }
  
  return { start, end }
}

/**
 * Convert datetime-local input value to UTC Date
 * The datetime-local input sends a string without timezone info,
 * which the browser interprets as local time. We need to treat it as Nairobi time.
 * 
 * @param {string} datetimeLocalValue - Value from <input type="datetime-local">
 * @returns {Date} UTC Date object
 * 
 * Example:
 *   Input from form: "2026-12-26T06:00"
 *   We want: 6 AM Nairobi time = 3 AM UTC
 *   Output: Date representing 2026-12-26T03:00:00.000Z
 */
export function datetimeLocalToUtc(datetimeLocalValue) {
  // The value is like "2026-12-26T06:00"
  // We interpret this as Nairobi time and convert to UTC
  return nairobiToUtc(datetimeLocalValue)
}

/**
 * Convert UTC Date to datetime-local input value (Nairobi time)
 * @param {Date} utcDate - UTC Date object
 * @returns {string} Format suitable for <input type="datetime-local">
 * 
 * Example:
 *   Input: Date representing 2026-12-26T03:00:00.000Z (3 AM UTC)
 *   Output: "2026-12-26T06:00" (6 AM Nairobi time)
 */
export function utcToDatetimeLocal(utcDate) {
  return format(utcDate, "yyyy-MM-dd'T'HH:mm", { timeZone: NAIROBI_TZ })
}

export const TIMEZONE = NAIROBI_TZ
