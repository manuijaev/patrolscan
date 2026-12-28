// Scans controller
import { 
  getAllScans, 
  createScan as dbCreateScan, 
  getScansByGuardId, 
  getScansByCheckpointId,
  getScansByDateRange as getScansByDateRangeDb,
  deleteScan,
  deleteScansByIds,
  getCheckpointById,
  getAllCheckpoints,
  getGuardsWithCheckpoints,
  getAdminById,
  getGuardById
} from '../db/models/index.js'
import { getGuardWithCheckpoints } from '../db/models/index.js'
import { getBranchAdminId, getAccessibleGuardIds, filterScansByGuardIds } from '../utils/access.js'
import { generateSlots, isTimeInScheduledSlot } from '../utils/schedule.js'
import { matchScanToRound } from '../utils/scan-matcher.js'
import { updateRoundStatus } from '../utils/rounds.js'
import Assignment from '../db/models/Assignment.js'
import PatrolRound from '../db/models/PatrolRound.js'
import RoundCheckpoint from '../db/models/RoundCheckpoint.js'
import sequelize from '../db/config.js'
import { Op } from 'sequelize'

function toRad(value) {
  return (value * Math.PI) / 180
}

function haversineDistanceMeters(lat1, lon1, lat2, lon2) {
  const earthRadius = 6371000
  const dLat = toRad(lat2 - lat1)
  const dLon = toRad(lon2 - lon1)
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2)
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
  return earthRadius * c
}

async function enrichScansWithRoundData(scans) {
  // Get all scan IDs
  const scanIds = scans.map(s => s.id).filter(Boolean)
  if (scanIds.length === 0) return scans
  
  // Fetch round checkpoint links for these scans
  const roundCheckpoints = await RoundCheckpoint.findAll({
    where: {
      scanId: { [Op.in]: scanIds }
    }
  })
  
  // Map scan ID to round ID
  const scanToRound = new Map()
  roundCheckpoints.forEach(rc => {
    scanToRound.set(rc.scanId, {
      roundId: rc.roundId,
      onTime: rc.onTime
    })
  })
  
  // Get round IDs
  const roundIds = [...new Set(roundCheckpoints.map(rc => rc.roundId))]
  
  if (roundIds.length === 0) return scans
  
  // Fetch rounds with assignments
  const rounds = await PatrolRound.findAll({
    where: {
      id: { [Op.in]: roundIds }
    },
    include: [{
      model: Assignment,
      as: 'assignment',
      required: false
    }]
  })
  
  // Map round ID to assignment mode
  const roundToMode = new Map()
  rounds.forEach(round => {
    if (round.assignment) {
      roundToMode.set(round.id, round.assignment.mode)
    }
  })
  
  // Enrich scans with mode
  return scans.map(scan => {
    const scanObj = scan?.toJSON ? scan.toJSON() : scan
    const roundInfo = scanToRound.get(scanObj.id)
    
    if (roundInfo) {
      const mode = roundToMode.get(roundInfo.roundId)
      return {
        ...scanObj,
        roundId: roundInfo.roundId,
        onTime: roundInfo.onTime,
        assignmentMode: mode || null
      }
    }
    
    return scanObj
  })
}

function enrichScansWithNames(scans, guards, checkpoints) {
  const guardNameById = new Map(guards.map(g => [String(g.id), g.name]))
  const checkpointNameById = new Map(checkpoints.map(cp => [String(cp.id), cp.name]))

  return scans.map(scan => {
    const item = scan?.toJSON ? scan.toJSON() : scan
    const guardName = guardNameById.get(String(item.guardId)) || 'Unknown Guard'
    const checkpointName = checkpointNameById.get(String(item.checkpointId)) || 'Unknown Checkpoint'
    
    return {
      ...item,
      guardName,
      checkpointName,
    }
  })
}

async function getAccessibleGuards(req) {
  const branchAdminId = await getBranchAdminId(req.user)
  const accessibleIds = await getAccessibleGuardIds(req.user, branchAdminId)
  const allGuards = await getGuardsWithCheckpoints()
  const guards = allGuards.filter(g => accessibleIds.includes(g.id))
  return {
    guards,
    guardIds: new Set(accessibleIds)
  }
}

