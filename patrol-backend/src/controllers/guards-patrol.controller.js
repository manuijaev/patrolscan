// Guards patrol controller - provides patrol info for guard mobile app
import Assignment from '../db/models/Assignment.js'
import AssignmentCheckpoint from '../db/models/AssignmentCheckpoint.js'
import PatrolRound from '../db/models/PatrolRound.js'
import RoundCheckpoint from '../db/models/RoundCheckpoint.js'
import Scan from '../db/models/Scan.js'
import { getCheckpointById } from '../db/models/index.js'
import { computeSlotStatus } from '../utils/rounds.js'
import { Op } from 'sequelize'

/**
 * Get current patrol info for logged-in guard.
 *
 * FREE mode response:
 *   assignment.scansToday  — count
 *   (no currentRound, no slot progress bar)
 *
 * SCHEDULED mode response:
 *   assignment.totalSlots, doneSlots, missedSlots
 *   currentSlotNumber (position by clock), currentSlot, nextSlot
 *
 * No GET-time DB writes. All statuses computed from facts.
 */
export async function getMyPatrol(req, res) {
  try {
    const guardId = req.user.id
    const now = new Date()

    // ── Find active assignment ────────────────────────────────────────────────
    // An assignment is "active" if its mode is SCHEDULED and we're within the
    // last slot's grace window, OR if mode is FREE and endsAt hasn't passed.
    // We start by looking for any in_progress or upcoming that brackets now.
    let currentAssignment = await Assignment.findOne({
      where: {
        guardId,
        status: { [Op.in]: ['in_progress', 'upcoming'] }
      },
      order: [['startsAt', 'ASC']]
    })

    // Promote upcoming → in_progress if the shift has started
    if (currentAssignment && currentAssignment.status === 'upcoming' && now >= new Date(currentAssignment.startsAt)) {
      await currentAssignment.update({ status: 'in_progress' })
      currentAssignment.status = 'in_progress'
    }

    // For SCHEDULED: stay active until last grace window closes
    if (currentAssignment && currentAssignment.status === 'in_progress') {
      const mode = currentAssignment.mode
      let shiftEnded = false

      if (mode === 'SCHEDULED') {
        const rounds = await PatrolRound.findAll({
          where: { assignmentId: currentAssignment.id, status: { [Op.notIn]: ['cancelled'] } },
          attributes: ['endsAt', 'graceMinutes']
        })
        if (rounds.length > 0) {
          const lastGraceEnd = rounds.reduce((max, r) => {
            const ge = new Date(r.endsAt).getTime() + r.graceMinutes * 60000
            return ge > max ? ge : max
          }, 0)
          shiftEnded = now > lastGraceEnd
        } else {
          shiftEnded = now > new Date(currentAssignment.endsAt)
        }
      } else {
        shiftEnded = now > new Date(currentAssignment.endsAt)
      }

      if (shiftEnded) {
        // Finalise the assignment status and clear it from active state
        const allRounds = await PatrolRound.findAll({
          where: { assignmentId: currentAssignment.id, status: { [Op.notIn]: ['cancelled'] } }
        })
        let doneCount = 0
        for (const r of allRounds) {
          const cps = await RoundCheckpoint.findAll({ where: { roundId: r.id } })
          const s = computeSlotStatus(r, cps, now)
          if (s === 'completed' || s === 'completed_late') doneCount++
        }
        const finalStatus = doneCount === allRounds.length && allRounds.length > 0
          ? 'completed'
          : doneCount > 0
            ? 'partial'
            : 'missed'
        await currentAssignment.update({ status: finalStatus })
        currentAssignment = null
      }
    }

    // If nothing active, check for an upcoming assignment
    if (!currentAssignment) {
      const upcoming = await Assignment.findOne({
        where: { guardId, status: 'upcoming', startsAt: { [Op.gt]: now } },
        order: [['startsAt', 'ASC']]
      })
      if (upcoming) {
        const checkpoints = await AssignmentCheckpoint.findAll({ where: { assignmentId: upcoming.id } })
        return res.json({
          hasAssignment: false,
          upcomingAssignment: {
            id: upcoming.id,
            startsAt: upcoming.startsAt,
            endsAt: upcoming.endsAt,
            mode: upcoming.mode,
            checkpointCount: checkpoints.length
          }
        })
      }
      return res.json({ hasAssignment: false, message: 'No active patrol assignment' })
    }

    // ── Enrich checkpoint list ────────────────────────────────────────────────
    const assignmentCheckpoints = await AssignmentCheckpoint.findAll({
      where: { assignmentId: currentAssignment.id }
    })
    const checkpointIds = assignmentCheckpoints.map(ac => ac.checkpointId)
    const checkpoints = await Promise.all(checkpointIds.map(async (cpId) => {
      const cp = await getCheckpointById(cpId)
      return {
        id: cpId,
        name: cp?.name || 'Unknown',
        location: cp?.location || '',
        latitude: cp?.latitude,
        longitude: cp?.longitude,
        allowedRadius: cp?.allowed_radius
      }
    }))

    // ── scansToday (both modes, used by FREE card) ────────────────────────────
    const nairobiOffsetMs = 3 * 60 * 60 * 1000
    const nairobiNow = new Date(now.getTime() + nairobiOffsetMs)
    const nairobiMidnight = new Date(nairobiNow)
    nairobiMidnight.setHours(0, 0, 0, 0)
    const todayStartUTC = new Date(nairobiMidnight.getTime() - nairobiOffsetMs)
    const todayEndUTC   = new Date(todayStartUTC.getTime() + 24 * 60 * 60 * 1000)
    const scansToday = await Scan.count({
      where: {
        guardId,
        result: { [Op.ne]: 'failed' },
        isAlert: { [Op.ne]: true },
        scannedAt: { [Op.gte]: todayStartUTC, [Op.lt]: todayEndUTC }
      }
    })

    // ── FREE mode: simple response ────────────────────────────────────────────
    if (currentAssignment.mode === 'FREE') {
      // For FREE, also show which checkpoints have been scanned today
      const freeRound = await PatrolRound.findOne({ where: { assignmentId: currentAssignment.id } })
      let freeCheckpoints = checkpoints
      if (freeRound) {
        const rcs = await RoundCheckpoint.findAll({ where: { roundId: freeRound.id } })
        freeCheckpoints = checkpoints.map(cp => {
          const rc = rcs.find(r => String(r.checkpointId) === String(cp.id))
          return { ...cp, scanned: rc?.scanId != null, scannedAt: rc?.scannedAt || null }
        })
      }

      return res.json({
        hasAssignment: true,
        assignment: {
          id:        currentAssignment.id,
          startsAt:  currentAssignment.startsAt,
          endsAt:    currentAssignment.endsAt,
          mode:      currentAssignment.mode,
          status:    currentAssignment.status,
          checkpoints: freeCheckpoints,
          scansToday
        },
        currentRound: null,
        nextRound:    null
      })
    }

    // ── SCHEDULED mode ────────────────────────────────────────────────────────
    const allRounds = await PatrolRound.findAll({
      where: { assignmentId: currentAssignment.id, status: { [Op.notIn]: ['cancelled'] } },
      order: [['startsAt', 'ASC']]
    })

    // Enrich with live status
    const enrichedRounds = await Promise.all(allRounds.map(async (round, idx) => {
      const rcs = await RoundCheckpoint.findAll({ where: { roundId: round.id } })
      return {
        round,
        checkpoints: rcs,
        liveStatus: computeSlotStatus(round, rcs, now),
        slotNumber: idx + 1
      }
    }))

    const totalSlots  = enrichedRounds.length
    const doneSlots   = enrichedRounds.filter(e => e.liveStatus === 'completed' || e.liveStatus === 'completed_late').length
    const missedSlots = enrichedRounds.filter(e => e.liveStatus === 'partial' || e.liveStatus === 'missed').length

    // Current slot: last open (pending) slot whose window still covers now
    const currentEntry = enrichedRounds.findLast(e => {
      const graceEnd = new Date(new Date(e.round.endsAt).getTime() + e.round.graceMinutes * 60000)
      return now >= new Date(e.round.startsAt) && now < graceEnd && e.liveStatus === 'pending'
    }) || null

    // Next slot: first future pending slot
    const nextEntry = enrichedRounds.find(e =>
      new Date(e.round.startsAt) > now && e.liveStatus === 'pending'
    ) || null

    // Build round checkpoint detail for current slot
    let currentSlotCheckpoints = []
    if (currentEntry) {
      currentSlotCheckpoints = await Promise.all(currentEntry.checkpoints.map(async rc => {
        const cp = checkpoints.find(c => String(c.id) === String(rc.checkpointId))
        return {
          id:          rc.checkpointId,
          name:        cp?.name || 'Unknown',
          scanned:     rc.scanId !== null,
          scannedAt:   rc.scannedAt,
          onTime:      rc.onTime
        }
      }))
    }

    const slotSummary = (entry) => {
      if (!entry) return null
      const { round, liveStatus } = entry
      const graceEnd = new Date(new Date(round.endsAt).getTime() + round.graceMinutes * 60000)
      return {
        slotNumber:     entry.slotNumber,
        startsAt:       round.startsAt,
        endsAt:         round.endsAt,
        graceMinutes:   round.graceMinutes,
        dueAt:          graceEnd,
        status:         liveStatus,
        isInGracePeriod: now > new Date(round.endsAt) && now < graceEnd
      }
    }

    const response = {
      hasAssignment: true,
      assignment: {
        id:          currentAssignment.id,
        startsAt:    currentAssignment.startsAt,
        endsAt:      currentAssignment.endsAt,
        mode:        currentAssignment.mode,
        status:      currentAssignment.status,
        checkpoints,
        scansToday,
        totalSlots,
        doneSlots,
        missedSlots
      },
      currentSlot: currentEntry ? {
        ...slotSummary(currentEntry),
        checkpoints: currentSlotCheckpoints
      } : null,
      // Legacy field names kept for backward compat during frontend rollout
      currentRound: currentEntry ? {
        id:             currentEntry.round.id,
        startsAt:       currentEntry.round.startsAt,
        endsAt:         currentEntry.round.endsAt,
        graceMinutes:   currentEntry.round.graceMinutes,
        status:         currentEntry.liveStatus,
        slotNumber:     currentEntry.slotNumber,
        checkpoints:    currentSlotCheckpoints,
        dueAt:          new Date(new Date(currentEntry.round.endsAt).getTime() + currentEntry.round.graceMinutes * 60000),
        isInGracePeriod: now > new Date(currentEntry.round.endsAt) &&
                         now < new Date(new Date(currentEntry.round.endsAt).getTime() + currentEntry.round.graceMinutes * 60000)
      } : null,
      nextSlot:  slotSummary(nextEntry),
      nextRound: nextEntry ? { id: nextEntry.round.id, startsAt: nextEntry.round.startsAt, endsAt: nextEntry.round.endsAt } : null,
      upcomingRounds: enrichedRounds
        .filter(e => new Date(e.round.startsAt) > now && e.liveStatus === 'pending')
        .slice(0, 20)
        .map(e => ({ id: e.round.id, startsAt: e.round.startsAt, endsAt: e.round.endsAt, slotNumber: e.slotNumber }))
    }

    res.json(response)
  } catch (error) {
    console.error('Error getting patrol info:', error)
    res.status(500).json({ error: 'Failed to get patrol info' })
  }
}

