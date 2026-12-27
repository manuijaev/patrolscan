# Investigation Report: Checkpoint Scanning & Mode Issues

**Date**: December 27, 2026  
**Status**: Analysis Complete - Ready for Fixes

---

## Issue 1: "UNKNOWN CHECKPOINT" on Guard Scan

### Root Cause Analysis

#### What the QR Code Contains
Looking at `src/pages/ScanQR.jsx` line 192:
```javascript
const qrData = JSON.parse(decodedText)
if (qrData.type !== 'patrol-checkpoint' || !qrData.id) {
  // Invalid QR
}
const checkpointId = qrData.id
const checkpointName = qrData.checkpointName || qrData.name || 'Unknown'
```

**QR Code Format:**
```json
{
  "type": "patrol-checkpoint",
  "id": "123",
  "checkpointName": "Gate A" (or "name": "Gate A")
}
```

#### What the App Sends
Looking at `src/pages/ScanQR.jsx` line 240:
```javascript
const scanPayload = {
  checkpointId,
  checkpointName,
  latitude: currentLocation.latitude,
  longitude: currentLocation.longitude,
  accuracy: currentLocation.accuracy,
  notes: '',
  timestamp: new Date().toISOString()
}
```

**Problem**: The app sends `checkpointName` from the QR code, but the backend scan record uses this field for display only - it doesn't validate or lookup by name.

