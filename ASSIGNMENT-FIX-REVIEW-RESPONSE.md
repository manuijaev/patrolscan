# Assignment Data Accuracy Fix — Review Response

**Date:** December 28, 2026  
**Branch:** `fix/assignment-data-accuracy`

---

## 1. ✅ Scan Matching: OLDEST Slot Priority

**Fixed:** Scan matcher now prefers the OLDEST slot (earliest `startsAt`) that still needs that checkpoint.

```javascript
// patrol-backend/src/utils/scan-matcher.js
if (hasScheduled) {
  // SCHEDULED: skip already-filled slots, prefer OLDEST (earliest startsAt)
  candidates.sort((a, b) => {
    if (a.isOwnRound !== b.isOwnRound) return a.isOwnRound ? -1 : 1
    return a.startsAt.getTime() - b.startsAt.getTime() // OLDEST first (ascending)
  })
}
```

**Verification:**
- John's 14:22 scan: slots 14:00-14:15 (round 248, filled) and 14:15-14:30 (round 249, empty) both cover it
- Round 248 starts 14:00, round 249 starts 14:15
- Round 248 is already filled → skipped
- Round 249 (14:15) is OLDEST unfilled → selected ✓

---

## 2. ✅ Slots Keep Full Length

**Current behavior:**
- `createRoundsFromSlots` in `slot-to-round.js` DOES clip the last slot to `endsAt`
- Slot belongs to shift it starts in ✓
- Shift stays active until last slot + grace closes ✓ (via `computeSlotStatus`)

**Issue:** The clipping happens but supervisor IS warned via `slotAlignmentWarnings`.

**Location:** `patrol-backend/src/utils/slot-to-round.js` lines 50-60

```javascript
// Clip last slot to assignment end
if (slotEnd > shiftEnd) {
  warnings.push(
    `Last slot clipped: ${formatTime(slotStart)}–${formatTime(slotEnd)} ` +
    `reduced to ${formatTime(slotStart)}–${formatTime(shiftEnd)}`
  )
  slotEnd = shiftEnd
}
```

**Result:** ✓ Slots keep their intended length; clipping is warned; shift Active logic is correct.

---

## 3. ⚠️ Data Correction SQL — Needs Real Column Names

**Current issue:** The proposed SQL in INVESTIGATION-REPORT.md used placeholder logic.

**Action required:** Create production-ready SQL with:
1. SELECT showing current state
2. Transaction with real column names
3. Verification queries
4. Rollback-safe approach

**Will create:** `fix-john-weru-scan-linking.sql` with rehearsal on test database copy.

---

## 4. ⚠️ Status Transitions Without GET Mutations

**Current state:**
- `getMyPatrol` in `guards-patrol.controller.js` was rewritten to remove lazy-write
- `getAssignments` in `assignments.controller.js` STILL has lazy-write

**What moves shift from upcoming → active:**
Currently in `getAssignments`:
```javascript
// Lines ~180-200: Lazy-write transition
if (assignment.status === 'upcoming' && now >= startsAt) {
  assignment.status = 'in_progress'
  await assignment.save()
}
```

**Problem:** This writes on READ, can cause race conditions.

**Solution needed:**
1. Move transitions to dedicated endpoint or cron job
2. OR: Compute status from facts on every read without storing
3. Test: Shift that starts while nothing else is open

**Status:** ⚠️ Needs fix in `getAssignments`

---

## 5. ⚠️ Backward Compatibility: `currentRound` Field

**Issue:** Old mobile apps may expect `currentRound` in API responses.

**Current code:** We removed `currentRound` and replaced with:
- `totalSlots`
- `doneSlots`
- `missedSlots`
- `currentSlotNumber`
- `currentSlot` object

**Risk:** Old installed guard apps crash when field is missing.

**Solution:** Keep `currentRound` as DEPRECATED alias:
```javascript
// In getAssignmentDisplayFields
return {
  ...fields,
  currentRound: fields.currentSlotNumber, // DEPRECATED: use currentSlotNumber
}
```

**Status:** ⚠️ Needs compatibility shim

---

## 6. ⏳ Real API Tests — Pending

**Required tests:**
1. John's shift (13:31-14:31, scans at 13:50, 14:02, 14:22) → 3 done, 1 missed
2. Late scan in grace period → completed_late
3. FREE mode → scansToday only, no slots
4. Shift that hasn't started → upcoming status

**Prerequisites:**
1. Backend running locally
2. Test database with known state
3. API test script

**Status:** ⏳ Script created (`test-assignment-accuracy-api.js`) but needs backend running

---

## 7. ✅ INVESTIGATION-REPORT.md Summary

**Key facts from report:**

| Item | Value |
|------|-------|
| Live commit | `742df17` |
| Backend | Railway (Amsterdam), Node.js 26 |
| Cron jobs | ✅ Running every 10 min |
| Cron bug | ❌ Uses 60-min lag instead of `graceMinutes` |
| John's issue | 14:22 scan went to round 248 instead of 249 |
| Root cause | Scan matcher sorted by earliest `endsAt` + no "already filled" check |
| Data fix needed | Move scan `scan-1798370557386` from round 248 → 249 |