/**
 * Check if guard is authorized to scan checkpoints.
 * Simple rule: Guard must have an active assignment (in_progress or upcoming that has started).
 * Mode doesn't matter - both FREE and SCHEDULED require an assignment.
 */
export async function getScanAuthorization(req, res) {
  try {
    const guardId = req.user.id
    const now = new Date()

    // Check for ANY active assignment (in_progress or upcoming that has started)
    const activeAssignment = await Assignment.findOne({
      where: {
        guardId,
        status: { [Op.in]: ['in_progress', 'upcoming'] },
        startsAt: { [Op.lte]: now },
        endsAt: { [Op.gt]: now }
      }
    })

    if (activeAssignment) {
      return res.json({
        authorized: true,
        reason: 'Active assignment',
        assignmentId: activeAssignment.id,
        mode: activeAssignment.mode
      })
    }

    // Check for upcoming assignment
    const upcomingAssignment = await Assignment.findOne({
      where: { guardId, status: 'upcoming', startsAt: { [Op.gt]: now } },
      order: [['startsAt', 'ASC']]
    })

    if (upcomingAssignment) {
      // Format time in Nairobi timezone with date
      const startTime = upcomingAssignment.startsAt.toLocaleString('en-US', {
        timeZone: 'Africa/Nairobi',
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        hour12: true
      })
      
      return res.json({
        authorized: false,
        reason: `Your patrol starts at ${startTime}. Please wait.`,
        upcomingAt: upcomingAssignment.startsAt
      })
    }

    // No assignment at all
    return res.json({ 
      authorized: false, 
      reason: 'You are not assigned to any patrol. Contact your supervisor for assignment.' 
    })
  } catch (error) {
    console.error('Error checking scan authorization:', error)
    res.status(500).json({ error: 'Failed to check authorization' })
  }
}