async function validateAndPersistScan({ guardId, payload, transaction }) {
  const { checkpointId, location, failureReason, scannedAt, timestamp, latitude, longitude, accuracy, clientScanId } = payload

  if (!checkpointId) {
    return {
      ok: false,
      status: 400,
      body: { message: 'checkpointId is required' }
    }
  }

  const guard = await getGuardWithCheckpoints(guardId)
  const isDesignated = guard && guard.assignedCheckpoints &&
    guard.assignedCheckpoints.some(cpId => String(cpId) === String(checkpointId))

  // ============================================================
  // AUTHORIZATION CHECK: Guard must be assigned to this checkpoint
  // ============================================================
  if (!isDesignated) {
    return {
      ok: false,
      status: 403,
      body: {
        authorized: false,
        designated: false,
        message: 'You are not assigned to this checkpoint. Contact your supervisor.'
      }
    }
  }

  const checkpoint = await getCheckpointById(checkpointId)
  if (!checkpoint) {
    return {
      ok: false,
      status: 404,
      body: {
        designated: false,
        message: 'Checkpoint not found'
      }
    }
  }

  const checkpointLat = Number(checkpoint.latitude)
  const checkpointLon = Number(checkpoint.longitude)
  const allowedRadius = Number(checkpoint.allowed_radius)
  const scanLat = Number(latitude)
  const scanLon = Number(longitude)
  const scanAccuracy = Number(accuracy)

  const hasCheckpointGps =
    Number.isFinite(checkpointLat) &&
    Number.isFinite(checkpointLon) &&
    Number.isFinite(allowedRadius) &&
    allowedRadius > 0

  if (!hasCheckpointGps) {
    return {
      ok: false,
      status: 400,
      body: {
        designated: false,
        message: 'Checkpoint GPS data is incomplete. Please re-create this checkpoint with GPS coordinates.'
      }
    }
  }

  const hasScanGps =
    Number.isFinite(scanLat) &&
    Number.isFinite(scanLon) &&
    Number.isFinite(scanAccuracy) &&
    scanAccuracy >= 0

  if (!hasScanGps) {
    return {
      ok: false,
      status: 400,
      body: {
        designated: true,
        result: 'failed',
        failureReason: 'Live GPS data is required for scan validation.'
      }
    }
  }

  const distanceMeters = haversineDistanceMeters(scanLat, scanLon, checkpointLat, checkpointLon)
  const minPossibleDistance = Math.max(0, distanceMeters - scanAccuracy)
  const withinRadius = minPossibleDistance <= allowedRadius
  const validationResult = withinRadius ? 'passed' : 'failed'
  const validationFailureReason = withinRadius
    ? null
    : `Out of range. Distance ${distanceMeters.toFixed(2)}m (+/- ${scanAccuracy.toFixed(2)}m accuracy), allowed ${allowedRadius.toFixed(2)}m.`

  // ============================================================
  // PHASE 2: Match scan to a round (ONLY if validation passed)
  // ============================================================
  const scanTime = scannedAt || timestamp || new Date().toISOString()
  const adminId = guard.adminId || 1
  
  let roundInfo = null
  let scanFlag = null
  
  // Only link successful scans to rounds
  // Failed scans are saved to database but NOT counted toward round completion
  if (validationResult === 'passed') {
    // Try to match scan to a round
    const matchResult = await matchScanToRound(guardId, checkpointId, scanTime, adminId, transaction)
    
    if (matchResult.matched) {
      roundInfo = {
        roundId: matchResult.round.id,
        assignmentId: matchResult.round.assignmentId,
        onTime: matchResult.onTime
      }
    } else {
      // Scan doesn't match any round
      scanFlag = matchResult.flag
    }
  } else {
    // Failed validation - don't match to any round
    scanFlag = 'failed_validation'
  }

  // Create the scan record
  const scanId = `scan-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`
  
  const scan = await dbCreateScan({
    id: scanId,
    guardId,
    checkpointId,
    location: location || {
      latitude: scanLat,
      longitude: scanLon,
      accuracy: scanAccuracy,
      checkpointLatitude: checkpointLat,
      checkpointLongitude: checkpointLon,
      allowedRadius,
      computedDistanceMeters: Number(distanceMeters.toFixed(3)),
      minPossibleDistanceMeters: Number(minPossibleDistance.toFixed(3))
    },
    result: validationResult,
    failureReason: validationFailureReason || failureReason || null,
    scannedAt: scanTime,
    clientScanId: clientScanId || null,
    receivedAt: new Date(),
    flag: scanFlag
  })

  // If matched to a round, update the round checkpoint
  // For FREE mode: guards can scan same checkpoint multiple times
  // Always update the RoundCheckpoint with the latest scan
  if (roundInfo) {
    await RoundCheckpoint.update(
      {
        scanId: scan.id,
        onTime: roundInfo.onTime,
        scannedAt: scanTime
      },
      {
        where: {
          roundId: roundInfo.roundId,
          checkpointId: String(checkpointId)
        },
        transaction
      }
    )
    
    // Update round status
    await updateRoundStatus(roundInfo.roundId, transaction)
  }

  return {
    ok: true,
    status: 201,
    body: {
      ...scan.toJSON(),
      designated: isDesignated,
      result: validationResult,
      failureReason: validationFailureReason || failureReason,
      roundInfo: roundInfo ? {
        roundId: roundInfo.roundId,
        assignmentId: roundInfo.assignmentId,
        countedAs: roundInfo.onTime ? 'on_time' : 'late'
      } : null,
      // countedForSlot tells the guard/logs which slot this scan filled
      countedForSlot: roundInfo ? {
        roundId:      roundInfo.roundId,
        assignmentId: roundInfo.assignmentId,
        onTime:       roundInfo.onTime
      } : null,
      // notCounted explains why the scan didn't link to any slot
      notCounted: roundInfo ? null : {
        reason: scanFlag || 'outside_window'
      },
      flag: scanFlag
    }
  }
}

