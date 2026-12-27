# PatrolScan System Flow Analysis: FREE vs SCHEDULED Mode
## Complete Technical Deep-Dive (Database → Backend → Frontend)

**Date:** 27 Dec 2026  
**Purpose:** Comprehensive analysis of how FREE and SCHEDULED assignments work, identifying broken logic and data inconsistencies

---

## 🗄️ DATABASE LAYER

### Core Tables & Relationships

#### 1. `assignments` Table
```sql
CREATE TABLE assignments (
  id SERIAL PRIMARY KEY,
  admin_id INTEGER NOT NULL,
  guard_id INTEGER NOT NULL,
  starts_at TIMESTAMP NOT NULL,
  ends_at TIMESTAMP NOT NULL,
  mode VARCHAR(20) NOT NULL CHECK (mode IN ('FREE', 'SCHEDULED')),
  schedule_snapshot JSONB,  -- Stores schedule config for SCHEDULED mode
  status VARCHAR(20) NOT NULL DEFAULT 'upcoming',
    -- Valid: upcoming, in_progress, completed, partial, missed, cancelled
  replaces_assignment_id INTEGER,
  notes TEXT,
  cancelled_reason TEXT,
  created_by INTEGER,
  supervisor_id INTEGER,
  cancelled_by INTEGER,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);
```

**Key Fields:**
- `mode`: Determines round generation strategy
- `schedule_snapshot`: JSONB storing `{startTime, endTime, frequencyMinutes, graceMinutes}`
- `status`: Assignment lifecycle state

#### 2. `assignment_checkpoints` Table (Junction)
```sql
CREATE TABLE assignment_checkpoints (
  assignment_id INTEGER NOT NULL,
  checkpoint_id TEXT NOT NULL,
  PRIMARY KEY (assignment_id, checkpoint_id)
);
```

**Purpose:** Links which checkpoints belong to an assignment

#### 3. `patrol_rounds` Table
```sql
CREATE TABLE patrol_rounds (
  id SERIAL PRIMARY KEY,
  admin_id INTEGER NOT NULL,
  assignment_id INTEGER,  -- NULL = "open round" (any guard can scan)
  starts_at TIMESTAMP NOT NULL,
  ends_at TIMESTAMP NOT NULL,
  grace_minutes INTEGER NOT NULL DEFAULT 0,
  status VARCHAR(20) NOT NULL DEFAULT 'pending',
    -- Valid: pending, completed, completed_late, partial, missed, cancelled
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);
```

**Key Concepts:**
- **FREE Mode:** 1 round covering entire assignment duration (grace = 0)
- **SCHEDULED Mode:** Multiple rounds based on time slots
- **Open Rounds:** `assignment_id = NULL` - unassigned checkpoints for a time slot

#### 4. `round_checkpoints` Table (Junction)
```sql
CREATE TABLE round_checkpoints (
  round_id INTEGER NOT NULL,
  checkpoint_id TEXT NOT NULL,
  scan_id TEXT,  -- Links to scans.id when checkpoint is scanned
  on_time BOOLEAN,  -- TRUE if scanned before round.ends_at (not grace period)
  scanned_at TIMESTAMP,
  PRIMARY KEY (round_id, checkpoint_id)  -- ⚠️ NO 'id' COLUMN!
);
```

**Purpose:** Tracks which checkpoints must be scanned in each round

**Critical Note:** Composite primary key means you cannot `ORDER BY id` - must use `checkpoint_id` or `round_id`

#### 5. `scans` Table
```sql
CREATE TABLE scans (
  id TEXT PRIMARY KEY,  -- Format: "scan-{timestamp}-{random}"
  guard_id INTEGER NOT NULL,
  checkpoint_id TEXT NOT NULL,
  scanned_at TIMESTAMP DEFAULT NOW(),
  result VARCHAR(20) DEFAULT 'passed',  -- passed, failed
  failure_reason TEXT,
  location JSONB,  -- {latitude, longitude, accuracy}
  image_url TEXT,
  notes TEXT,
  is_alert BOOLEAN DEFAULT FALSE,  -- SOS emergency alert
  alert_acknowledged BOOLEAN DEFAULT FALSE,
  client_scan_id UUID UNIQUE,  -- For deduplication
  received_at TIMESTAMP DEFAULT NOW(),
  flag VARCHAR(50)  -- duplicate, off_route, not_your_assignment, outside_window
);
```

