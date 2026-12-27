# Fix Plan: Checkpoint Scanning & Mode Issues

**Date**: December 27, 2026  
**Status**: Ready for Implementation - Awaiting Approval

---

## ISSUE 1: "UNKNOWN CHECKPOINT" ON GUARD SCAN

### Root Cause (CONFIRMED)

**QR Code Format** (from `src/pages/Checkpoints.jsx:121-124`):
```json
{
  "type": "patrol-checkpoint",
  "id": "123"
}
```
**Note**: QR code does NOT contain checkpoint name - only ID!

**The Problem**:
1. Guard scans QR → app reads `id: "123"`
2. App tries to find checkpoint in local list (from GET /api/checkpoints)
3. Backend filters checkpoints by branch (`checkpoint.adminId === guard's branch`)
4. If checkpoint belongs to different branch → not in list → shows "Unknown"
5. **But scan validation on backend doesn't check branch** → scan succeeds!

**Current behavior** (`patrol-backend/src/controllers/scans.controller.js:76-85`):
```javascript
const checkpoint = await getCheckpointById(checkpointId)
if (!checkpoint) {
  return { ok: false, status: 404, body: { message: 'Checkpoint not found' }}
}
// ❌ No branch validation!
```

### Files to Change

#### Backend Changes

**File 1**: `patrol-backend/src/controllers/scans.controller.js`

**Location**: Function `validateAndPersistScan` (around line 68)

**Current Code** (lines 68-90):
```javascript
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
```

**New Code** (ADD AFTER LINE 85):
```javascript
  // ✅ NEW: Validate branch ownership
  const guardAdminId = guard?.adminId
  const checkpointAdminId = checkpoint.adminId
  
  if (!guardAdminId || !checkpointAdminId || guardAdminId !== checkpointAdminId) {
    return {
      ok: false,
      status: 403,
      body: {
        designated: false,
        result: 'failed',
        failureReason: `This checkpoint belongs to a different branch. Please scan only checkpoints assigned to your location.`
      }
    }
  }
```

**File 2**: `src/pages/ScanQR.jsx`

**Location**: Function `handleScan` (around line 300)

**Current Code** (lines 313-315):
```javascript
const checkpointName = qrData.checkpointName || qrData.name || 'Unknown'
```

**Problem**: Shows "Unknown" if name not in QR (which it never is!)

**New Code**: REPLACE lines 240-262 with:
```javascript
const scanPayload = {
  checkpointId,
  latitude: currentLocation.latitude,
  longitude: currentLocation.longitude,
  accuracy: currentLocation.accuracy,
  notes: '',
  timestamp: new Date().toISOString()
}

if (isOnline) {
  try {
    const token = getToken()
    const res = await api.post('/scans/record', scanPayload, {
      headers: { Authorization: `Bearer ${token}` }
    })

    if (res.data.result === 'passed' && res.data.designated === true) {
      // ✅ NEW: Get checkpoint name from API response
      const actualCheckpointName = res.data.checkpointName || `Checkpoint ${checkpointId}`
      
      setExtractResult('success')
      setExtractMessage(`Checked in at ${actualCheckpointName}`)
      toast.success(`Checked in at ${actualCheckpointName}`)
      if ('vibrate' in navigator) navigator.vibrate([100, 50, 100])
```

**File 3**: `patrol-backend/src/controllers/scans.controller.js`

**Location**: Return statement in `validateAndPersistScan` (around line 213)

**Current Code** (lines 213-224):
```javascript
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
      flag: scanFlag
    }
  }
```

**New Code**: ADD `checkpointName` to response:
```javascript
  return {
    ok: true,
    status: 201,
    body: {
      ...scan.toJSON(),
      designated: isDesignated,
      result: validationResult,
      failureReason: validationFailureReason || failureReason,
      checkpointName: checkpoint.name, // ✅ NEW: Return actual name from DB
      roundInfo: roundInfo ? {
        roundId: roundInfo.roundId,
        assignmentId: roundInfo.assignmentId,
        countedAs: roundInfo.onTime ? 'on_time' : 'late'
      } : null,
      flag: scanFlag
    }
  }
```

### Testing