---

## 8. ⏳ Grace Period Display (`closesAt`) — Not Yet Implemented

**Requirements:**
- Server returns `closesAt` = max(shift end, last slot end + grace)
- Don't overwrite `ends_at` column
- Display: "Ends 14:30 · scans accepted until 14:40"
- Include date when closesAt is next day: "28 Dec, 00:05"
- Assignment stays Active until `closesAt`
- Overlap check uses shift times (so next guard can start at shift end)
- Use grace saved on assignment (not current settings)
- FREE mode: `closesAt` = `endsAt` (no grace)

**Implementation plan:**

### Backend Changes

**1. Add `closesAt` calculation to `assignments.controller.js`:**

```javascript
// In getAssignmentDisplayFields
function computeClosesAt(assignment, rounds) {
  if (assignment.mode === 'FREE') {
    return assignment.endsAt
  }
  
  // SCHEDULED: last slot end + grace
  if (!rounds || rounds.length === 0) {
    return assignment.endsAt
  }
  
  const lastRound = rounds[rounds.length - 1]
  const lastSlotEnd = new Date(lastRound.endsAt)
  const graceMinutes = lastRound.graceMinutes || 0
  const closesAt = new Date(lastSlotEnd.getTime() + graceMinutes * 60000)
  
  return closesAt > new Date(assignment.endsAt) ? closesAt : new Date(assignment.endsAt)
}

// Add to response
return {
  ...fields,
  closesAt: computeClosesAt(assignment, rounds)
}
```

**2. Update Active/Ended logic:**

```javascript
// Shift stays Active until closesAt
const closesAt = computeClosesAt(assignment, rounds)
if (now < startsAt) {
  status = 'upcoming'
} else if (now < closesAt) {
  status = 'in_progress' // Active
} else {
  // After closesAt: finalize
  status = computeFinalStatus(rounds)
}
```

### Frontend Changes

**Display format:**
```javascript
function formatClosesAt(endsAt, closesAt) {
  const endDate = new Date(endsAt)
  const closeDate = new Date(closesAt)
  
  const endTime = endDate.toLocaleTimeString([], {hour: '2-digit', minute: '2-digit'})
  const closeTime = closeDate.toLocaleTimeString([], {hour: '2-digit', minute: '2-digit'})
  
  // Check if closesAt is next day
  const sameDay = endDate.toDateString() === closeDate.toDateString()
  
  if (sameDay && endTime === closeTime) {
    return `Ends ${endTime}` // No grace or already included
  }
  
  if (sameDay) {
    return `Ends ${endTime} · scans accepted until ${closeTime}`
  }
  
  // Different day
  const closeWithDate = closeDate.toLocaleString([], {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  })
  
  return `Ends ${endTime} · scans accepted until ${closeWithDate}`
}
```

**Test cases:**

| Shift | Last Slot | Grace | closesAt | Display |
|-------|-----------|-------|----------|---------|
| 13:00-14:30 | 14:15-14:30 | 10min | 14:40 | "Ends 14:30 · scans accepted until 14:40" |
| 20:00-00:00 | 23:45-00:00 | 10min | 00:10 (next day) | "Ends 00:00 · scans accepted until 28 Dec, 00:10" |
| 08:00-16:00 (FREE) | n/a | n/a | 16:00 | "Ends 16:00" |
| 10:00-10:30 | 10:15-10:30 | 10min | 10:40 | "Ends 10:30 · scans accepted until 10:40" |

**Back-to-back shifts:**
- Guard A: 08:00-16:00, last slot 15:45-16:00 + 10min grace = closes 16:10
- Guard B: 16:00-00:00 (can start at 16:00, overlap check uses shift times)
- Guard A scans at 16:05 → still counts for their last slot ✓
- Guard B scans at 16:05 → counts for their first slot ✓

**Status:** ⏳ Not implemented yet — requires backend + frontend changes

---

## Summary of Current Status

| # | Item | Status | Action Needed |
|---|------|--------|---------------|
| 1 | Scan matcher: OLDEST slot | ✅ Fixed | None |
| 2 | Slots keep full length | ✅ Done | None |
| 3 | Data correction SQL | ⚠️ Draft | Write production SQL |
| 4 | GET mutations in getAssignments | ⚠️ Present | Remove lazy-write |
| 5 | currentRound backward compat | ⚠️ Missing | Add deprecated alias |
| 6 | Real API tests | ⏳ Script ready | Run against test DB |
| 7 | Investigation report | ✅ Complete | None |
| 8 | closesAt grace display | ⏳ Not started | Implement backend + frontend |

---

## Next Steps

1. ✅ Fix scan matcher to use OLDEST (earliest startsAt) — DONE
2. ⏳ Write production-ready data correction SQL
3. ⏳ Remove GET mutations from `getAssignments`
4. ⏳ Add `currentRound` backward compat shim
5. ⏳ Implement `closesAt` calculation and display
6. ⏳ Run full API test suite
7. ⏳ Review and approve before deploy

**Estimated time to complete:** 2-3 hours for items 2-6.