// List all scans (admin)
export async function getAll(req, res) {
  try {
    const { guards, guardIds } = await getAccessibleGuards(req)
    // Filter out alert scans - they should not appear in Reports
    const allScans = await getAllScans()
    const scans = filterScansByGuardIds(allScans, guardIds).filter(s => s.isAlert !== true)
    const checkpoints = await getAllCheckpoints()
    
    // Enrich scans with round/assignment data
    const enrichedScans = await enrichScansWithRoundData(scans)
    
    res.json(enrichScansWithNames(enrichedScans, guards, checkpoints))
  } catch (error) {
    res.status(500).json({ error: error.message })
  }
}

// Get scans by guard (enriched with checkpoint names)
export async function getByGuard(req, res) {
  try {
    const guardId = req.user?.id
    
    // Get scans (excluding alerts)
    const allScans = await getScansByGuardId(guardId)
    const scans = allScans.filter(s => s.isAlert !== true)
    
    // Get all checkpoints to enrich with names
    const checkpoints = await getAllCheckpoints()
    const checkpointNameById = new Map(checkpoints.map(cp => [String(cp.id), cp.name]))
    
    // Enrich scans with checkpoint names
    const enrichedScans = scans
      .sort((a, b) => new Date(b.scannedAt) - new Date(a.scannedAt))
      .map(scan => {
        const scanObj = scan?.toJSON ? scan.toJSON() : scan
        return {
          ...scanObj,
          checkpointName: checkpointNameById.get(String(scanObj.checkpointId)) || 'Unknown Checkpoint'
        }
      })
    
    res.json(enrichedScans)
  } catch (error) {
    res.status(500).json({ error: error.message })
  }
}

// Get scans by date range
export async function getByDateRange(req, res) {
  try {
    const { startDate, endDate } = req.query
    const { guards, guardIds } = await getAccessibleGuards(req)
    // Filter out alert scans - they should not appear in Reports
    const allScans = await getScansByDateRangeDb(startDate, endDate)
    const scans = filterScansByGuardIds(allScans, guardIds).filter(s => s.isAlert !== true)
    const checkpoints = await getAllCheckpoints()
    res.json(enrichScansWithNames(scans, guards, checkpoints))
  } catch (error) {
    res.status(500).json({ error: error.message })
  }
}