**Test Case 1**: Cross-branch scan attempt
```bash
# Setup
1. Create checkpoint "Gate A" in Branch 1 (admin_id=1)
2. Create guard "John" in Branch 1
3. Create guard "Mary" in Branch 2 (admin_id=2)
4. Print QR code for Gate A

# Test
1. John scans Gate A → ✓ Success: "Checked in at Gate A"
2. Mary scans Gate A → ✗ Error: "This checkpoint belongs to a different branch"
```

**Database Query to Test**:
```sql
-- Find cross-branch scan attempts (should be 403 errors after fix)
SELECT 
  g.id as guard_id,
  g.name as guard_name,
  g.admin_id as guard_branch,
  s.checkpoint_id,
  c.name as checkpoint_name,
  c.admin_id as checkpoint_branch,
  s.result,
  s.failure_reason
FROM scans s
JOIN guards g ON g.id = s.guard_id
JOIN checkpoints c ON c.id = s.checkpoint_id
WHERE g.admin_id != c.admin_id;
```

---

## ISSUE 2: FREE MODE REDESIGN

### Current Problems (CONFIRMED)

1. ❌ FREE mode creates rounds (`patrol-backend/src/utils/rounds.js:15`)
2. ❌ FREE mode tracks completion like SCHEDULED
3. ❌ FREE mode shows progress bars (frontend)
4. ❌ FREE mode labels scans as "Late"
5. ❌ FREE mode doesn't allow duplicate scans within same round

### Design Decision: FREE vs SCHEDULED

**SCHEDULED MODE** = Accountability & Compliance
- Guards must scan at specific times
- Tracks: on-time, late, missed
- Uses rounds to enforce timing
- Progress = completion percentage

**FREE MODE** = Activity Logging
- Guards can scan anytime
- No concept of late/missed
- No rounds needed
- Progress = scan count

### Database Schema Changes

**Migration File**: `patrol-backend/migrations/2026-12-27-free-mode-redesign.sql`

```sql
-- Part 1: Add fields to support FREE mode scanning
ALTER TABLE scans 
  ADD COLUMN assignment_id INTEGER REFERENCES assignments(id),
  ADD COLUMN matched_to_round BOOLEAN DEFAULT true,
  ADD COLUMN scan_count_for_checkpoint INTEGER DEFAULT 1;

-- Part 2: Index for FREE mode queries
CREATE INDEX idx_scans_assignment_date 
ON scans(assignment_id, guard_id, (scanned_at AT TIME ZONE 'Africa/Nairobi')::date);

-- Part 3: Create view for FREE mode scan counts
CREATE OR REPLACE VIEW free_mode_scan_counts AS
SELECT 
  s.assignment_id,
  s.guard_id,
  s.checkpoint_id,
  (s.scanned_at AT TIME ZONE 'Africa/Nairobi')::date as scan_date,
  COUNT(*) as scan_count
FROM scans s
WHERE s.matched_to_round = false
  AND s.result = 'passed'
GROUP BY s.assignment_id, s.guard_id, s.checkpoint_id, (s.scanned_at AT TIME ZONE 'Africa/Nairobi')::date;

-- Part 4: Update existing FREE mode data
-- Mark existing FREE assignment scans
UPDATE scans s
SET 
  matched_to_round = false,
  assignment_id = pr.assignment_id
FROM round_checkpoints rc
JOIN patrol_rounds pr ON pr.id = rc.round_id
JOIN assignments a ON a.id = pr.assignment_id
WHERE rc.scan_id = s.id
  AND a.mode = 'FREE';
```

### Backend Changes

**File 1**: `patrol-backend/src/utils/rounds.js`

**Location**: Function `generateFreeRounds` (line 15)

**Current Code** (lines 15-37):
```javascript
export async function generateFreeRounds(assignment, checkpointIds, transaction) {
  const rounds = []
  
  // FREE mode: one round covering the whole shift, grace = 0
  const round = await PatrolRound.create({
    adminId: assignment.adminId,
    assignmentId: assignment.id,
    startsAt: assignment.startsAt,
    endsAt: assignment.endsAt,
    graceMinutes: 0,
    status: 'pending'
  }, { transaction })
  
  // Add checkpoints to this round
  const roundCheckpoints = checkpointIds.map(cpId => ({
    roundId: round.id,
    checkpointId: String(cpId),
    scanId: null,
    onTime: null,
    scannedAt: null
  }))
  
  await RoundCheckpoint.bulkCreate(roundCheckpoints, { transaction })
  
  rounds.push(round)
  return rounds
}
```

