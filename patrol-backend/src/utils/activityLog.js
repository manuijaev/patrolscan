/**
 * Activity log utility
 *
 * Writes audit entries in the same transaction as the change.
 * Never logs PINs, passwords, tokens or image data.
 *
 * Usage:
 *   await logActivity(transaction, {
 *     adminId,          // branch admin ID
 *     actorId,          // who performed the action (req.user.id)
 *     actorRole,        // req.user.role
 *     action,           // e.g. 'assignment.create'
 *     targetType,       // e.g. 'assignment'
 *     targetId,         // ID of the affected record (checkpoint IDs are strings)
 *     details,          // safe object — no PINs/passwords
 *     reason            // optional justification (required for cancellations)
 *   })
 */

import ActivityLog from '../db/models/ActivityLog.js'

// Fields that must never appear in the details JSONB
const FORBIDDEN_KEYS = new Set([
  'pin', 'pinplaintext', 'pin_plaintext', 'password', 'hashedpin',
  'resettoken', 'pinresettoken', 'invitetoken', 'token', 'secret'
])

function sanitise(obj) {
  if (!obj || typeof obj !== 'object') return obj
  if (Array.isArray(obj)) return obj.map(sanitise)

  return Object.fromEntries(
    Object.entries(obj)
      .filter(([k]) => !FORBIDDEN_KEYS.has(k.toLowerCase()))
      .map(([k, v]) => [k, sanitise(v)])
  )
}

export async function logActivity(transaction, {
  adminId,
  actorId,
  actorRole,
  action,
  targetType = null,
  targetId   = null,
  details    = {},
  reason     = null
}) {
  if (!adminId || !actorId || !actorRole || !action) {
    // Don't throw — a logging failure should never break the main operation,
    // but we surface the warning so it shows up in server logs.
    console.warn('[activityLog] Missing required fields:', { adminId, actorId, actorRole, action })
    return null
  }

  try {
    return await ActivityLog.create({
      adminId,
      actorId,
      actorRole,
      action,
      targetType,
      targetId: targetId ? String(targetId) : null,
      details:  sanitise(details),
      reason
    }, { transaction })
  } catch (err) {
    // Log the error but never surface it to the caller
    console.error('[activityLog] Failed to write entry:', err.message)
    return null
  }
}
