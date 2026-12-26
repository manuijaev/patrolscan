// Frontend timezone utilities for Africa/Nairobi (EAT - UTC+3)
import { format, parseISO } from 'date-fns'
import { toZonedTime, fromZonedTime } from 'date-fns-tz'

const NAIROBI_TZ = 'Africa/Nairobi'

/**
 * Convert datetime-local input value (browser local time) to Nairobi time string
 * This is what we send to the backend API
 * 
 * @param {string} datetimeLocalValue - Value from <input type="datetime-local">
 * @returns {string} ISO string interpreted as Nairobi time (without timezone suffix)
 * 
 * Example:
 *   Browser in London (GMT), user enters "2026-12-26T06:00"
 *   This function returns "2026-12-26T06:00" but tells backend to interpret it as Nairobi time
 *   Backend will convert 6 AM Nairobi -> 3 AM UTC
 */
export function datetimeLocalToNairobi(datetimeLocalValue) {
  // The input value is in browser local time
  // We need to treat it as if the user meant Nairobi time
  // So we just pass it through - the backend will interpret it as Nairobi time
  return datetimeLocalValue
}

/**
 * Convert UTC ISO string to datetime-local format (Nairobi time)
 * This is for populating form fields from backend data
 * 
 * @param {string} utcIsoString - ISO string from backend (UTC)
 * @returns {string} Format suitable for <input type="datetime-local"> showing Nairobi time
 * 
 * Example:
 *   Input: "2026-12-26T03:00:00.000Z" (3 AM UTC)
 *   Output: "2026-12-26T06:00" (6 AM Nairobi time)
 */
export function utcToDatetimeLocal(utcIsoString) {
  const utcDate = parseISO(utcIsoString)
  const nairobiDate = toZonedTime(utcDate, NAIROBI_TZ)
  return format(nairobiDate, "yyyy-MM-dd'T'HH:mm")
}

/**
 * Format a UTC ISO string as a readable Nairobi time
 * @param {string} utcIsoString - ISO string from backend (UTC)
 * @param {string} formatString - date-fns format string
 * @returns {string} Formatted Nairobi time
 */
export function formatNairobiTime(utcIsoString, formatString = 'MMM d, yyyy h:mm a') {
  const utcDate = parseISO(utcIsoString)
  const nairobiDate = toZonedTime(utcDate, NAIROBI_TZ)
  return format(nairobiDate, formatString)
}

/**
 * Get current Nairobi time as datetime-local value
 * @returns {string} Current time in datetime-local format (Nairobi time)
 */
export function getCurrentNairobiDatetimeLocal() {
  const now = new Date()
  const nairobiNow = toZonedTime(now, NAIROBI_TZ)
  return format(nairobiNow, "yyyy-MM-dd'T'HH:mm")
}

/**
 * Format duration between two times
 * @param {string} startUtc - Start time (UTC ISO string)
 * @param {string} endUtc - End time (UTC ISO string)
 * @returns {string} Duration in readable format (e.g., "8 hours")
 */
export function formatDuration(startUtc, endUtc) {
  const start = new Date(startUtc)
  const end = new Date(endUtc)
  const durationMs = end - start
  const hours = Math.floor(durationMs / (1000 * 60 * 60))
  const minutes = Math.floor((durationMs % (1000 * 60 * 60)) / (1000 * 60))
  
  if (hours === 0) {
    return `${minutes} minutes`
  } else if (minutes === 0) {
    return `${hours} ${hours === 1 ? 'hour' : 'hours'}`
  } else {
    return `${hours}h ${minutes}m`
  }
}

export const TIMEZONE = NAIROBI_TZ