**New Code**: REPLACE entire function:
```javascript
export async function generateFreeRounds(assignment, checkpointIds, transaction) {
  // ✅ FREE mode doesn't use rounds at all!
  // Scans are linked directly to assignment via assignment_id column
  // Return empty array to maintain API compatibility
  return []
}
```

**File 2**: `patrol-backend/src/utils/scan-matcher.js`

**Location**: Function `matchScanToRound` (line 173)

**Current Code** (lines 173-198):
```javascript
export async function matchScanToRound(guardId, checkpointId, scannedAt, adminId, transaction) {
  const candidates = await findCandidateRounds(guardId, checkpointId, scannedAt, adminId)
  
  if (candidates.length === 0) {
    // No matching rounds
    const flag = await determineScanFlag(guardId, checkpointId, scannedAt, adminId)
    return {
      matched: false,
      flag
    }
  }
  
  // Pick the best candidate (first one after sorting)
  const best = candidates[0]
  
  return {
    matched: true,
    round: best.round,
    roundCheckpoint: best.roundCheckpoint,
    onTime: best.isOnTime
  }
}
```

**New Code**: ADD FREE mode check at the beginning:
```javascript
export async function matchScanToRound(guardId, checkpointId, scannedAt, adminId, transaction) {
  // ✅ NEW: Check if guard has a FREE mode assignment
  const { Assignment, AssignmentCheckpoint } = await import('../db/models/index.js')
  
  const scanTime = new Date(scannedAt)
  
  const freeAssignment = await Assignment.findOne({
    where: {
      guardId,
      adminId,
      mode: 'FREE',
      status: { [Op.notIn]: ['cancelled'] },
      startsAt: { [Op.lte]: scanTime },
      endsAt: { [Op.gte]: scanTime }
    },
    transaction
  })
  
  if (freeAssignment) {
    // Check if checkpoint is assigned to this FREE assignment
    const assignmentCheckpoint = await AssignmentCheckpoint.findOne({
      where: {
        assignmentId: freeAssignment.id,
        checkpointId: String(checkpointId)
      },
      transaction
    })
    
    if (assignmentCheckpoint) {
      // This is a FREE mode scan - don't match to rounds
      return {
        matched: false,
        isFreeMode: true,
        assignmentId: freeAssignment.id,
        flag: null // FREE scans never get flagged
      }
    }
  }
  
  // ✅ Continue with SCHEDULED mode logic...
  const candidates = await findCandidateRounds(guardId, checkpointId, scannedAt, adminId)
  
  if (candidates.length === 0) {
    const flag = await determineScanFlag(guardId, checkpointId, scannedAt, adminId)
    return {
      matched: false,
      flag
    }
  }
  
  const best = candidates[0]
  
  return {
    matched: true,
    round: best.round,
    roundCheckpoint: best.roundCheckpoint,
    onTime: best.isOnTime
  }
}
```

**File 3**: `patrol-backend/src/controllers/scans.controller.js`

**Location**: After scan matching (line 165)

**Current Code** (lines 162-212):
```javascript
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

  // If matched to a round, fill the round checkpoint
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
```

**New Code**: REPLACE with FREE mode support:
```javascript
  const matchResult = await matchScanToRound(guardId, checkpointId, scanTime, adminId, transaction)
  
  let assignmentId = null
  let matchedToRound = true
  
  if (matchResult.isFreeMode) {
    // ✅ NEW: FREE mode scan
    assignmentId = matchResult.assignmentId
    matchedToRound = false
    scanFlag = null // FREE scans never get flags
  } else if (matchResult.matched) {
    // SCHEDULED mode: matched to round
    roundInfo = {
      roundId: matchResult.round.id,
      assignmentId: matchResult.round.assignmentId,
      onTime: matchResult.onTime
    }
    assignmentId = roundInfo.assignmentId
  } else {
    // SCHEDULED mode: doesn't match any round
    scanFlag = matchResult.flag
  }

  // ✅ NEW: Check for duplicate FREE scans (30-second cooldown)
  if (matchResult.isFreeMode) {
    const { Scan } = await import('../db/models/index.js')
    const recentScan = await Scan.findOne({
      where: {
        guardId,
        checkpointId,
        assignmentId: matchResult.assignmentId,
        scannedAt: {
          [Op.between]: [
            new Date(scanTime.getTime() - 30000), // 30 seconds before
            scanTime
          ]
        }
      },
      transaction
    })
    
    if (recentScan) {
      return {
        ok: false,
        status: 400,
        body: {
          designated: isDesignated,
          result: 'failed',
          failureReason: `Please wait 30 seconds before scanning the same checkpoint again.`
        }
      }
    }
  }

  // Create the scan record
  const scanId = `scan-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`
  
  const scan = await dbCreateScan({
    id: scanId,
    guardId,
    checkpointId,
    assignmentId: assignmentId, // ✅ NEW: Link directly to assignment
    matchedToRound: matchedToRound, // ✅ NEW: Flag for FREE vs SCHEDULED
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

  // If matched to a round (SCHEDULED only), fill the round checkpoint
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
```