/**
 * Get open rounds that this guard can scan (SCHEDULED mode only)
 */
export async function getOpenRounds(req, res) {
  try {
    const guardId = req.user.id
    const adminId = req.user.adminId || 1
    const now = new Date()

    const openRounds = await PatrolRound.findAll({
      where: {
        adminId,
        assignmentId: null,
        status: 'pending',
        startsAt: { [Op.lte]: now },
        endsAt: { [Op.gte]: now }
      },
      order: [['startsAt', 'ASC']]
    })

    if (openRounds.length === 0) {
      return res.json({ openRounds: [], message: 'No open rounds available' })
    }

    const enrichedRounds = await Promise.all(openRounds.map(async (round) => {
      const rcs = await RoundCheckpoint.findAll({ where: { roundId: round.id } })
      const checkpoints = await Promise.all(rcs.map(async (rc) => {
        const cp = await getCheckpointById(rc.checkpointId)
        return {
          id: rc.checkpointId,
          name: cp?.name || 'Unknown',
          scanned: rc.scanId !== null,
          scannedAt: rc.scannedAt
        }
      }))
      return {
        id: round.id,
        startsAt: round.startsAt,
        endsAt: round.endsAt,
        graceMinutes: round.graceMinutes,
        checkpoints,
        progress: { completed: checkpoints.filter(c => c.scanned).length, total: checkpoints.length }
      }
    }))

    res.json({ openRounds: enrichedRounds, message: `${enrichedRounds.length} open round(s) available` })
  } catch (error) {
    console.error('Error getting open rounds:', error)
    res.status(500).json({ error: 'Failed to get open rounds' })
  }
}