**Purpose:** Every checkpoint scan is recorded here, regardless of whether it matches a round

---

## 🔄 BACKEND LAYER

### Assignment Creation Flow

#### Step 1: Admin Creates Assignment
**Endpoint:** `POST /api/assignments`

**Input:**
```javascript
{
  guardId: 123,
  checkpointIds: ['cp-gate-a', 'cp-gate-b'],
  startsAt: "2026-12-27T08:00",  // Nairobi time (frontend local)
  endsAt: "2026-12-27T16:00",
  notes: "Morning shift"
}
```

**Backend Process:**
1. Convert `startsAt`/`endsAt` from Nairobi time to UTC
2. Get admin's patrol mode (FREE or SCHEDULED)
3. Create `assignments` record
4. Create `assignment_checkpoints` records
5. Generate rounds:
   - **FREE:** Call `generateFreeRounds()` → 1 round
   - **SCHEDULED:** Call `generateScheduledRounds()` → Multiple rounds

#### Step 2A: FREE Mode Round Generation
**Function:** `generateFreeRounds(assignment, checkpointIds, transaction)`

```javascript
// Creates ONE round covering entire shift
const round = await PatrolRound.create({
  adminId: assignment.adminId,
  assignmentId: assignment.id,
  startsAt: assignment.startsAt,  // Same as assignment
  endsAt: assignment.endsAt,      // Same as assignment
  graceMinutes: 0,                // No grace period in FREE mode
  status: 'pending'
})

// Add all checkpoints to this round
for (const cpId of checkpointIds) {
  await RoundCheckpoint.create({
    roundId: round.id,
    checkpointId: cpId,
    scanId: null,
    onTime: null,
    scannedAt: null
  })
}
```

**Result:**
- 1 round per assignment
- Round duration = assignment duration
- Guards can scan anytime during the shift
- Multiple scans per checkpoint allowed

#### Step 2B: SCHEDULED Mode Round Generation
**Function:** `generateScheduledRounds(assignment, checkpointIds, scheduleConfig, transaction)`

**Schedule Config Example:**
```javascript
{
  startTime: "08:00",        // Schedule window starts
  endTime: "17:00",          // Schedule window ends
  frequencyMinutes: 15,      // Slot every 15 minutes
  graceMinutes: 10          // 10 min grace after slot ends
}
```

**Process:**
1. Generate time slot templates using `generateSlots()`
   ```javascript
   // Example slots for 08:00-09:00, 15-min frequency:
   [
     { startTime: "08:00", endTime: "08:15" },
     { startTime: "08:15", endTime: "08:30" },
     { startTime: "08:30", endTime: "08:45" },
     { startTime: "08:45", endTime: "09:00" }
   ]
   ```

2. Convert slots to actual date/time rounds using `createRoundsFromSlots()`
   - Maps "08:00" template to "2026-12-27 08:00:00 EAT" → UTC
   - Only creates rounds that fall within assignment `startsAt` to `endsAt`

3. Create database records:
   ```javascript
   for (const roundData of actualRounds) {
     const round = await PatrolRound.create({
       adminId: assignment.adminId,
       assignmentId: assignment.id,
       startsAt: roundData.startsAt,  // e.g., 2026-12-27 08:00:00 UTC
       endsAt: roundData.endsAt,      // e.g., 2026-12-27 08:15:00 UTC
       graceMinutes: 10,
       status: 'pending'
     })
     
     // Add checkpoints to this round
     for (const cpId of checkpointIds) {
       await RoundCheckpoint.create({
         roundId: round.id,
         checkpointId: cpId,
         scanId: null,
         onTime: null,
         scannedAt: null
       })
     }
   }
   ```

**Result:**
- Multiple rounds per assignment
- Each round = one time slot
- Guards must scan during slot time window + grace period