**File 4**: `patrol-backend/src/controllers/guards-patrol.controller.js`

**Location**: Function `getMyPatrol` (line 13)

**New Code**: ADD FREE mode handling after line 65:
```javascript
export async function getMyPatrol(req, res) {
  try {
    const guardId = req.user.id
    const now = new Date()
    
    // Find current assignment (in_progress)
    const currentAssignment = await Assignment.findOne({
      where: {
        guardId,
        status: 'in_progress',
        startsAt: { [Op.lte]: now },
        endsAt: { [Op.gt]: now }
      },
      order: [['startsAt', 'DESC']]
    })
    
    if (!currentAssignment) {
      // ... existing code for no assignment ...
    }
    
    // ✅ NEW: Handle FREE mode differently
    if (currentAssignment.mode === 'FREE') {
      // Get assignment checkpoints
      const assignmentCheckpoints = await AssignmentCheckpoint.findAll({
        where: { assignmentId: currentAssignment.id }
      })
      
      const checkpointIds = assignmentCheckpoints.map(ac => ac.checkpointId)
      
      // Enrich with checkpoint details
      const checkpoints = await Promise.all(
        checkpointIds.map(async (cpId) => {
          const cp = await getCheckpointById(cpId)
          return {
            id: cpId,
            name: cp?.name || 'Unknown',
            location: cp?.location || '',
            latitude: cp?.latitude,
            longitude: cp?.longitude,
            allowedRadius: cp?.allowed_radius
          }
        })
      )
      
      // ✅ Count scans today (Africa/Nairobi timezone)
      const { Scan } = await import('../db/models/index.js')
      const todayScans = await Scan.findAll({
        where: {
          guardId,
          assignmentId: currentAssignment.id,
          matchedToRound: false,
          result: 'passed',
          [Op.and]: [
            sequelize.where(
              sequelize.fn('DATE', sequelize.literal("scanned_at AT TIME ZONE 'Africa/Nairobi'")),
              '=',
              sequelize.fn('DATE', sequelize.literal("CURRENT_TIMESTAMP AT TIME ZONE 'Africa/Nairobi'"))
            )
          ]
        },
        order: [['scannedAt', 'DESC']]
      })
      
      // ✅ Group by checkpoint
      const scansByCheckpoint = {}
      for (const scan of todayScans) {
        const cpId = scan.checkpointId
        if (!scansByCheckpoint[cpId]) {
          scansByCheckpoint[cpId] = []
        }
        scansByCheckpoint[cpId].push({
          time: scan.scannedAt,
          location: scan.location
        })
      }
      
      return res.json({
        hasAssignment: true,
        assignment: {
          id: currentAssignment.id,
          startsAt: currentAssignment.startsAt,
          endsAt: currentAssignment.endsAt,
          mode: 'FREE',
          status: currentAssignment.status,
          checkpoints: checkpoints.map(cp => ({
            ...cp,
            scansToday: scansByCheckpoint[cp.id]?.length || 0,
            recentScans: scansByCheckpoint[cp.id] || []
          })),
          scansToday: todayScans.length,
          recentScans: todayScans.slice(0, 10).map(s => ({
            checkpointId: s.checkpointId,
            checkpointName: checkpoints.find(c => String(c.id) === String(s.checkpointId))?.name || 'Unknown',
            time: s.scannedAt,
            location: s.location
          }))
        },
        currentRound: null, // ✅ FREE mode has no rounds
        nextRound: null
      })
    }
    
    // ✅ Continue with SCHEDULED mode logic (existing code)...
```

### Frontend Changes

**File**: `src/pages/GuardDashboard.jsx` and `src/pages/ScanQR.jsx`

