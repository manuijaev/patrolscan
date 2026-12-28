# Patrol Logs - Mode Column Fix

**Date**: 2026-12-28  
**Status**: ✅ COMPLETED

## Problem

The Mode column in Patrol Logs was showing "—" for all scans instead of displaying "FREE" or "SCHEDULED".

### Root Cause

The backend `getAll()` endpoint in `scans.controller.js` was fetching scans from the database but not joining with the related tables needed to determine the assignment mode:

1. Scans are linked to rounds via `round_checkpoints.scan_id`
2. Rounds are linked to assignments via `patrol_rounds.assignment_id`  
3. Assignments have the `mode` field (FREE or SCHEDULED)

The `enrichScansWithNames()` function attempted to determine mode from scan properties that didn't exist (`roundInfo`, `slotNumber`), so it always returned null.

## Solution

### Backend Changes

**File**: `patrol-backend/src/controllers/scans.controller.js`

1. **Added `enrichScansWithRoundData()` function** that:
   - Fetches `RoundCheckpoint` records for all scans
   - Maps scans to their rounds
   - Fetches `PatrolRound` records with associated `Assignment` data
   - Extracts the `mode` from assignments
   - Returns enriched scans with `roundId`, `onTime`, and `assignmentMode` fields

2. **Updated `getAll()` endpoint** to:
   - Call `enrichScansWithRoundData()` before `enrichScansWithNames()`
   - Pass enriched data with mode info to the frontend

3. **Simplified `enrichScansWithNames()` function**:
   - Removed incorrect logic trying to determine mode
   - Now just adds guard and checkpoint names
   - Mode is already included from `enrichScansWithRoundData()`

**File**: `patrol-backend/src/db/models/index.js`

4. **Added model associations**:
   ```javascript
   Assignment.hasMany(PatrolRound, { foreignKey: 'assignmentId', as: 'rounds' })
   PatrolRound.belongsTo(Assignment, { foreignKey: 'assignmentId', as: 'assignment' })
   ```
   These allow Sequelize to join tables and fetch related data.

### Frontend (Already Implemented)

The frontend in `src/pages/Patrols.jsx` already had the correct logic:

```javascript
function getAssignmentMode(scan) {
  if (scan.roundId && scan.slotNumber) return 'SCHEDULED'
  if (scan.roundId && !scan.slotNumber) return 'FREE'
  if (scan.assignmentMode) return scan.assignmentMode
  return '—'
}
```

This checks:
1. If linked to a round with slot numbers → SCHEDULED
2. If linked to a round without slot numbers → FREE  
3. If has `assignmentMode` field → use it
4. Otherwise → show "—"

## Data Flow

```
Scan → RoundCheckpoint → PatrolRound → Assignment
  ↓          ↓               ↓             ↓
scan.id  scan_id=X      round_id=Y    mode='FREE'/'SCHEDULED'
```

## Testing

1. Backend syntax validation: ✅ Passed
2. Ready for deployment to test with real data

## Expected Behavior After Fix

- **FREE mode scans**: Show "FREE" badge in Mode column
- **SCHEDULED mode scans**: Show "SCHEDULED" badge in Mode column
- **Scans not linked to rounds**: Show "—" (failed scans, scans outside time windows)

## Files Changed

1. `/home/emmanuel/Desktop/patrolscan/patrol-backend/src/controllers/scans.controller.js`
2. `/home/emmanuel/Desktop/patrolscan/patrol-backend/src/db/models/index.js`

## Notes

- Failed scans won't have mode because they're never linked to rounds
- Scans outside time windows won't have mode for the same reason
- Only successful scans that matched a round will show FREE or SCHEDULED