#### What the Server Searches For
Looking at `patrol-backend/src/controllers/scans.controller.js` line 76-85:
```javascript
async function validateAndPersistScan({ guardId, payload, transaction }) {
  const { checkpointId, ... } = payload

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

**Server searches by**: `checkpointId` (numeric ID)

#### Checkpoint Filtering for Guards
Looking at `patrol-backend/src/controllers/checkpoints.controller.js` line 7-26:
```javascript
export const getAll = async (req, res) => {
  try {
    const { getBranchAdminId } = await import('../utils/access.js')
    const branchAdminId = await getBranchAdminId(req.user)
    
    const allCheckpoints = await checkpointsDb.getAllCheckpoints()
    
    // For super-admin, return all checkpoints
    if (req.user.role === 'super-admin') {
      return res.json(allCheckpoints)
    }
    
    // Filter by branch using adminId (Sequelize camelCase mapping for admin_id)
    const branchCheckpoints = allCheckpoints.filter(cp => cp.adminId === branchAdminId)
```

**Branch Filtering**: Guards only see checkpoints where `checkpoint.adminId === guard's branch adminId`

### Why "Unknown Checkpoint" Appears

**Scenario 1**: Checkpoint ID exists but belongs to different branch
- Guard scans QR with `id: 123`
- Checkpoint 123 exists in DB but `adminId = 2`
- Guard belongs to branch `adminId = 1`
- GET `/api/checkpoints` filters it out → guard's app doesn't have it in local list
- Scan succeeds on backend (no branch check in scan validation!)
- **But app shows "Unknown Checkpoint" because it's not in the guard's checkpoint list**

**Scenario 2**: Old QR code with deleted/invalid checkpoint ID
- QR code has `id: 999` which no longer exists
- Backend returns 404 "Checkpoint not found"
- App shows "Invalid QR code" (line 196)

**Scenario 3**: QR code format issue
- Old QR codes might use `name` instead of `checkpointName`
- Line 194: `const checkpointName = qrData.checkpointName || qrData.name || 'Unknown'`
- This fallback to "Unknown" is working correctly

### The Real Problem

**Backend scan validation doesn't check branch ownership!**

Looking at `validateAndPersistScan`:
1. It checks if checkpoint exists (line 76)
2. It checks GPS distance (line 118)
3. It checks if guard is "designated" (line 70-72)
4. **But it NEVER checks if checkpoint.adminId matches guard.adminId**

**Result**: Guard can successfully scan ANY checkpoint from ANY branch if they have the QR code!

### Proposed Fixes

1. **Add branch validation to scan endpoint**
2. **Show checkpoint name in success message** (currently shows name from QR, should fetch from DB)
3. **Handle cross-branch scans gracefully** (error message: "This checkpoint belongs to a different branch")

---

## Issue 2: FREE Mode Problems

### Current FREE Mode Behavior

Looking at `patrol-backend/src/utils/rounds.js` lines 15-37:
```javascript
export async function generateFreeRounds(assignment, checkpointIds, transaction) {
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
```

**Problem**: FREE mode currently creates a round with checkpoints that need to be "completed"
- This is wrong for FREE mode!
- FREE mode should allow unlimited scans, not track "completion"
- The round model is wrong for FREE mode

### What FREE Mode Should Do

From requirements:
1. ✗ No progress bar (but we have one)
2. ✗ No percentage (but we calculate it)
3. ✗ No "1/1" counts (but rounds have this)
4. ✗ No rounds (but we create one!)
5. ✗ No due times, grace, late/missed/partial/completed (but rounds have these statuses!)
6. ✓ Show only "Scans today: N"
7. ✓ Allow same checkpoint multiple times (need 30-second cooldown check)
8. ✓ Count valid scans only
9. ✓ "Today" = midnight to midnight, Africa/Nairobi timezone

### Why FREE Shows "Late"

Looking at round status in `patrol-backend/src/utils/rounds.js` lines 285-307:
```javascript
export async function updateRoundStatus(roundId, transaction) {
  const round = await PatrolRound.findByPk(roundId, { transaction })
  
  const checkpoints = await RoundCheckpoint.findAll({
    where: { roundId },
    transaction
  })
  
  const total = checkpoints.length
  const scanned = checkpoints.filter(c => c.scanId !== null).length
  const onTime = checkpoints.filter(c => c.onTime === true).length
  const late = checkpoints.filter(c => c.onTime === false).length
  
  const now = new Date()
  const windowClosed = now > new Date(round.endsAt).getTime() + (round.graceMinutes * 60000)
  
  let newStatus = round.status
  
  if (scanned === total) {
    // All checkpoints scanned
    newStatus = late > 0 ? 'completed_late' : 'completed'
  } else if (windowClosed) {
    // Window closed
    newStatus = scanned > 0 ? 'partial' : 'missed'
  }
```

**The Issue**:
- FREE mode has `graceMinutes: 0`
- As soon as `endsAt` passes, the round is marked `partial` or `missed`
- Scans after `endsAt` get `onTime: false` → labeled "Late"

**Records Affected**: Query to find them:
```sql
SELECT 
  a.id as assignment_id,
  a.guard_id,
  a.mode,
  pr.id as round_id,
  pr.status,
  rc.checkpoint_id,
  rc.on_time,
  rc.scanned_at
FROM assignments a
JOIN patrol_rounds pr ON pr.assignment_id = a.id
JOIN round_checkpoints rc ON rc.round_id = pr.id
WHERE a.mode = 'FREE'
  AND (rc.on_time = false OR pr.status IN ('partial', 'missed', 'completed_late'));
```

### FREE Mode Fixes Needed

1. **Don't create rounds for FREE assignments** - rounds are for SCHEDULED only
2. **Store FREE scans differently** - just link to assignment, no round matching
3. **Don't calculate onTime/late for FREE** - all scans are equal
4. **Allow duplicate scans** (with 30-second cooldown)
5. **Count scans per day** - GROUP BY DATE(scanned_at)
6. **Status should only be**: Upcoming, Active, Ended, Cancelled (never Late/Partial/Missed)

---

## Issue 3: SCHEDULED Mode - Next Checkpoint Highlighting

### Current Implementation

Looking at `src/pages/GuardDashboard.jsx` lines 139-141:
```javascript
const isNext = !isCompleted && currentRound.checkpoints.filter(c => c.completed).length === currentRound.checkpoints.indexOf(checkpoint)
```

**Logic**: The checkpoint is "next" if:
- It's not completed
- AND the number of completed checkpoints equals its index

**Problem**: This assumes checkpoints are in the order they should be scanned!
- But the checkpoint list might not be ordered
- The assignment might not specify an order

### What Should Happen

From requirements:
1. ✓ Keep progress bar "2 of 3"
2. ✗ Highlight THE NEXT checkpoint still due (we highlight based on index, not assignment order)
3. ✗ Show assignment's listed order (we don't have an order field!)
4. ✓ Guards may scan in any order (this works)
5. ✓ Show which are done (this works)

### Fix Needed

1. **Add `order` or `sequence` field to `assignment_checkpoints` table**
2. **Sort checkpoints by this order when displaying**
3. **Highlight the FIRST uncompleted checkpoint in that order**

**Alternative**: If no order is specified, don't highlight any as "next" - just show which are done/pending

---

## Issue 4: One Source of Truth

### Current Status: Multiple Calculations

**Problem**: Progress/status is calculated in multiple places:

1. **Frontend** (`src/pages/ScanQR.jsx` line 735):
```javascript
const mode = assignment?.mode || 'FREE'
```

2. **Backend** (`patrol-backend/src/utils/rounds.js` lines 320-346):
```javascript
export async function getAssignmentProgress(assignmentId) {
  // Calculates total, completed, percentage
}
```

3. **Guard Mobile** (`patrol-backend/src/controllers/guards-patrol.controller.js` lines 125-141):
```javascript
// Calculate overall progress (all rounds)
let totalCheckpoints = 0
let completedCheckpoints = 0

for (const round of allRounds) {
  const rcs = await RoundCheckpoint.findAll({
    where: { roundId: round.id }
  })
  totalCheckpoints += rcs.length
  completedCheckpoints += rcs.filter(rc => rc.scanId !== null).length
}
```

### Duplicate/Unused Screens

Need to inventory:
- Dashboard components
- Upcoming Patrols page
- Assignments page
- Command Center
- Guard mobile screens

### Fix Needed

1. **Create single backend function**: `getAssignmentStatus(assignmentId)`
   - Returns: mode, status, counts, progress, compliance
   - Mode-aware: different output for FREE vs SCHEDULED
2. **Use this function everywhere**: Dashboard, Reports, PDF, Mobile
3. **Cache results** for performance
4. **Mode is immutable**: Assignment's mode field never changes after creation

---

## Proposed Database Migration

### For FREE Mode Fix

```sql
-- Add flag to distinguish how scans are matched
ALTER TABLE scans ADD COLUMN matched_to_round BOOLEAN DEFAULT true;

-- For FREE mode scans, we'll set matched_to_round = false
-- and directly link to assignment instead of round
ALTER TABLE scans ADD COLUMN assignment_id INTEGER REFERENCES assignments(id);

-- Add index for FREE mode scan queries
CREATE INDEX idx_scans_assignment_date ON scans(assignment_id, DATE(scanned_at AT TIME ZONE 'Africa/Nairobi'));
```

### For Checkpoint Ordering

```sql
-- Add order field to assignment_checkpoints
ALTER TABLE assignment_checkpoints ADD COLUMN display_order INTEGER;

-- Update existing records with arbitrary order
UPDATE assignment_checkpoints ac
SET display_order = subq.rn
FROM (
  SELECT id, ROW_NUMBER() OVER (PARTITION BY assignment_id ORDER BY checkpoint_id) as rn
  FROM assignment_checkpoints
) subq
WHERE ac.id = subq.id;
```

---

## Test Plan

### Test 1: Checkpoint Recognition
**Setup**:
- Create checkpoint "Gate A" in Branch 1
- Create guard "John" in Branch 1
- Print QR code for Gate A

**Test Cases**:
1. ✓ John scans Gate A → Should show "Checked in at Gate A"
2. ✓ Create guard "Mary" in Branch 2 → Mary scans Gate A QR → Should show error "This checkpoint belongs to a different branch"
3. ✓ Delete Gate A → John scans QR → Should show "Checkpoint not found"

### Test 2: FREE Mode - Multiple Scans
**Setup**:
- Create FREE assignment for John
- Assign checkpoints: Gate A, Lobby, Roof
- Shift: 8am - 4pm

**Test Cases**:
1. ✓ John scans Gate A at 9am → Count: 1
2. ✓ John scans Gate A at 9:01am (60 seconds later) → Count: 2 (not duplicate)
3. ✓ John scans Gate A at 10am → Count: 3
4. ✗ Nowhere should show "Late" label
5. ✗ No progress bar "1/3" should show
6. ✓ Should show "Scans today: 3"

**Query to verify**:
```sql
SELECT 
  s.id,
  s.scanned_at,
  s.flag,
  pr.status as round_status,
  rc.on_time
FROM scans s
LEFT JOIN round_checkpoints rc ON rc.scan_id = s.id
LEFT JOIN patrol_rounds pr ON pr.id = rc.round_id
WHERE s.guard_id = {johnId}
  AND DATE(s.scanned_at AT TIME ZONE 'Africa/Nairobi') = CURRENT_DATE
ORDER BY s.scanned_at;
```

**Expected**: All scans have `flag = NULL`, no round association

### Test 3: SCHEDULED Mode - Progress & Late
**Setup**:
- Create SCHEDULED assignment for Mary
- Assign checkpoints: Gate A, Lobby, Roof (in this order)
- Slots: 10am-11am, 11am-12pm, 12pm-1pm
- Grace: 10 minutes

**Test Cases**:
1. ✓ At 10:00am → UI shows "Next: Gate A" (highlighted)
2. ✓ Mary scans Gate A at 10:30am → Progress "1/3", Next: Lobby
3. ✓ Mary scans Lobby at 10:50am → Progress "2/3", Next: Roof
4. ✓ Mary scans Roof at 11:05am (after 11am slot starts) → Marked "late" for 10am slot
5. ✓ Round 1 (10am-11am) → Status: "completed_late"
6. ✓ Round 2 (11am-12pm) → Status: "pending", shows all 3 checkpoints again

### Test 4: Mode Persistence
**Setup**:
- Create SCHEDULED assignment #1 for John
- Assignment mode: SCHEDULED
- Create some scans

**Test Cases**:
1. ✓ Change system settings to FREE mode
2. ✓ View Assignment #1 → Should still show SCHEDULED behavior (progress bar, rounds)
3. ✓ View Assignment #1 history → Should calculate compliance as SCHEDULED
4. ✓ Create new Assignment #2 → Should use FREE mode (current setting)

---

## Manual Checklist for Each Screen

### Guard Mobile (ScanQR page)

**FREE Mode**:
- [ ] No progress bar visible
- [ ] No "1/3" or "2 of 3" text
- [ ] No percentage shown
- [ ] Shows "Scans today: X"
- [ ] Recent scans list with times
- [ ] No "Late" labels
- [ ] No "Next" checkpoint highlighted
- [ ] Can scan same checkpoint multiple times

**SCHEDULED Mode**:
- [ ] Progress bar shows current round (e.g., "2/3")
- [ ] Percentage is for current round only
- [ ] Next checkpoint is highlighted
- [ ] Shows due time for next checkpoint
- [ ] Shows "Late" if scan after grace period
- [ ] Shows when next round starts

### Dashboard (Assignments List)

**FREE Mode Assignments**:
- [ ] Status: Upcoming / Active / Ended / Cancelled (never Late/Partial)
- [ ] Shows "X scans today"
- [ ] No completion percentage
- [ ] No compliance score

**SCHEDULED Mode Assignments**:
- [ ] Status: Upcoming / On Track / Late / Partial / Completed / Missed / Cancelled
- [ ] Shows completion percentage
- [ ] Shows compliance (on-time vs late)
- [ ] Shows rounds completed

### Reports Page

**FREE Mode Section**:
- [ ] Shows total scan count per assignment
- [ ] Shows scans per day chart
- [ ] Shows scans per checkpoint
- [ ] NO compliance metrics

**SCHEDULED Mode Section**:
- [ ] Shows completion rates
- [ ] Shows on-time vs late percentages
- [ ] Shows rounds completed
- [ ] Shows checkpoint coverage

### PDF Export

**FREE Mode**:
- [ ] Assignment header shows "Mode: FREE"
- [ ] Lists all scans with timestamps
- [ ] No "Late" labels
- [ ] Summary shows total scans

**SCHEDULED Mode**:
- [ ] Assignment header shows "Mode: SCHEDULED"
- [ ] Groups by rounds
- [ ] Shows on-time vs late
- [ ] Summary shows completion %

---

## Next Steps

1. **Confirm Analysis**: Review this investigation report
2. **Prioritize Fixes**: Which issue to tackle first?
3. **Database Backup**: Before making schema changes
4. **Test Database**: Set up test environment with sample data

**Estimated Time**:
- Issue 1 (Unknown Checkpoint): 2-3 hours
- Issue 2 (FREE Mode Redesign): 1-2 days (backend + frontend)
- Issue 3 (Next Highlighting): 3-4 hours
- Issue 4 (Single Source of Truth): 1 day

**Total**: 3-4 days for complete fix