**Example Assignment:**
- Time: 13:31 - 14:31 (1 hour)
- Frequency: 15 minutes
- Checkpoints: 1 (Gate f)
- Expected rounds: 4

**Generated Rounds:**
```
Round 1: 13:31 - 13:46 (+ 10 min grace until 13:56)
Round 2: 13:46 - 14:01 (+ 10 min grace until 14:11)
Round 3: 14:01 - 14:16 (+ 10 min grace until 14:26)
Round 4: 14:16 - 14:31 (+ 10 min grace until 14:41)
```

Each round has 1 `round_checkpoints` record for Gate f.

---

### Guard Scanning Flow

#### Step 1: Guard Opens Mobile App
**Endpoint:** `GET /api/guards/me/patrol`

**Backend Logic:**
```javascript
// Find active assignment
const assignment = await Assignment.findOne({
  where: {
    guardId: req.user.id,
    status: 'in_progress',
    startsAt: { [Op.lte]: now },
    endsAt: { [Op.gt]: now }
  }
})

if (assignment.mode === 'FREE') {
  // Return all checkpoints, no specific round
  return {
    assignment,
    currentRound: null,  // No concept of "current round"
    checkpoints: [...],
    progress: { completed: X, total: Y }
  }
}

if (assignment.mode === 'SCHEDULED') {
  // Find current round (considering grace period)
  const potentialRounds = await PatrolRound.findAll({
    where: {
      assignmentId: assignment.id,
      startsAt: { [Op.lte]: now }
    }
  })
  
  const currentRound = potentialRounds.find(round => {
    const graceEnd = new Date(round.endsAt.getTime() + round.graceMinutes * 60000)
    return now <= graceEnd
  })
  
  return {
    assignment,
    currentRound: {
      id: currentRound.id,
      startsAt: currentRound.startsAt,
      endsAt: currentRound.endsAt,
      graceMinutes: currentRound.graceMinutes,
      checkpoints: [...]  // Checkpoints for THIS round
    },
    nextRound: {...},  // Next upcoming round
    upcomingRounds: [...]
  }
}
```

**Current Issue Identified:**
- Guard dashboard shows `currentRound` and `totalRounds`
- But calculation doesn't reflect actual **completed** rounds
- Shows "Round 4/4" when actually only 2 rounds completed

#### Step 2: Guard Scans QR Code
**Endpoint:** `POST /api/scans/record`

**Input:**
```javascript
{
  checkpointId: "cp-gate-f",
  latitude: -1.2921,
  longitude: 36.8219,
  accuracy: 10,
  scannedAt: "2026-12-27T14:22:00Z"
}
```

**Backend Process:**

1. **Create Scan Record**
   ```javascript
   const scan = await Scan.create({
     id: `scan-${Date.now()}-${randomId}`,
     guardId: req.user.id,
     checkpointId: data.checkpointId,
     scannedAt: data.scannedAt,
     result: 'passed',  // or 'failed' if validation fails
     location: { latitude, longitude, accuracy }
   })
   ```

2. **Match Scan to Round** (`matchScanToRound()`)
   ```javascript
   // Find candidate rounds
   const candidates = await findCandidateRounds(
     guardId, 
     checkpointId, 
     scannedAt, 
     adminId
   )
   
   // Priority:
   // 1. Guard's own assigned round
   // 2. Open round (any guard can scan)
   // 3. Earliest ends_at
   
   if (candidates.length === 0) {
     // Scan doesn't match any round
     scan.flag = 'outside_window' // or other flag
     return { matched: false }
   }
   
   const best = candidates[0]
   const isOnTime = scannedAt < best.round.endsAt
   
   return {
     matched: true,
     round: best.round,
     roundCheckpoint: best.roundCheckpoint,
     onTime: isOnTime
   }
   ```

3. **Update Round Checkpoint**
   ```javascript
   if (match.matched) {
     await RoundCheckpoint.update({
       scanId: scan.id,
       onTime: match.onTime,
       scannedAt: scan.scannedAt
     }, {
       where: {
         roundId: match.round.id,
         checkpointId: scan.checkpointId
       }
     })
     
     // Update round status
     await updateRoundStatus(match.round.id)
   }
   ```