// Record a scan (guard)
export async function recordScan(req, res) {
  const transaction = await sequelize.transaction()
  
  try {
    const guardId = req.user.id
    const { 
      checkpointId, 
      location, 
      failureReason, 
      scannedAt, 
      timestamp, 
      latitude, 
      longitude, 
      accuracy,
      clientScanId // UUID from mobile app for deduplication
    } = req.body
    
    // ============================================================
    // AUTHORIZATION CHECK: Guard must have an active assignment
    // ============================================================
    const now = new Date()
    const activeAssignment = await Assignment.findOne({
      where: {
        guardId,
        status: { [Op.in]: ['in_progress', 'upcoming'] },
        startsAt: { [Op.lte]: now },
        endsAt: { [Op.gte]: now }
      },
      transaction
    })
    
    if (!activeAssignment) {
      await transaction.rollback()
      
      // Check if recently cancelled or ended
      const recentAssignment = await Assignment.findOne({
        where: {
          guardId,
          status: { [Op.in]: ['cancelled', 'completed', 'partial', 'missed'] },
          updatedAt: { [Op.gte]: new Date(now.getTime() - 60 * 60 * 1000) } // Last hour
        },
        order: [['updatedAt', 'DESC']],
        transaction
      })
      
      if (recentAssignment) {
        if (recentAssignment.status === 'cancelled') {
          return res.status(403).json({
            authorized: false,
            message: 'Your assignment was cancelled. Contact your supervisor for a new assignment.'
          })
        }
        return res.status(403).json({
          authorized: false,
          message: 'Your patrol shift has ended. Contact your supervisor for your next assignment.'
        })
      }
      
      // Check if upcoming assignment exists
      const upcomingAssignment = await Assignment.findOne({
        where: {
          guardId,
          status: 'upcoming',
          startsAt: { [Op.gt]: now }
        },
        order: [['startsAt', 'ASC']],
        transaction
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
        
        return res.status(403).json({
          authorized: false,
          message: `Your patrol starts at ${startTime}. Please wait.`
        })
      }
      
      return res.status(403).json({
        authorized: false,
        message: 'You are not assigned to any patrol. Contact your supervisor for assignment.'
      })
    }
    
    // Check for duplicate by clientScanId
    if (clientScanId) {
      const existingScan = await Scan.findOne({
        where: { clientScanId },
        transaction
      })
      
      if (existingScan) {
        await transaction.commit()
        return res.status(200).json({
          ...existingScan.toJSON(),
          message: 'Scan already recorded (deduplicated)',
          duplicate: true
        })
      }
    }
    
    const outcome = await validateAndPersistScan({ 
      guardId, 
      payload: req.body,
      transaction
    })
    
    if (!outcome.ok) {
      await transaction.rollback()
      return res.status(outcome.status).json(outcome.body)
    }
    
    await transaction.commit()
    return res.status(outcome.status).json(outcome.body)
  } catch (error) {
    await transaction.rollback()
    console.error('Error recording scan:', error)
    res.status(500).json({ error: error.message })
  }
}

// Remove a scan
export async function remove(req, res) {
  try {
    const { id } = req.params
    await deleteScan(id)
    res.json({ message: 'Scan removed' })
  } catch (error) {
    res.status(500).json({ error: error.message })
  }
}

// Remove multiple scans (admin)
export async function removeBulk(req, res) {
  try {
    const ids = Array.isArray(req.body?.ids) ? req.body.ids.filter(Boolean) : []
    if (!ids.length) {
      return res.status(400).json({ message: 'ids is required and must be a non-empty array' })
    }

    const deletedCount = await deleteScansByIds(ids)
    res.json({ message: 'Scans removed', deletedCount })
  } catch (error) {
    res.status(500).json({ error: error.message })
  }
}

// Legacy function for patrols route
export async function listScans(req, res) {
  try {
    const { guardIds } = await getAccessibleGuards(req)
    // Filter out alert scans
    const allScans = await getAllScans()
    const scans = filterScansByGuardIds(allScans, guardIds).filter(s => s.isAlert !== true)
    res.json(scans)
  } catch (error) {
    res.status(500).json({ error: error.message })
  }
}

// Legacy function for patrols route
export async function createScan(req, res) {
  try {
    const guardId = req.user.id
    const outcome = await validateAndPersistScan({ guardId, payload: req.body })
    return res.status(outcome.status).json(outcome.body)
  } catch (error) {
    res.status(500).json({ error: error.message })
  }
}

// Get all alerts (scans with isAlert=true)
export async function getAlerts(req, res) {
  try {
    const { guards, guardIds } = await getAccessibleGuards(req)
    const allScans = await getAllScans()
    // Filter out acknowledged alerts
    const alerts = filterScansByGuardIds(allScans, guardIds)
      .filter(s => s.isAlert === true && s.alertAcknowledged !== true)
    const checkpoints = await getAllCheckpoints()
    res.json(enrichScansWithNames(alerts, guards, checkpoints))
  } catch (error) {
    res.status(500).json({ error: error.message })
  }
}

// Send emergency alert from guard
export async function sendAlert(req, res) {
  try {
    const guardId = req.user?.id
    
    if (!guardId) {
      return res.status(401).json({ error: 'Unauthorized' })
    }
    
    const { guardName, message, type, severity, checkpointIds } = req.body
    
    // Get guard's assigned checkpoints
    const guard = await getGuardById(guardId)
    const assignedCheckpoints = guard?.assignedCheckpoints || []
    
    // Get checkpoint details
    const checkpoints = await getAllCheckpoints()
    const assignedCheckpointNames = assignedCheckpoints.map(cpId => {
      const cp = checkpoints.find(c => String(c.id) === String(cpId))
      return cp?.name || `Checkpoint ${cpId}`
    }).join(', ')
    
    // Create a scan record with isAlert flag to be picked up by notifications
    const alertId = `alert-${Date.now()}-${guardId}`
    const scanData = {
      id: alertId,
      guardId,
      checkpointId: checkpointIds?.[0] || assignedCheckpoints[0] || 'unknown',
      scannedAt: new Date().toISOString(),
      result: 'passed', // Alert is not a failure
      failureReason: null,
      isAlert: true,
      alertAcknowledged: false,
      location: {
        alert: true,
        message: message || 'EMERGENCY ALERT TRIGGERED',
        guardName: guardName || guard?.name || 'Unknown Guard',
        checkpointNames: assignedCheckpointNames || 'Unknown',
        timestamp: new Date().toISOString()
      }
    }
    
    console.log('[ALERT] Creating alert scan:', scanData)
    
    // Create the alert scan record
    await dbCreateScan(scanData)
    
    console.log('[ALERT] Created successfully')
    
    res.json({ 
      ok: true, 
      message: 'Alert sent to supervisors',
      alert: {
        id: alertId,
        guardId,
        guardName: guardName || guard?.name,
        checkpoints: assignedCheckpointNames,
        timestamp: scanData.scannedAt
      }
    })
  } catch (error) {
    console.error('[ALERT] Error:', error.message)
    res.status(500).json({ error: error.message })
  }
}

// Acknowledge an emergency alert scan — sets alertAcknowledged=true in DB
// This persists the acknowledgement so it survives server restarts
export async function acknowledgeAlert(req, res) {
  try {
    const { id } = req.params
    if (!id) return res.status(400).json({ error: 'Alert ID required' })

    // Import Scan model directly
    const { default: Scan } = await import('../db/models/Scan.js')
    const scan = await Scan.findByPk(id)

    if (!scan) return res.status(404).json({ error: 'Alert not found' })
    if (scan.isAlert !== true) return res.status(400).json({ error: 'Not an alert scan' })

    // Scope check — admin can only ack alerts from their accessible guards
    const branchAdminId = await getBranchAdminId(req.user)
    const accessibleIds = await getAccessibleGuardIds(req.user, branchAdminId)
    if (!accessibleIds.includes(scan.guardId)) {
      return res.status(403).json({ error: 'Forbidden' })
    }

    await scan.update({ alertAcknowledged: true })
    res.json({ ok: true, id: scan.id })
  } catch (error) {
    console.error('[ACK ALERT]', error.message)
    res.status(500).json({ error: error.message })
  }
}