**Location**: Multiple places where mode is checked

**Changes Needed**:

1. **Hide progress bar in FREE mode**:
```javascript
{mode === 'SCHEDULED' && currentRound && (
  <div className="flex gap-1 mb-4">
    {currentRound.checkpoints && currentRound.checkpoints.map((checkpoint) => (
      <div
        key={checkpoint.id}
        className={`h-2 flex-1 rounded-full ${
          checkpoint.completed ? 'bg-green-500' : 'bg-zinc-700'
        }`}
      ></div>
    ))}
  </div>
)}
```

2. **Show scan count for FREE mode**:
```javascript
{mode === 'FREE' && (
  <div className="text-center mb-6">
    <p className="text-zinc-400 text-sm mb-2">Scans today</p>
    <div className="text-6xl font-bold">{assignment?.scansToday || 0}</div>
  </div>
)}
```

3. **Don't highlight "next" in FREE mode**:
```javascript
{mode === 'SCHEDULED' && isNext && (
  <span className="text-sm text-zinc-400">Next</span>
)}
```

### Data Correction Script

**File**: `patrol-backend/fix-free-mode-history.sql`

```sql
-- Find all FREE mode assignments with "Late" labels
SELECT 
  a.id as assignment_id,
  a.guard_id,
  a.mode,
  a.status,
  pr.id as round_id,
  pr.status as round_status,
  rc.checkpoint_id,
  rc.on_time,
  rc.scanned_at,
  s.id as scan_id
FROM assignments a
JOIN patrol_rounds pr ON pr.assignment_id = a.id
JOIN round_checkpoints rc ON rc.round_id = pr.id
LEFT JOIN scans s ON s.id = rc.scan_id
WHERE a.mode = 'FREE'
  AND (rc.on_time = false OR pr.status IN ('partial', 'missed', 'completed_late'));

-- Count affected records
SELECT 
  COUNT(*) as affected_scans,
  COUNT(DISTINCT a.id) as affected_assignments
FROM assignments a
JOIN patrol_rounds pr ON pr.assignment_id = a.id
JOIN round_checkpoints rc ON rc.round_id = pr.id
WHERE a.mode = 'FREE'
  AND (rc.on_time = false OR pr.status IN ('partial', 'missed', 'completed_late'));

-- ✅ PROPOSED CORRECTION:
-- Option 1: Update round_checkpoints to remove "late" flag
UPDATE round_checkpoints rc
SET on_time = NULL
FROM patrol_rounds pr
JOIN assignments a ON a.id = pr.assignment_id
WHERE rc.round_id = pr.id
  AND a.mode = 'FREE';

-- Option 2: Update round status to 'completed' (not 'completed_late')
UPDATE patrol_rounds pr
SET status = CASE 
  WHEN status IN ('completed_late', 'partial') THEN 'completed'
  ELSE status
END
FROM assignments a
WHERE pr.assignment_id = a.id
  AND a.mode = 'FREE';

-- Option 3: Set matched_to_round = false for all FREE scans (recommended)
-- This removes them from round-based reporting entirely
UPDATE scans s
SET matched_to_round = false,
    assignment_id = pr.assignment_id
FROM round_checkpoints rc
JOIN patrol_rounds pr ON pr.id = rc.round_id
JOIN assignments a ON a.id = pr.assignment_id
WHERE rc.scan_id = s.id
  AND a.mode = 'FREE';
```

### Testing

**Test Case 2**: FREE mode multiple scans
```bash
# Setup
1. Create FREE assignment for Guard John
2. Checkpoints: Gate A, Lobby, Roof
3. Shift: 8am - 4pm, Today

# Tests
Test 1: John scans Gate A at 9:00am → Count: 1
Test 2: Wait 10 seconds → John scans Gate A at 9:00:10am → ERROR: "Wait 30 seconds"
Test 3: Wait 25 seconds → John scans Gate A at 9:00:35am → Count: 2 ✓
Test 4: John scans Lobby at 9:05am → Count: 3 ✓
Test 5: John scans Gate A at 10:00am → Count: 4 ✓
Test 6: John scans Gate A at 11:00am → Count: 5 ✓

# Verify
- Dashboard shows "Scans today: 5"
- NO "Late" labels anywhere
- NO progress bar "1/3"
- Recent scans list shows all 5 with times
```