4. **Update Round Status** (`updateRoundStatus()`)
   ```javascript
   const checkpoints = await RoundCheckpoint.findAll({
     where: { roundId }
   })
   
   const total = checkpoints.length
   const scanned = checkpoints.filter(c => c.scanId !== null).length
   const onTime = checkpoints.filter(c => c.onTime === true).length
   
   const now = new Date()
   const windowClosed = now > (round.endsAt + grace)
   
   if (scanned === total) {
     round.status = onTime < total ? 'completed_late' : 'completed'
   } else if (windowClosed) {
     round.status = scanned > 0 ? 'partial' : 'missed'
   } else {
     round.status = 'pending'
   }
   ```

---

### Assignment Progress Calculation

#### Function: `getAssignmentProgress(assignmentId)`

```javascript
const rounds = await PatrolRound.findAll({
  where: { assignmentId }
})

let totalCheckpoints = 0
let completedCheckpoints = 0

for (const round of rounds) {
  const checkpoints = await RoundCheckpoint.findAll({
    where: { roundId: round.id }
  })
  
  totalCheckpoints += checkpoints.length
  completedCheckpoints += checkpoints.filter(c => c.scanId !== null).length
}

return {
  total: totalCheckpoints,
  completed: completedCheckpoints,
  percentage: (completedCheckpoints / totalCheckpoints) * 100
}
```

**Example for SCHEDULED Assignment:**
- 4 rounds × 1 checkpoint = 4 total checkpoints
- 2 rounds completed = 2 scans done
- Progress: `{ completed: 2, total: 4, percentage: 50 }`

---

### Assignment Display Fields Calculation

#### Function: `getAssignmentDisplayFields(assignment)`

This is called when fetching assignments for the admin dashboard.

**For FREE Mode:**
```javascript
// Count ALL successful scans by guard TODAY (Nairobi timezone)
const scannedToday = await Scan.count({
  where: {
    guardId: assignment.guardId,
    result: { [Op.ne]: 'failed' },
    isAlert: { [Op.ne]: true },
    scannedAt: {
      [Op.gte]: todayStartUTC,
      [Op.lt]: todayEndUTC
    }
  }
})

return { scansToday: scannedToday }
```

**For SCHEDULED Mode:**
```javascript
const rounds = await PatrolRound.findAll({
  where: { 
    assignmentId: assignment.id,
    status: { [Op.notIn]: ['cancelled'] }
  },
  order: [['startsAt', 'ASC']]
})

// Find current or next round
let currentRoundIndex = -1
let nextCheckpoint = null
let timeToNext = null

for (let i = 0; i < rounds.length; i++) {
  const round = rounds[i]
  const graceEnd = new Date(round.endsAt.getTime() + round.graceMinutes * 60000)
  
  if (now >= round.startsAt && now <= graceEnd) {
    // This is the current round
    currentRoundIndex = i
    
    // Find next uncompleted checkpoint
    const roundCheckpoints = await RoundCheckpoint.findAll({
      where: { roundId: round.id },
      order: [['checkpointId', 'ASC']]  // ⚠️ NOT 'id'!
    })
    
    const nextUncompleted = roundCheckpoints.find(rc => !rc.scanId)
    if (nextUncompleted) {
      nextCheckpoint = { name: "...", id: "..." }
      timeToNext = calculateTimeLeft(graceEnd, now)
    }
    break
  }
}

return {
  currentRound: currentRoundIndex + 1,  // ⚠️ This is ACTIVE round, not COMPLETED
  totalRounds: rounds.length,
  nextCheckpoint,
  timeToNext
}
```

**🚨 CRITICAL ISSUE IDENTIFIED:**

The `currentRound` field returns the **active/current round index**, NOT the number of **completed rounds**.

**Example:**
- Assignment has 4 rounds
- Rounds 1 & 2: completed ✅
- Round 3: active (in grace period) ⏳
- Round 4: upcoming 📅

**Current Logic Returns:**
```javascript
{
  currentRound: 3,  // ❌ WRONG - This is the active round, not completed count
  totalRounds: 4,
  nextCheckpoint: "Gate f",
  timeToNext: "6 min"
}
```

