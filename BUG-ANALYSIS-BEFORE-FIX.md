# Bug Analysis - Before Fix

**Branch**: `fix/assignment-edit-and-scan-auth`  
**Investigation Date**: 2026-12-28

---

## BUG 1: EDIT ASSIGNMENT - CHANGES NOT SAVED

### Status: ✅ BACKEND CODE APPEARS CORRECT

The backend `updateAssignment()` function exists and looks properly implemented:

**Location**: `patrol-backend/src/controllers/assignments.controller.js` (lines 1136-1406)

**What it does**:
1. ✅ Gets the assignment from database
2. ✅ Validates permissions (supervisor can only edit their own guards)
3. ✅ Validates what fields can be edited based on status:
   - **Upcoming**: Can edit guard, start time, end time, checkpoints, notes
   - **In Progress**: Can edit end time, checkpoints, notes
   - **Ended/Cancelled**: Can edit notes only
4. ✅ Saves changes with `await assignment.save({ transaction })`
5. ✅ Updates `assignment_checkpoints` table if checkpoints changed
6. ✅ Rebuilds rounds if needed (deletes unstarted rounds, keeps started ones)
7. ✅ Commits transaction with `await transaction.commit()`
8. ✅ Returns updated assignment with progress

**Potential Issues**:
- May be a **frontend issue** - request not sent or response not handled
- May be **validation failing** silently
- May be **transaction rollback** due to some edge case

**Testing Needed**:
1. Add logging to track: request received → validation → save → commit → response
2. Test with curl/Postman to bypass frontend
3. Check database before/after
4. Verify frontend sends correct request and handles response

---

## BUG 2: SCAN AUTHORIZATION - ASSIGNED GUARD REFUSED

### Status: 🔴 ROOT CAUSE IDENTIFIED - USING OLD PHASE 1 DATA

### The Flow

```
Guard attempts scan
   ↓
recordScan() - checks active assignment ✅ CORRECT (Phase 2)
   ↓
validateAndPersistScan() - checks checkpoint assignment ❌ WRONG (Phase 1)
   ↓
REJECTS: "not assigned to this checkpoint"
```

### Root Cause Analysis

**File**: `patrol-backend/src/controllers/scans.controller.js`  
**Function**: `validateAndPersistScan()` (lines 139-166)

**Current Code** (WRONG):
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

**Problem**:
- Checks `guard.assignedCheckpoints` - a JSONB field on the `guards` table
- This field is from **Phase 1** (old system before Assignments were implemented)
- When supervisors create assignments through the new system:
  - Checkpoints go to `assignment_checkpoints` table ✅
  - `guard.assignedCheckpoints` JSONB field is NOT updated ❌
- Result: Guard has an active assignment but authorization check fails

**What it SHOULD do**:
```javascript
// 1. Find the active assignment (already done in recordScan)
// 2. Check if checkpoint is in this assignment
const isAssigned = await AssignmentCheckpoint.findOne({
  where: {
    assignmentId: activeAssignment.id,
    checkpointId: String(checkpointId)
  }
})

// 3. For SCHEDULED mode, verify there's an active round for this checkpoint
if (activeAssignment.mode === 'SCHEDULED') {
  const now = new Date()
  const activeRound = await PatrolRound.findOne({
    where: {
      assignmentId: activeAssignment.id,
      status: 'pending'
    }
  })
  
  // Check if checkpoint is in this round
  const roundCheckpoint = await RoundCheckpoint.findOne({
    where: {
      roundId: activeRound.id,
      checkpointId: String(checkpointId)
    }
  })
}
```

### Why This Breaks After Reassignment

**Scenario**: Assignment created for Guard A, then reassigned to Guard B

1. Original assignment created for Guard A
   - `assignments` table: `guardId = A`
   - `assignment_checkpoints`: Links to checkpoints
   - `patrol_rounds`: Created for Guard A
   - `guard.assignedCheckpoints` (Phase 1 field): NOT UPDATED

2. Reassigned to Guard B
   - `assignments` table: `guardId = B` ✅ UPDATED
   - `assignment_checkpoints`: Still links same checkpoints ✅ CORRECT
   - `patrol_rounds`: Updated with new guardId ✅ CORRECT
   - `guard.assignedCheckpoints`: STILL NOT UPDATED ❌

3. Guard B tries to scan
   - `recordScan()`: Finds active assignment for Guard B ✅
   - `validateAndPersistScan()`: Checks `guard.assignedCheckpoints` ❌
   - Guard B's JSONB field empty → REJECTED ❌

### Additional Issues to Check

1. **guards-patrol.controller.js**:
   - May have similar Phase 1 authorization checks
   - Need to audit all guard-related endpoints

2. **ID Type Mismatches**:
   - Checkpoint IDs: Strings (e.g., "cp-123")
   - Guard IDs: Numbers (e.g., 5)
   - Need careful type conversion: `String(cpId) === String(checkpointId)`

3. **Time Zone Issues**:
   - Assignment times stored in UTC
   - Display times in Africa/Nairobi (EAT = UTC+3)
   - Comparison logic must handle this correctly

4. **Status vs Time Checks**:
   - Assignment `status` field may be stale
   - Should compute live status from `startsAt`, `endsAt`, and current time
   - Already done correctly in `recordScan()` ✅

---

## SOLUTION PLAN

### For BUG 2 (High Priority - Blocking Guards)

#### Phase 1: Immediate Fix
1. **Fix `validateAndPersistScan()`**:
   - Remove `guard.assignedCheckpoints` check
   - Accept `activeAssignment` as parameter from `recordScan()`
   - Query `assignment_checkpoints` table
   - Add detailed rejection reasons

