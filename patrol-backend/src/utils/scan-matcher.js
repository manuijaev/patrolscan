// Scan-to-round matching logic
import PatrolRound from '../db/models/PatrolRound.js'
import RoundCheckpoint from '../db/models/RoundCheckpoint.js'
import Assignment from '../db/models/Assignment.js'
import { Op } from 'sequelize'

/**
 * Find which round a scan should count for.
 *
 * SCHEDULED mode rules:
 *   - Only unfilled slots are candidates (each slot accepts exactly one scan per checkpoint).
 *   - Among unfilled slots whose window (startsAt … endsAt + graceMinutes) covers the scan,
 *     prefer the slot that **started most recently before the scan time** (i.e. highest startsAt
 *     that is still <= scanTime). This correctly sends a 14:22 scan to the 14:15 slot rather
 *     than re-filling the already-completed 14:00 slot.
 *   - Own assignment rounds beat open rounds at equal startsAt.
 *
 * FREE mode rules:
 *   - The same checkpoint can be scanned multiple times; already-filled slots remain candidates
 *     so the latest scan always overwrites the round_checkpoint record.
 *   - Use earliest endsAt as tiebreaker (original behaviour).
 *
 * Returns sorted candidate list; first element is the best match.
 */
export async function findCandidateRounds(guardId, checkpointId, scannedAt, adminId) {
  const scanTime = new Date(scannedAt)

  // Pull assignments that were active at scan time
  const assignments = await Assignment.findAll({
    where: {
      adminId,
      guardId,
      status: { [Op.notIn]: ['cancelled'] },
      startsAt: { [Op.lte]: scanTime },
      endsAt: { [Op.gte]: scanTime }
    }
  })

  const assignmentIds = assignments.map(a => a.id)

  // Determine mode: if any active assignment is SCHEDULED, use SCHEDULED rules.
  // (Assignments for one guard within a time window should all share a mode in practice.)
  const hasScheduled = assignments.some(a => a.mode === 'SCHEDULED')

  // Assigned rounds
  const assignedRounds = assignmentIds.length
    ? await PatrolRound.findAll({
        where: {
          assignmentId: { [Op.in]: assignmentIds },
          status: { [Op.ne]: 'cancelled' }
        }
      })
    : []

  // Open rounds (unassigned, any guard can count)
  const openRounds = await PatrolRound.findAll({
    where: {
      adminId,
      assignmentId: null,
      status: { [Op.ne]: 'cancelled' }
    }
  })

  const allRounds = [...assignedRounds, ...openRounds]
  const candidates = []

  for (const round of allRounds) {
    const roundStart = new Date(round.startsAt)
    const roundEnd = new Date(round.endsAt)
    const graceEnd = new Date(roundEnd.getTime() + round.graceMinutes * 60000)

    // Scan must fall inside [roundStart, graceEnd)
    if (scanTime < roundStart || scanTime >= graceEnd) continue

    const roundCheckpoint = await RoundCheckpoint.findOne({
      where: {
        roundId: round.id,
        checkpointId: String(checkpointId)
      }
    })

    if (!roundCheckpoint) continue

    const isOwnRound = round.assignmentId !== null
    const isOnTime = scanTime < roundEnd
    const alreadyFilled = roundCheckpoint.scanId !== null

    // SCHEDULED mode: skip slots that are already filled.
    // The scan belongs to the first unfilled slot it falls in.
    if (hasScheduled && isOwnRound && alreadyFilled) continue

    candidates.push({
      round,
      roundCheckpoint,
      isOwnRound,
      isOnTime,
      alreadyFilled,
      startsAt: roundStart,
      endsAt: roundEnd
    })
  }

  if (hasScheduled) {
    // For SCHEDULED: prefer latest slot start (most recent slot that opened before scan).
    // Own rounds before open rounds; among equal, latest startsAt wins.
    candidates.sort((a, b) => {
      if (a.isOwnRound !== b.isOwnRound) return a.isOwnRound ? -1 : 1
      return b.startsAt.getTime() - a.startsAt.getTime()
    })
  } else {
    // FREE: allow already-filled slots; prefer earliest endsAt (original behaviour).
    candidates.sort((a, b) => {
      if (a.isOwnRound !== b.isOwnRound) return a.isOwnRound ? -1 : 1
      return a.endsAt.getTime() - b.endsAt.getTime()
    })
  }

  return candidates
}

/**
 * Determine why a scan doesn't match any round.
 * Returns a flag string: 'duplicate' | 'off_route' | 'outside_window' | 'not_your_assignment'
 */
export async function determineScanFlag(guardId, checkpointId, scannedAt, adminId) {
  const scanTime = new Date(scannedAt)

  const assignments = await Assignment.findAll({
    where: {
      adminId,
      guardId,
      status: { [Op.notIn]: ['cancelled'] }
    }
  })

  // Recent duplicate check (within 5 minutes, same guard + checkpoint)
  const { Scan } = await import('../db/models/index.js')
  const recentScan = await Scan.findOne({
    where: {
      guardId,
      checkpointId,
      scannedAt: {
        [Op.between]: [
          new Date(scanTime.getTime() - 5 * 60000),
          new Date(scanTime.getTime() + 5 * 60000)
        ]
      }
    },
    order: [['scannedAt', 'DESC']]
  })

  if (recentScan) return 'duplicate'

  // Check if checkpoint belongs to any of the guard's assignments
  const { AssignmentCheckpoint } = await import('../db/models/index.js')
  const isAssigned = assignments.length
    ? await AssignmentCheckpoint.findOne({
        where: {
          assignmentId: { [Op.in]: assignments.map(a => a.id) },
          checkpointId: String(checkpointId)
        }
      })
    : null

  if (!isAssigned) {
    // Check open rounds
    const openRounds = await PatrolRound.findAll({
      where: {
        adminId,
        assignmentId: null,
        status: { [Op.ne]: 'cancelled' }
      }
    })

    for (const round of openRounds) {
      const rc = await RoundCheckpoint.findOne({
        where: { roundId: round.id, checkpointId: String(checkpointId) }
      })
      if (rc) return 'outside_window' // Checkpoint exists in open round but time didn't match
    }

    return 'off_route'
  }

  // Checkpoint is assigned but no time window matched
  return 'outside_window'
}

/**
 * Process a scan and match it to a round.
 * Returns { matched, round?, roundCheckpoint?, onTime?, flag? }
 */
export async function matchScanToRound(guardId, checkpointId, scannedAt, adminId, transaction) {
  const candidates = await findCandidateRounds(guardId, checkpointId, scannedAt, adminId)

  if (candidates.length === 0) {
    const flag = await determineScanFlag(guardId, checkpointId, scannedAt, adminId)
    return { matched: false, flag }
  }

  const best = candidates[0]
  return {
    matched: true,
    round: best.round,
    roundCheckpoint: best.roundCheckpoint,
    onTime: best.isOnTime
  }
}