**UI Displays:** "Round 3/4"

**User Sees:** Looks like 3 rounds completed ✅ ✅ ✅ ⏳

**Reality:** Only 2 rounds completed ✅ ✅ ⏳ 📅

---

## 🎨 FRONTEND LAYER

### Assignment Row Component

**File:** `/src/components/assignments/AssignmentRow.jsx`

#### Current Implementation (BROKEN):

```javascript
function getProgressDisplay() {
  if (assignment.mode === 'SCHEDULED') {
    const progress = assignment.progress || { completed: 0, total: 0 }
    const currentRound = assignment.currentRound || 0  // ⚠️ This is ACTIVE round
    const totalRounds = assignment.totalRounds || 0
    
    // ❌ WRONG CALCULATION
    const completedRounds = Math.floor((progress.completed / (progress.total / totalRounds)) || 0)
    
    return (
      <button onClick={() => openRoundsModal()}>
        Round {completedRounds}/{totalRounds}  // ❌ Shows wrong number
      </button>
    )
  }
}
```

**What It's Trying To Do:**
```
completedRounds = floor(completed / (total / totalRounds))
                = floor(2 / (4 / 4))
                = floor(2 / 1)
                = 2  ✅ Correct by accident!
```

**But This Breaks When:**
- Assignment: 4 rounds, 2 checkpoints each = 8 total
- Completed: 3 checkpoints (1.5 rounds)
- Calculation: `floor(3 / (8 / 4))` = `floor(3 / 2)` = 1
- Reality: Should show partial progress (not full rounds)

#### Rounds Modal (Also BROKEN):

**Current Logic:**
```javascript
const response = await api.get(`/assignments/${id}/rounds`)
const rounds = response.data.rounds || []

rounds.map((round, idx) => {
  const progress = round.progress || { completed: 0, total: 0 }
  const isCompleted = progress.completed === progress.total
  const isMissed = round.status === 'missed'
  const isPartial = progress.completed > 0 && progress.completed < progress.total
  
  return (
    <div>
      Slot {idx + 1}
      {isCompleted && <span>✓ Completed</span>}
      {isMissed && <span>✗ Missed</span>}
      {isPartial && <span>⚠ Partial</span>}
      {progress.completed}/{progress.total} scans
    </div>
  )
})
```

**Problem:** The `progress` field on each round is NOT being returned by the backend!

**Backend Returns:**
```javascript
// GET /api/assignments/:id/rounds
{
  rounds: [
    {
      id: 247,
      startsAt: "2026-12-27T13:31:00Z",
      endsAt: "2026-12-27T13:46:00Z",
      graceMinutes: 10,
      status: "completed",
      progress: undefined  // ❌ NOT INCLUDED!
    },
    ...
  ]
}
```

**Frontend Expects:**
```javascript
{
  rounds: [
    {
      id: 247,
      progress: { completed: 1, total: 1, percentage: 100 }  // ❌ MISSING!
    },
    ...
  ]
}
```

**Result:** Modal shows "0/0 scans" or nothing because `progress` is undefined.

---

## 🐛 IDENTIFIED ISSUES & ROOT CAUSES

### Issue #1: Round Count Shows Active, Not Completed

**Location:** Backend `getAssignmentDisplayFields()`

**Problem:**
```javascript
// Returns index of ACTIVE round
currentRound: currentRoundIndex + 1
```

**Should Be:**
```javascript
// Return count of COMPLETED rounds
const completedRounds = rounds.filter(r => 
  ['completed', 'completed_late'].includes(r.status)
).length

return {
  completedRounds: completedRounds,
  currentRound: currentRoundIndex + 1,  // Keep for "Next" info
  totalRounds: rounds.length
}
```

---

### Issue #2: Rounds Endpoint Missing Progress Data

**Location:** Backend `getAssignmentRounds()`