2. **Update `recordScan()`**:
   - Pass `activeAssignment` to `validateAndPersistScan()`
   - Remove redundant checks

#### Phase 2: Unified Authorization
3. **Create `src/utils/scan-authorization.js`**:
   - Single function: `canGuardScanCheckpoint(guardId, checkpointId, scanTime)`
   - Checks Phase 2 tables only
   - Handles FREE and SCHEDULED modes
   - Returns detailed reason for rejection
   - Replace all authorization checks with this

4. **Detailed Error Messages**:
   ```
   - "No active assignment. Contact your supervisor."
   - "Your shift starts at [TIME]. Please wait."
   - "Your shift ended at [TIME]. Contact your supervisor."
   - "You are not assigned to checkpoint [NAME]."
   - "This round has already been completed."
   - "Round window: [START] - [END]. Try again during this time."
   ```

#### Phase 3: Audit & Test
5. **Audit all authorization checks**:
   - `scans.controller.js` ✅ FOUND
   - `guards-patrol.controller.js` - CHECK
   - `patrols.controller.js` - CHECK
   - Any middleware - CHECK

6. **Test Cases**:
   - Guard with active FREE assignment can scan
   - Guard with active SCHEDULED assignment can scan in time window
   - Reassigned guard can scan immediately
   - Unassigned guard is rejected with clear reason
   - Guard before shift start is rejected with start time
   - Guard after shift end is rejected with appropriate message

### For BUG 1 (Medium Priority)

1. **Add Comprehensive Logging**:
   ```javascript
   console.log('[updateAssignment] Request:', { id, updates, user })
   console.log('[updateAssignment] Found assignment:', assignment.toJSON())
   console.log('[updateAssignment] Changes:', changes)
   console.log('[updateAssignment] Rebuilding rounds:', rebuiltRounds)
   console.log('[updateAssignment] Saved successfully')
   ```

2. **Create Test Script**:
   - Direct API test with curl/Postman
   - Check database before/after
   - Verify transaction commits
   - Verify frontend receives response

3. **Check Frontend**:
   - `EditAssignmentPanel.jsx` - Verify request sent correctly
   - Verify response handler updates local state
   - Verify error handling doesn't silently fail
   - Check if `onSave()` callback is called

---

## TESTING PLAN

### Test Environment
- Use test database (not production)
- Real backend API
- Document all requests/responses

### Test Cases

#### BUG 1: Edit Assignment
```bash
# 1. Create assignment
POST /assignments
{
  "guardId": 1,
  "checkpointIds": ["cp-1", "cp-2"],
  "startsAt": "2026-12-29T06:00",
  "endsAt": "2026-12-29T18:00"
}

# 2. Edit assignment
PATCH /assignments/{id}
{
  "endsAt": "2026-12-29T20:00",
  "notes": "Extended shift"
}

# 3. Verify in database
SELECT * FROM assignments WHERE id = {id};
SELECT * FROM patrol_rounds WHERE assignment_id = {id};

# 4. Refresh page and verify changes persist
```

#### BUG 2: Scan Authorization
```bash
# 1. Create assignment for Guard 1
POST /assignments
{
  "guardId": 1,
  "checkpointIds": ["cp-1", "cp-2"],
  "startsAt": "2026-12-29T06:00",
  "endsAt": "2026-12-29T18:00"
}

# 2. Guard 1 scans checkpoint (should SUCCEED)
POST /scans
Headers: Authorization: Bearer {guard1_token}
{
  "checkpointId": "cp-1",
  "latitude": -1.286389,
  "longitude": 36.817223,
  "accuracy": 10
}

# 3. Reassign to Guard 2
POST /assignments/{id}/reassign
{
  "newGuardId": 2
}

# 4. Guard 2 scans checkpoint (should SUCCEED)
POST /scans
Headers: Authorization: Bearer {guard2_token}
{
  "checkpointId": "cp-1",
  "latitude": -1.286389,
  "longitude": 36.817223,
  "accuracy": 10
}

# 5. Unassigned Guard 3 scans (should FAIL with clear message)
POST /scans
Headers: Authorization: Bearer {guard3_token}
{
  "checkpointId": "cp-1",
  "latitude": -1.286389,
  "longitude": 36.817223,
  "accuracy": 10
}

# Expected: 403 "No active assignment. Contact your supervisor."
```

---

## FILES TO CREATE/MODIFY

### New Files
- `patrol-backend/src/utils/scan-authorization.js` - Unified authorization logic

### Modified Files
- `patrol-backend/src/controllers/scans.controller.js` - Fix validateAndPersistScan()
- `patrol-backend/src/controllers/guards-patrol.controller.js` - Audit and fix if needed
- `BUG-FIXES-IMPLEMENTED.md` - Document all changes

### Test Files
- `test-assignment-edit.sh` - API test script for BUG 1
- `test-scan-authorization.sh` - API test script for BUG 2

---

## NEXT ACTIONS

1. ✅ Investigation complete
2. ⏳ Show this analysis to user
3. ⏳ Get approval to proceed with fixes
4. ⏳ Implement BUG 2 fix (blocking issue)
5. ⏳ Test BUG 2 with real API calls
6. ⏳ Investigate BUG 1 with logging
7. ⏳ Test BUG 1 with real API calls
8. ⏳ Create comprehensive test suite
9. ⏳ Document all changes
10. ⏳ Wait for user approval to merge