**Database Query**:
```sql
-- Verify FREE scans are not matched to rounds
SELECT 
  s.id,
  s.guard_id,
  s.checkpoint_id,
  s.scanned_at,
  s.matched_to_round,
  s.assignment_id,
  s.flag,
  a.mode
FROM scans s
JOIN assignments a ON a.id = s.assignment_id
WHERE s.guard_id = {johnId}
  AND DATE(s.scanned_at AT TIME ZONE 'Africa/Nairobi') = CURRENT_DATE
  AND a.mode = 'FREE'
ORDER BY s.scanned_at;

-- Expected: All rows have matched_to_round = false, flag = NULL
```

---

## ISSUE 3: SCHEDULED MODE - Next Checkpoint Highlighting

### Problem (CONFIRMED)

Current code (`src/pages/GuardDashboard.jsx:139`):
```javascript
const isNext = !isCompleted && currentRound.checkpoints.filter(c => c.completed).length === currentRound.checkpoints.indexOf(checkpoint)
```

**This assumes checkpoints are in scan order!**

But assignments don't have an order field.

### Solution Options

**Option A**: Add order field to assignment_checkpoints
- Pros: Proper solution, flexible
- Cons: Requires migration, UI changes

**Option B**: Use checkpoint creation order
- Pros: No migration needed
- Cons: Not intuitive

**Option C**: Don't highlight "next"
- Pros: Simple, accurate
- Cons: Less helpful to guards

### Recommended: Option C (for now)

**File**: `src/pages/GuardDashboard.jsx` and `src/pages/ScanQR.jsx`

**Location**: Lines 139-141, 589-591

**Current Code**:
```javascript
const isNext = !isCompleted && currentRound.checkpoints.filter(c => c.completed).length === currentRound.checkpoints.indexOf(checkpoint)

// Later in JSX:
{isNext && (
  <span className="text-sm text-zinc-400">Next</span>
)}
```

**New Code**:
```javascript
// ✅ Don't auto-highlight "next" until we have explicit ordering
// const isNext = !isCompleted && currentRound.checkpoints.filter(c => c.completed).length === currentRound.checkpoints.indexOf(checkpoint)

// In JSX: Remove "Next" label entirely, or show for ALL pending checkpoints
{!isCompleted && (
  <span className="text-sm text-zinc-500">Pending</span>
)}
```

**Alternative**: Show time remaining for each pending checkpoint
```javascript
{!isCompleted && currentRound.endsAt && (
  <span className="text-sm text-zinc-400">
    Due in {Math.round((new Date(currentRound.endsAt) - Date.now()) / 60000)} min
  </span>
)}
```

### Future Enhancement (Option A)

If you want proper ordering later:

**Migration**:
```sql
ALTER TABLE assignment_checkpoints 
  ADD COLUMN display_order INTEGER;

-- Set default order based on checkpoint_id
UPDATE assignment_checkpoints ac
SET display_order = subq.rn
FROM (
  SELECT id, ROW_NUMBER() OVER (PARTITION BY assignment_id ORDER BY checkpoint_id) as rn
  FROM assignment_checkpoints
) subq
WHERE ac.id = subq.id;
```

---

## ISSUE 4: ONE SOURCE OF TRUTH

### Create Unified Status Calculation

**New File**: `patrol-backend/src/utils/assignment-status.js`