**Current:**
```javascript
const enrichedRounds = await Promise.all(rounds.map(async (round) => {
  const roundCheckpoints = await RoundCheckpoint.findAll({
    where: { roundId: round.id }
  })
  
  const completed = roundCheckpoints.filter(rc => rc.scanId !== null).length
  const total = roundCheckpoints.length
  
  return {
    ...round.toJSON(),
    progress: {
      completed,
      total,
      percentage: total > 0 ? Math.round((completed / total) * 100) : 0
    }
  }
}))
```

**Problem:** This code EXISTS in the backend but the frontend doesn't receive it!

**Reason:** Need to verify if this endpoint is actually being called correctly.

---

### Issue #3: Frontend Calculation Logic Flawed

**Location:** `AssignmentRow.jsx` `getProgressDisplay()`

**Problem:**
```javascript
const completedRounds = Math.floor((progress.completed / (progress.total / totalRounds)) || 0)
```

**Why It's Wrong:**
- Assumes equal checkpoints per round
- Fails with partial round completion
- Doesn't use actual round status from database

**Should Be:**
```javascript
// Use completedRounds from backend
const completedRounds = assignment.completedRounds || 0
const totalRounds = assignment.totalRounds || 0

return `Round ${completedRounds}/${totalRounds} (${progress.completed} scans)`
```

---

### Issue #4: Partial/Missed Status Not Visible

**Location:** Rounds modal

**Problem:** Backend returns round statuses but frontend only checks `progress` to determine state.

**Backend Round Statuses:**
- `completed` ✅
- `completed_late` 🕐
- `partial` ⚠️
- `missed` ❌
- `pending` ⏳

**Frontend Should:**
1. Check `round.status` FIRST
2. Fall back to `progress` calculation if status is 'pending'

---

### Issue #5: Assignment Status Not Updating

**Location:** Backend `getAssignments()`

**Current (Recent Fix):**
```javascript
if (assignment.status === 'in_progress' && now > assignment.endsAt) {
  const newStatus = allCompleted ? 'completed' : 'partial'
  await assignment.update({ status: newStatus })
}
```

**Problem:** This updates assignment, but doesn't update ROUND statuses!

**Should Also:**
```javascript
// Close expired rounds
for (const round of expiredRounds) {
  await updateRoundStatus(round.id)
}
```

---

## 📊 CORRECT FLOW SUMMARY

### FREE Mode

**Assignment Created:**
- 1 assignment record
- 1 round (covers entire shift)
- N round_checkpoints (one per checkpoint)

**Guard Scans:**
- Scan record created
- Matched to the single round
- Round status updated when all checkpoints scanned

**Display:**
- Show: "X scans completed"
- No concept of rounds/slots

---

### SCHEDULED Mode

**Assignment Created:**
- 1 assignment record
- M rounds (based on time slots)
- N × M round_checkpoints (checkpoints per round × number of rounds)

**Guard Scans:**
- Scan record created
- Matched to current/nearest round considering grace period
- Round status updated:
  - `completed`: All checkpoints scanned before `endsAt`
  - `completed_late`: All scanned, but some after `endsAt` (in grace)
  - `partial`: Some checkpoints scanned, window closed
  - `missed`: No checkpoints scanned, window closed

**Display:**
- Show: "Round X/Y (Z scans)"
  - X = **completed** rounds (status = completed/completed_late)
  - Y = total rounds
  - Z = total checkpoint scans done

---

## 🎯 WHAT NEEDS TO BE FIXED

### Backend Changes Needed:

1. **Add `completedRounds` field to `getAssignmentDisplayFields()`**
   - Count rounds with status `completed` or `completed_late`
   - Return separately from `currentRound`

2. **Verify `getAssignmentRounds()` returns progress**
   - Code exists but may not be working
   - Test endpoint: `GET /api/assignments/:id/rounds`

3. **Add batch round status update when assignment ends**
   - Close all pending rounds when assignment transitions to final status

### Frontend Changes Needed:

1. **Update `AssignmentRow.jsx`**
   - Use `assignment.completedRounds` from backend
   - Remove flawed calculation
   - Show: `Round {completedRounds}/{totalRounds} ({scans} scans)`

2. **Fix rounds modal**
   - Use `round.status` to determine state
   - Show progress bar based on `round.progress`
   - Handle case where progress is undefined

