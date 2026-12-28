# Remaining Work - Bug Fixes

## Completed ✅

### BUG 2: Scan Authorization
- ✅ Created `scan-authorization.js` with unified `canGuardScan()` function
- ✅ Replaced Phase 1 authorization in `scans.controller.js`
- ✅ Uses Phase 2 tables (assignment_checkpoints, patrol_rounds)
- ✅ Finds rounds by scan time (offline support)
- ✅ Implements all 4 authorization rules
- ✅ Saves all scans with rejection reasons
- ✅ Clear error messages
- ✅ Test script created

### Logging & Testing Infrastructure
- ✅ Added comprehensive logging to `updateAssignment()`
- ✅ Created `test-assignment-edit.sh`
- ✅ Created `test-scan-authorization.sh`

---

## TODO ⏳

### 1. Audit & Fix Other Phase 1 Usage

Files still using `guard.assignedCheckpoints`:

**dashboard.controller.js**:
- Line 76: Loops through `guard.assignedCheckpoints`
- Line 258: Gets assigned checkpoint names
- Line 271: Returns `assignedCheckpoints`
- Line 297: Maps assigned checkpoints

**patrols.controller.js** (Legacy Phase 1 endpoints):
- Line 25: Maps `guard.assignedCheckpoints`
- Line 86: Gets current assignments
- Line 119: Filters assignments
- Line 150: Checks checkpoint assignment
- Line 159: Updates guard assignments

**checkpoints.controller.js**:
- Line 187: Checks if checkpoint assigned to guard
- Line 188: Filters assigned checkpoints

**db/models/index.js**:
- Lines 141-144: `assignCheckpointsToGuard()` function
- Lines 186-189: `unassignCheckpoint()` function

**Decision needed**: 
- Keep Phase 1 for backward compatibility (dashboard display, etc.)?
- Or migrate everything to Phase 2?
- User requirement: "Check every other use of the old field"

### 2. Run Tests

Need to actually run the test scripts to:
- Verify BUG 1 is real or if it's a frontend issue
- Verify BUG 2 fix works correctly
- Test all 4 authorization rules
- Test reassignment
- Test offline scans

### 3. Fix Frontend (if needed)

Check `EditAssignmentPanel.jsx`:
- Verify request is sent correctly
- Verify response is handled
- Verify error handling doesn't silently fail
- Ensure screen updates from server response

### 4. Run Existing Tests

User requirement: "Run the existing tests too. Fix failures and rerun until they pass."

Need to find and run:
- Unit tests
- Integration tests
- Any test suites

### 5. Create Final Report

Must include:
1. Root cause of each bug with evidence
2. Files changed
3. Full test output
4. Anything untested or unfinished
5. Live data needing correction (SELECT query)
6. Deploy/rollback steps for Railway and Vercel
7. Manual checklist for supervisor and guard

---

## Questions for Implementation

### Phase 1 Field Migration

**Option A: Keep Phase 1 for Display**
- Sync `guard.assignedCheckpoints` when assignment created/updated
- Dashboard/reports read from JSONB (fast)
- Authorization uses Phase 2 (accurate)

**Option B: Migrate Everything to Phase 2**
- Remove all `guard.assignedCheckpoints` usage
- Dashboard queries `assignment_checkpoints` table
- More DB queries but always accurate
- Cleaner codebase

**Recommendation**: Option B for consistency, but need to:
- Update dashboard queries
- Update guard profile display
- Ensure performance is acceptable

### Testing Strategy

Need to decide on test database:
- Use local postgres with test data?
- Create separate test DB?
- Use transactions and rollback?

---

## Implementation Plan

1. **Audit Dashboard & Reports** (30 min)
   - Check how they use `guard.assignedCheckpoints`
   - Decide: migrate or sync
   - Implement solution

2. **Run Test Scripts** (30 min)
   - Start backend server
   - Run assignment edit test
   - Run scan authorization test
   - Document results

3. **Fix Any Issues Found** (1-2 hours)
   - If BUG 1 reproduced: fix it
   - If BUG 2 test fails: debug and fix
   - Iterate until tests pass

4. **Run Existing Tests** (30 min)
   - Find test suite
   - Run all tests
   - Fix any failures
   - Rerun until all pass

5. **Create Final Report** (30 min)
   - Document root causes
   - List all changes
   - Include test output
   - Write deploy instructions
   - Create manual checklist

**Total Estimated Time**: 3-4 hours