```javascript
// Unified assignment status calculation
// Called by: Dashboard, Mobile API, Reports, PDF
import Assignment from '../db/models/Assignment.js'
import PatrolRound from '../db/models/PatrolRound.js'
import RoundCheckpoint from '../db/models/RoundCheckpoint.js'
import AssignmentCheckpoint from '../db/models/AssignmentCheckpoint.js'
import { Op } from 'sequelize'
import sequelize from '../db/config.js'

/**
 * Calculate assignment status based on its mode
 * @param {number} assignmentId
 * @returns {Object} Status object with mode-specific fields
 */
export async function getAssignmentStatus(assignmentId) {
  const assignment = await Assignment.findByPk(assignmentId)
  
  if (!assignment) {
    throw new Error(`Assignment ${assignmentId} not found`)
  }
  
  const mode = assignment.mode
  const now = new Date()
  
  // Determine assignment lifecycle status
  let lifecycleStatus = assignment.status
  if (lifecycleStatus === 'upcoming' && now >= assignment.startsAt) {
    lifecycleStatus = 'in_progress'
  }
  if (lifecycleStatus === 'in_progress' && now >= assignment.endsAt) {
    lifecycleStatus = 'ended'
  }
  
  if (mode === 'FREE') {
    return await getFreeModeStatus(assignment, lifecycleStatus)
  } else {
    return await getScheduledModeStatus(assignment, lifecycleStatus)
  }
}

async function getFreeModeStatus(assignment, lifecycleStatus) {
  const { Scan } = await import('../db/models/index.js')
  
  // Count scans linked to this assignment
  const totalScans = await Scan.count({
    where: {
      assignmentId: assignment.id,
      matchedToRound: false,
      result: 'passed'
    }
  })
  
  // Count scans today
  const todayScans = await Scan.count({
    where: {
      assignmentId: assignment.id,
      matchedToRound: false,
      result: 'passed',
      [Op.and]: [
        sequelize.where(
          sequelize.fn('DATE', sequelize.literal("scanned_at AT TIME ZONE 'Africa/Nairobi'")),
          '=',
          sequelize.fn('DATE', sequelize.literal("CURRENT_TIMESTAMP AT TIME ZONE 'Africa/Nairobi'"))
        )
      ]
    }
  })
  
  // Get checkpoint count
  const checkpointCount = await AssignmentCheckpoint.count({
    where: { assignmentId: assignment.id }
  })
  
  // FREE mode statuses: Upcoming, Active, Ended, Cancelled
  let status = lifecycleStatus
  if (status === 'in_progress') status = 'active'
  
  return {
    assignmentId: assignment.id,
    mode: 'FREE',
    status: status, // upcoming | active | ended | cancelled
    startsAt: assignment.startsAt,
    endsAt: assignment.endsAt,
    
    // FREE mode metrics
    totalScans: totalScans,
    scansToday: todayScans,
    checkpointCount: checkpointCount,
    
    // No compliance metrics for FREE
    completionPercentage: null,
    onTimePercentage: null,
    lateCount: null,
    missedCount: null
  }
}

async function getScheduledModeStatus(assignment, lifecycleStatus) {
  // Get all rounds for this assignment
  const rounds = await PatrolRound.findAll({
    where: { assignmentId: assignment.id }
  })
  
  if (rounds.length === 0) {
    return {
      assignmentId: assignment.id,
      mode: 'SCHEDULED',
      status: lifecycleStatus,
      completionPercentage: 0,
      roundsTotal: 0,
      roundsCompleted: 0
    }
  }
  
  // Calculate round statistics
  const roundStats = {
    total: rounds.length,
    completed: 0,
    completedOnTime: 0,
    completedLate: 0,
    partial: 0,
    missed: 0,
    pending: 0
  }
  
  for (const round of rounds) {
    if (round.status === 'completed') roundStats.completedOnTime++
    else if (round.status === 'completed_late') roundStats.completedLate++
    else if (round.status === 'partial') roundStats.partial++
    else if (round.status === 'missed') roundStats.missed++
    else roundStats.pending++
  }
  
  roundStats.completed = roundStats.completedOnTime + roundStats.completedLate
  
  // Calculate checkpoint statistics
  let totalCheckpoints = 0
  let completedCheckpoints = 0
  let onTimeCheckpoints = 0
  
  for (const round of rounds) {
    const rcs = await RoundCheckpoint.findAll({
      where: { roundId: round.id }
    })
    
    totalCheckpoints += rcs.length
    completedCheckpoints += rcs.filter(rc => rc.scanId !== null).length
    onTimeCheckpoints += rcs.filter(rc => rc.onTime === true).length
  }
  
  const completionPercentage = totalCheckpoints > 0 
    ? Math.round((completedCheckpoints / totalCheckpoints) * 100) 
    : 0
  
  const onTimePercentage = completedCheckpoints > 0
    ? Math.round((onTimeCheckpoints / completedCheckpoints) * 100)
    : 0
  
  // Determine overall status
  let status = lifecycleStatus
  if (lifecycleStatus === 'ended' || lifecycleStatus === 'in_progress') {
    if (completionPercentage === 100 && onTimePercentage === 100) {
      status = 'completed'
    } else if (completionPercentage === 100) {
      status = 'completed_late'
    } else if (completionPercentage > 0) {
      status = 'partial'
    } else if (lifecycleStatus === 'ended') {
      status = 'missed'
    }
  }
  
  return {
    assignmentId: assignment.id,
    mode: 'SCHEDULED',
    status: status, // upcoming | in_progress | completed | completed_late | partial | missed | cancelled
    startsAt: assignment.startsAt,
    endsAt: assignment.endsAt,
    
    // SCHEDULED mode metrics
    completionPercentage: completionPercentage,
    onTimePercentage: onTimePercentage,
    
    totalCheckpoints: totalCheckpoints,
    completedCheckpoints: completedCheckpoints,
    onTimeCheckpoints: onTimeCheckpoints,
    lateCheckpoints: completedCheckpoints - onTimeCheckpoints,
    
    rounds: roundStats,
    
    // Compliance
    missedRounds: roundStats.missed,
    partialRounds: roundStats.partial
  }
}

// Cache results (optional, for performance)
const statusCache = new Map()
const CACHE_TTL = 60000 // 1 minute

export async function getAssignmentStatusCached(assignmentId) {
  const cacheKey = `assignment-${assignmentId}`
  const cached = statusCache.get(cacheKey)
  
  if (cached && Date.now() - cached.timestamp < CACHE_TTL) {
    return cached.data
  }
  
  const status = await getAssignmentStatus(assignmentId)
  statusCache.set(cacheKey, {
    data: status,
    timestamp: Date.now()
  })
  
  return status
}
```

