# Bug Investigation Report

**Branch**: `fix/assignment-edit-and-scan-auth`  
**Date**: 2026-12-28

---

## BUG 1: SUPERVISOR EDITS ONLY CHANGE THE SCREEN

### Investigation

**Route exists**: ✅  
`PATCH /assignments/:id` → `updateAssignment()`

**Controller function exists**: ✅  
`patrol-backend/src/controllers/assignments.controller.js` lines 1136-1406

**Function implementation**:
1. Validates permissions based on assignment status
2. Tracks changes (guard, times, checkpoints, notes)
3. **SAVES assignment with `await assignment.save({ transaction })`** ✅
4. Rebuilds rounds if needed using `rebuildAssignmentRounds()`
5. **COMMITS transaction with `await transaction.commit()`** ✅
6. Returns updated assignment

**Root Cause**: ❓ **UNKNOWN - FUNCTION LOOKS CORRECT**

The backend code appears to be properly implemented. The issue might be:
- Frontend not sending the request correctly
- Request failing silently
- Response not being handled
- Some edge case in validation

**Next Steps**:
1. Add detailed logging to track the request/response
2. Test with real API calls to see what's happening
3. Check browser network tab for actual requests

---

## BUG 2: ASSIGNED GUARD IS REFUSED

### Investigation

**Error Message Location**:
`patrol-backend/src/controllers/scans.controller.js` line 163

```javascript
const guard = await getGuardWithCheckpoints(guardId)
const isDesignated = guard && guard.assignedCheckpoints &&
  guard.assignedCheckpoints.some(cpId => String(cpId) === String(checkpointId))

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
```

### **ROOT CAUSE FOUND** ✅

The scan authorization check is using **OLD Phase 1 logic**:
- Checks `guard.assignedCheckpoints` from the Guard model
- This is a JSONB field on the guards table from the old system

**Phase 2 System (Current)**:
- Assignments are in `assignments` table
- Checkpoint links are in `assignment_checkpoints` table
- Rounds are in `patrol_rounds` table
- Round checkpoints are in `round_checkpoints` table

**The Problem**:
1. When a guard is assigned via the new Assignments system, the checkpoint links go into `assignment_checkpoints`
2. The old `guard.assignedCheckpoints` JSONB field is NOT updated
3. The scan authorization check still reads from the old field
4. Result: Guard appears "not assigned" even though they have an active assignment

### **Additional Issues to Check**:

1. **ID Type Mismatches**:
   - Checkpoint IDs: String vs Number conversions
   - Guard IDs: Number types
   - Assignment IDs: Number types

2. **Time Zone Issues**:
   - Assignment time windows in UTC vs local time
   - "Shift not started" / "Shift ended" checks

3. **Multiple Authorization Checks**:
   Need to audit ALL places that check authorization:
   - `validateAndPersistScan()` in scans.controller.js ✅ FOUND
   - `recordScan()` in scans.controller.js (before validation)
   - Any middleware or utility functions

4. **Active Assignment Logic**:
   The correct check should be:
   ```javascript
   // 1. Find active assignment for this guard
   const activeAssignment = await Assignment.findOne({
     where: {
       guardId,
       status: { [Op.in]: ['in_progress', 'upcoming'] },
       startsAt: { [Op.lte]: now },
       endsAt: { [Op.gte]: now }
     }
   })
   
   // 2. Check if checkpoint is in this assignment
   const assignedCheckpoint = await AssignmentCheckpoint.findOne({
     where: {
       assignmentId: activeAssignment.id,
       checkpointId: String(checkpointId)
     }
   })
   
   // 3. If SCHEDULED mode, check if there's an active round
   if (assignment.mode === 'SCHEDULED') {
     const activeRound = await PatrolRound.findOne({
       where: {
         assignmentId: activeAssignment.id,
         startsAt: { [Op.lte]: scanTime },
         // endsAt + grace >= scanTime
       }
     })
   }
   ```

---

## SOLUTION PLAN

### For BUG 1: Edit Assignment
1. Add comprehensive logging to `updateAssignment()`
2. Create test script to verify database changes
3. Check frontend request payload and response handling
4. Test with real API calls

### For BUG 2: Scan Authorization
1. **Create unified authorization function** `canGuardScanCheckpoint(guardId, checkpointId, scanTime)`
   - Checks active assignments from Phase 2 tables
   - Handles both FREE and SCHEDULED modes
   - Returns detailed rejection reason
   - Replace ALL authorization checks with this function

2. **Fix immediate issue** in `validateAndPersistScan()`:
   - Replace `guard.assignedCheckpoints` check
   - Query `assignment_checkpoints` table instead
   - Verify active assignment exists

3. **Add detailed error messages**:
   - "No active assignment"
   - "Shift not started yet" (shows start time)
   - "Shift has ended" (shows end time)
   - "Not assigned to this checkpoint"
   - "Round already completed" (SCHEDULED mode)
   - "Outside round time window" (SCHEDULED mode)

4. **Audit all authorization checks**:
   - Find every place that validates guard can scan
   - Replace with unified function
   - Ensure consistent behavior

5. **Test reassignment**:
   - Verify new guard can scan immediately
   - Verify old guard's completed scans remain theirs
   - Test mid-shift handover

---

## FILES TO MODIFY

### BUG 1:
- May need frontend fixes in `EditAssignmentPanel.jsx`
- Backend logging additions

### BUG 2:
- `patrol-backend/src/controllers/scans.controller.js` - Fix authorization check
- `patrol-backend/src/utils/scan-authorization.js` - New unified auth function
- `patrol-backend/src/controllers/guards-patrol.controller.js` - Check if has similar issues

---

## NEXT STEPS

1. ✅ Create investigation branch
2. ⏳ Write diagnostic test script
3. ⏳ Fix BUG 2 (scan authorization)
4. ⏳ Test BUG 1 with real API calls
5. ⏳ Create comprehensive tests
6. ⏳ Document changes
7. ⏳ Wait for user approval before merging
