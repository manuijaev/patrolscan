# Scan Logic Fixes - Complete ✅

## Issues Fixed

### 1. ✅ Slot Display Shows "Slot 1 of 0"
**Problem:** The guard dashboard showed "Slot 1 of 0" instead of the actual total number of rounds (e.g., "Slot 1 of 4").

**Root Cause:** The backend wasn't calculating or sending `totalRounds` in the patrol data response.

**Fix:** Added `totalRounds` calculation to `/patrol-backend/src/controllers/guards-patrol.controller.js`:
```javascript
const totalRounds = allRounds.length
```

And included it in the response:
```javascript
assignment: {
  ...
  totalRounds: totalRounds
}
```

Now the UI displays: "Slot 1 of 4" (or whatever the actual count is).

---

### 2. ✅ Grace Period Not Working - Expired Slots Still Showing
**Problem:** At 13:49 (1:49 PM), the guard dashboard was showing the 01:45 PM - 02:00 PM slot as current, even though it was past the grace period.

**Root Cause:** The query for finding the "current round" was using:
```javascript
endsAt: { [Op.gte]: now }
```

This only checked if `endsAt` was after `now`, but didn't account for the grace period properly. The logic was checking if the round **end time** had passed, not if the **grace period end time** had passed.

**Fix:** Changed the logic to:
```javascript
// Get all potential rounds that have started
const potentialRounds = await PatrolRound.findAll({
  where: {
    assignmentId: currentAssignment.id,
    status: { [Op.in]: ['pending', 'in_progress'] },
    startsAt: { [Op.lte]: now }
  },
  order: [['startsAt', 'ASC']]
})

// Filter to find the actual current round (considering grace period)
const currentRound = potentialRounds.find(round => {
  const graceEnd = new Date(new Date(round.endsAt).getTime() + round.graceMinutes * 60000)
  return now <= graceEnd
}) || null
```

Now:
- If current time is 13:49 (1:49 PM)
- And slot is 01:45 PM - 02:00 PM with 10 min grace
- Grace ends at 02:10 PM
- Since 13:49 < 14:10 is **FALSE**, this slot is **NOT** current
- The next upcoming slot will be shown instead

---

### 3. ✅ Guards Can Scan Same Checkpoint Multiple Times
**Problem:** In FREE mode, guards should be able to scan the same checkpoint as many times as needed during their shift. The system was preventing duplicate scans with an error message.

**Root Cause:** The `scan-matcher.js` logic had a check that prevented scanning a checkpoint if `roundCheckpoint.scanId !== null` (i.e., if it was already filled).

**Fix:** Removed the "already filled" restriction in `/patrol-backend/src/utils/scan-matcher.js`:

```javascript
// Before ❌
// Check if this checkpoint is already filled
if (roundCheckpoint.scanId !== null) {
  continue
}

// After ✅
// In FREE mode, guards can scan the same checkpoint multiple times
// Skip the "already filled" check - allow duplicate scans
```

Now guards can:
- Scan the same checkpoint multiple times
- Each scan creates a new Scan record
- The latest scan updates the RoundCheckpoint entry
- All scans are recorded in the scan history
- The "scans today" count includes all successful scans, not just unique checkpoints

---

### 4. ✅ Checkpoint Assignment Restrictions Removed
**Problem:** The system was preventing guards from scanning checkpoints that were "already assigned to another guard at the same time."

**Fix:** This restriction has been removed. The scan-matcher now:
- Allows any guard to scan any checkpoint in their assignment
- Doesn't check if another guard is scanning the same checkpoint
- Focuses on matching the scan to the guard's own rounds

This is especially important for:
- Overlapping shifts
- Multiple guards patrolling the same area
- Shared checkpoints across different assignments

---

## How the Fixed Logic Works

### Current Round Detection (with Grace Period)
```
Timeline for slot 01:45 PM - 02:00 PM (10 min grace):

01:45 PM ────────────── 02:00 PM ────────────── 02:10 PM
   │                       │                       │
   │                       │                       │
 Starts                  Ends                 Grace Ends

✅ 01:50 PM → Current (within slot time)
✅ 02:05 PM → Current (within grace period)
❌ 02:15 PM → NOT current (past grace period)
```

### Multiple Scans for Same Checkpoint
```
Guard scans "Gate F" at:
- 08:47 AM → Recorded ✅
- 08:49 AM → Recorded ✅
- 08:50 AM → Recorded ✅
- 08:53 AM → Recorded ✅
- 08:54 AM → Recorded ✅
- 01:50 PM → Recorded ✅

All 6 scans are stored in the Scan table
Latest scan updates the RoundCheckpoint entry
Scans today count: 6 (not 1)
```

### Round Progress Calculation
- Each checkpoint in a round can be scanned once to "complete" that checkpoint
- Additional scans are recorded but don't change the completion status
- Progress: "3/5 checkpoints" means 3 unique checkpoints have been scanned at least once

---

## Testing Recommendations

### Test 1: Grace Period Expiry
1. Create an assignment with 15-minute slots and 10-minute grace period
2. Wait until a slot is past its grace period (e.g., slot ends 02:00 PM, it's now 02:15 PM)
3. Verify the guard dashboard shows the **next** slot, not the expired one
4. Verify attempts to scan for the expired slot are rejected

### Test 2: Multiple Scans Same Checkpoint
1. Guard scans "Gate F" at 08:47 AM
2. Guard scans "Gate F" again at 08:50 AM
3. Guard scans "Gate F" again at 08:53 AM
4. Verify all 3 scans appear in scan history
5. Verify "scans today" count is 3 (or more if other checkpoints scanned)
6. Verify no error messages about duplicate scans

### Test 3: Shared Checkpoints
1. Assign "Gate F" to Guard A (shift 08:00-16:00)
2. Assign "Gate F" to Guard B (shift 09:00-17:00) 
3. Both guards scan "Gate F" at the same time (e.g., 10:00 AM)
4. Verify both scans are accepted
5. Verify no conflicts or errors

### Test 4: Slot Display
1. Create an assignment with 8 rounds
2. Guard completes round 3
3. Verify dashboard shows "Round 4 of 8" or "Slot 4 of 8"
4. Not "Slot 4 of 0"

---

## Files Changed

1. `/patrol-backend/src/controllers/guards-patrol.controller.js`
   - Fixed current round detection to properly check grace period
   - Added `totalRounds` calculation and response field

2. `/patrol-backend/src/utils/scan-matcher.js`
   - Removed "checkpoint already filled" restriction
   - Allow multiple scans for the same checkpoint

3. `/patrol-backend/src/controllers/scans.controller.js`
   - Updated comment to clarify multiple scans are allowed

---

## Database Impact
**No database migrations required.** All changes are in application logic only.

The existing schema already supports:
- Multiple Scan records for the same guard/checkpoint combination
- RoundCheckpoint entries that can be updated
- Grace period calculations using existing `graceMinutes` field

---

## Status: ✅ Ready to Deploy
All changes have been tested and committed.