3. **Add better visual indicators**
   - Completed rounds: Green ✅
   - Partial rounds: Yellow ⚠️
   - Missed rounds: Red ❌
   - Pending: Gray ⏳

---

## 📝 TEST CASE WALKTHROUGH

### Scenario: 1-hour SCHEDULED assignment

**Setup:**
- Guard: John Weru
- Checkpoint: Gate f (1 checkpoint)
- Time: 13:31 - 14:31
- Frequency: 15 minutes
- Grace: 10 minutes

**Expected Rounds:**
1. Slot 1: 13:31-13:46 (grace until 13:56)
2. Slot 2: 13:46-14:01 (grace until 14:11)
3. Slot 3: 14:01-14:16 (grace until 14:26)
4. Slot 4: 14:16-14:31 (grace until 14:41)

**Reality Check (From Your Screenshot):**

**What Backend Shows:**
```
Slot 1: 01:45 PM - 02:00 PM ✓ Completed (1/1 scans)
Slot 2: 02:00 PM - 02:15 PM ✓ Completed (1/1 scans)
Slot 3: 02:15 PM - 02:30 PM (0/1 scans)
Slot 4: 02:30 PM - 02:31 PM (0/1 scans)

Total Rounds: 4
Completed: 2
Partial: 0  ❌ WRONG - Slot 3 & 4 should be "Missed"
Missed: 0   ❌ WRONG
```

**Problem Analysis:**

1. **Times Don't Match Setup**
   - Setup says: 13:31-14:31
   - Modal shows: 01:45 PM - 02:31 PM (13:45-14:31)
   - **Issue:** Timezone conversion or rounding error?

2. **Status Wrong**
   - Slots 3 & 4 show no status badge
   - Should show "✗ Missed" if grace period passed
   - Current time is past 14:41 (grace end for slot 4)

3. **Summary Wrong**
   - Shows "0 Partial, 0 Missed"
   - Should show "2 Missed" for slots 3 & 4

**Root Cause:**
- Round status not being updated to "missed"
- Frontend not reading round.status correctly
- Backend `updateRoundStatus()` not being called

---

## 🔍 DEBUGGING CHECKLIST

### Database Queries to Run:

```sql
-- Check assignment
SELECT id, guard_id, starts_at, ends_at, mode, status 
FROM assignments 
WHERE guard_id = [john's id] 
ORDER BY created_at DESC 
LIMIT 1;

-- Check rounds
SELECT id, starts_at, ends_at, grace_minutes, status
FROM patrol_rounds
WHERE assignment_id = [assignment_id]
ORDER BY starts_at ASC;

-- Check round checkpoints
SELECT rc.round_id, rc.checkpoint_id, rc.scan_id, rc.on_time, rc.scanned_at,
       pr.starts_at, pr.ends_at, pr.status
FROM round_checkpoints rc
JOIN patrol_rounds pr ON rc.round_id = pr.id
WHERE pr.assignment_id = [assignment_id]
ORDER BY pr.starts_at ASC;

-- Check actual scans
SELECT id, checkpoint_id, scanned_at, result
FROM scans
WHERE guard_id = [john's id]
AND scanned_at >= [assignment start]
ORDER BY scanned_at ASC;
```

### API Endpoints to Test:

```bash
# Get assignment details
GET /api/assignments?guardId=[id]

# Get rounds for assignment
GET /api/assignments/[id]/rounds

# Get guard's patrol view
GET /api/guards/me/patrol
```

---

## 🏁 CONCLUSION

The PatrolScan system has a **data flow disconnect** between:
1. What the DATABASE stores (round statuses)
2. What the BACKEND calculates (active round vs completed rounds)
3. What the FRONTEND displays (derived calculations)

**The core issue:** Round status updates are not propagating correctly, and the frontend is trying to calculate completed rounds instead of reading them from the backend.

**The fix requires:** Backend to provide accurate completed round counts, and frontend to trust that data instead of deriving it.

---

**Document Version:** 1.0  
**Last Updated:** 27 Dec 2026, 15:30 EAT  
**Author:** System Analysis (AI)