### Use in All Endpoints

**File**: `patrol-backend/src/controllers/guards-patrol.controller.js`

**Replace existing progress calculations with**:
```javascript
import { getAssignmentStatus } from '../utils/assignment-status.js'

// In getMyPatrol:
const assignmentStatus = await getAssignmentStatus(currentAssignment.id)

return res.json({
  hasAssignment: true,
  assignment: {
    ...currentAssignment.toJSON(),
    ...assignmentStatus // Merge unified status
  },
  currentRound: assignmentStatus.mode === 'SCHEDULED' ? currentRound : null,
  nextRound: assignmentStatus.mode === 'SCHEDULED' ? nextRound : null
})
```

---

## IMPLEMENTATION ORDER

### Phase 1: Critical Fixes (Day 1) - 4-6 hours
1. ✅ Issue 1: Fix "Unknown Checkpoint" branch validation
2. ✅ Issue 1: Return checkpoint name in scan response
3. ✅ Issue 3: Remove/fix "Next" highlighting

### Phase 2: FREE Mode Backend (Day 2) - 6-8 hours
1. ✅ Run database migration
2. ✅ Update scan-matcher.js
3. ✅ Update scans.controller.js
4. ✅ Update guards-patrol.controller.js
5. ✅ Test FREE mode scanning

### Phase 3: FREE Mode Frontend (Day 3) - 4-6 hours
1. ✅ Update GuardDashboard.jsx
2. ✅ Update ScanQR.jsx
3. ✅ Hide progress bars
4. ✅ Show scan counts
5. ✅ Test mobile UI

### Phase 4: Data Correction (Day 3) - 2-3 hours
1. ✅ Run analysis query
2. ✅ Review affected records
3. ✅ Run correction script (after approval)
4. ✅ Verify results

### Phase 5: Unified Status (Day 4) - 6-8 hours
1. ✅ Create assignment-status.js
2. ✅ Update all API endpoints
3. ✅ Update frontend components
4. ✅ Update reports
5. ✅ Test everything

### Phase 6: Testing & Verification (Day 5) - Full day
1. ✅ Run all test cases
2. ✅ Manual checklist for each screen
3. ✅ Performance testing
4. ✅ Bug fixes
5. ✅ Documentation

**Total Estimated Time**: 4-5 days

---

## APPROVAL REQUIRED

### Before Implementation:

1. **Review Investigation Report**: Confirm root causes are correct
2. **Review Fix Plan**: Approve technical approach
3. **Database Backup**: Confirm backup is complete
4. **Data Correction**: Approve the SQL script to fix existing data
5. **Test Environment**: Confirm test database is ready

### Questions for You:

1. **FREE Mode Duplicate Scans**: 30-second cooldown okay? Or different time?
2. **Checkpoint Ordering**: For now, skip "Next" highlighting? Or use checkpoint ID order?
3. **Existing Data**: Run correction script to remove "Late" labels from FREE history?
4. **Breaking Changes**: Okay to change API responses (add new fields)?

---

**Ready to proceed? Let me know which phase to start with!**
