# Issues Summary & Findings

**Date**: December 27, 2026  
**Documents Created**:
- `INVESTIGATION-REPORT.md` - Detailed root cause analysis
- `FIX-PLAN-CHECKPOINT-MODE-ISSUES.md` - Complete implementation plan
- `ISSUES-SUMMARY.md` - This document (executive summary)

---

## Executive Summary

Analyzed 4 critical issues with PatrolScan checkpoint scanning and assignment modes. All root causes identified. Ready for implementation with your approval.

---

## Issue 1: "UNKNOWN CHECKPOINT" on Guard Scan

### Status: ✅ ROOT CAUSE FOUND

### The Problem
Guards see "Unknown Checkpoint" message even though checkpoint exists and QR code is valid.

### Root Cause
1. **QR codes only contain checkpoint ID** - no name
   ```json
   {"type": "patrol-checkpoint", "id": "123"}
   ```

2. **Backend doesn't validate branch ownership** when scanning
   - Guard from Branch A can scan checkpoint from Branch B
   - Backend accepts scan (passes GPS validation)
   - But frontend doesn't have checkpoint in its list → shows "Unknown"

3. **Missing checkpoint name in API response**
   - Backend should return actual checkpoint name from database
   - Currently app relies on QR code (which doesn't have name)

### Impact
- Confusing for guards
- Security issue: cross-branch scanning allowed
- Poor user experience

### Fix Complexity: ⭐⭐ (Easy - 2-3 hours)
- Add branch validation to scan controller
- Return checkpoint name in scan response
- Update frontend to use API response instead of QR data

---

## Issue 2: FREE Mode Problems

### Status: ✅ ROOT CAUSE FOUND - MAJOR REDESIGN NEEDED

### The Problem
FREE mode shows progress bars, percentages, "Late" labels, and behaves like SCHEDULED mode.

### Root Cause
**FREE mode currently uses the rounds system** - which is wrong!

From `patrol-backend/src/utils/rounds.js:15-37`:
```javascript
export async function generateFreeRounds(assignment, checkpointIds, transaction) {
  // FREE mode: one round covering the whole shift, grace = 0
  const round = await PatrolRound.create({
    adminId: assignment.adminId,
    assignmentId: assignment.id,
    startsAt: assignment.startsAt,
    endsAt: assignment.endsAt,
    graceMinutes: 0,  // ❌ This causes "Late" labels
    status: 'pending'
  }, { transaction })
  
  // ❌ Creates checkpoints that need to be "completed"
  const roundCheckpoints = checkpointIds.map(cpId => ({
    roundId: round.id,
    checkpointId: String(cpId),
    scanId: null,  // ❌ Tracks completion like SCHEDULED
    onTime: null,
    scannedAt: null
  }))
```

**What's Wrong:**
1. FREE mode creates rounds (should be roundless)
2. Tracks checkpoint completion (should allow unlimited scans)
3. Has grace period = 0 (causes immediate "Late" labels)
4. Calculates percentages (should only count scans)
5. Doesn't allow duplicate scans (should allow with cooldown)

### What FREE Mode Should Be

**SCHEDULED** = Accountability & Compliance
- Specific times
- Tracks late/missed
- Progress = completion %

**FREE** = Activity Logging  
- Anytime scanning
- No late/missed
- Progress = scan count

### Records Affected

Query to find FREE assignments with wrong labels:
```sql
SELECT 
  COUNT(*) as affected_scans,
  COUNT(DISTINCT a.id) as affected_assignments
FROM assignments a
JOIN patrol_rounds pr ON pr.assignment_id = a.id
JOIN round_checkpoints rc ON rc.round_id = pr.id
WHERE a.mode = 'FREE'
  AND (rc.on_time = false OR pr.status IN ('partial', 'missed', 'completed_late'));
```

**Needs to be run to get exact count** - then corrected with approval.

### Fix Complexity: ⭐⭐⭐⭐ (Complex - 2-3 days)
- Database migration (add fields to scans table)
- Rewrite FREE mode logic (don't use rounds)
- Update scan matching (handle FREE differently)
- Update all frontend displays (remove progress bars)
- Create data correction script
- Extensive testing

---

## Issue 3: SCHEDULED Mode - Next Checkpoint Highlighting

### Status: ✅ ROOT CAUSE FOUND

### The Problem
"Next" checkpoint highlight is based on checkpoint index in array, not actual assignment order.

### Root Cause
From `src/pages/GuardDashboard.jsx:139`:
```javascript
const isNext = !isCompleted && 
  currentRound.checkpoints.filter(c => c.completed).length === 
  currentRound.checkpoints.indexOf(checkpoint)
```

**Assumes checkpoints are in scan order!**

But:
- Assignment doesn't have an `order` field
- Checkpoints might be in random order
- "Next" is misleading

### Fix Options

**Option A**: Add proper ordering
- Add `display_order` to `assignment_checkpoints` table
- Let supervisors arrange checkpoint order when creating assignment
- Complexity: ⭐⭐⭐ (Medium - 4-5 hours)

**Option B**: Remove "Next" label
- Just show "Pending" for all uncompleted
- Guards can scan in any order anyway
- Complexity: ⭐ (Easy - 15 minutes)

**Recommended**: Option B for now, Option A as future enhancement

---

## Issue 4: One Source of Truth

### Status: ✅ ROOT CAUSE FOUND

### The Problem
Assignment status/progress calculated in multiple places:
1. Frontend (`src/pages/ScanQR.jsx`)
2. Backend utils (`patrol-backend/src/utils/rounds.js`)
3. Mobile API (`patrol-backend/src/controllers/guards-patrol.controller.js`)
4. Reports (various places)

**Result**: Inconsistent numbers, duplicate code, hard to maintain

### Solution
Create ONE function: `getAssignmentStatus(assignmentId)`
- Returns mode-specific metrics
- Used by: Dashboard, Mobile, Reports, PDF
- Cached for performance

### Fix Complexity: ⭐⭐⭐ (Medium - 1 day)
- Create unified status calculator
- Update all API endpoints
- Update all frontend components
- Test thoroughly

---

## Proposed Implementation Plan

### Phase 1: Quick Wins (Day 1) - 4-6 hours
1. ✅ Fix "Unknown Checkpoint" branch validation
2. ✅ Return checkpoint name in scan response  
3. ✅ Remove/fix "Next" highlighting

**Impact**: Immediate user experience improvements

### Phase 2: FREE Mode Backend (Day 2) - 6-8 hours
1. Database migration
2. Rewrite scan matching for FREE mode
3. Update scan validation
4. Update mobile API

**Impact**: FREE mode works correctly (backend)

### Phase 3: FREE Mode Frontend (Day 3) - 4-6 hours
1. Update guard mobile screens
2. Hide progress bars in FREE
3. Show scan counts
4. Test mobile UI

**Impact**: FREE mode works correctly (complete)

### Phase 4: Data Correction (Day 3) - 2-3 hours
1. Analyze affected records
2. Get approval for correction
3. Run correction script
4. Verify results

**Impact**: Historical data is accurate

### Phase 5: Unified Status (Day 4) - 6-8 hours
1. Create status calculator
2. Update all endpoints
3. Update all screens
4. Update reports

**Impact**: Consistent data everywhere

### Phase 6: Testing (Day 5) - Full day
1. Test all scenarios
2. Manual checklist
3. Performance testing
4. Bug fixes

**Impact**: Production-ready

---

## Test Cases Ready

### Test 1: Checkpoint Recognition
- ✓ Same branch scan → Success with name
- ✓ Cross-branch scan → Error message
- ✓ Deleted checkpoint → Error message

### Test 2: FREE Mode - Multiple Scans
- ✓ Scan 3 times → Count = 3
- ✓ No "Late" labels
- ✓ No progress bars
- ✓ 30-second cooldown works

### Test 3: SCHEDULED Mode
- ✓ Progress bar shows "2/3"
- ✓ Next checkpoint highlighted correctly
- ✓ Late scans labeled as late
- ✓ Compliance calculated correctly

### Test 4: Mode Persistence
- ✓ OLD assignments keep their mode
- ✓ NEW assignments use current setting
- ✓ Reports show mode-specific data

---

## Questions for You

Before starting implementation:

1. **FREE Mode Cooldown**: 30 seconds okay? Or different time?

2. **Checkpoint Ordering**: Skip "Next" label for now? Or add ordering?

3. **Data Correction**: Can we run SQL script to fix existing FREE mode history?

4. **Priority**: Which issue to fix first?
   - Option A: Issue 1 (quick win, immediate improvement)
   - Option B: Issue 2 (biggest problem, takes longest)
   - Option C: All in sequence (safest)

5. **Testing**: Can you create test accounts/data? Or use production copy?

---

## Database Queries to Run Now

Before fixing, let's see the actual impact:

### Query 1: Find cross-branch scans
```sql
SELECT 
  COUNT(*) as cross_branch_scans,
  COUNT(DISTINCT g.id) as affected_guards
FROM scans s
JOIN guards g ON g.id = s.guard_id
JOIN checkpoints c ON c.id = s.checkpoint_id
WHERE g.admin_id != c.admin_id;
```

### Query 2: Find FREE assignments with "Late" labels
```sql
SELECT 
  COUNT(*) as affected_scans,
  COUNT(DISTINCT a.id) as affected_assignments,
  COUNT(DISTINCT a.guard_id) as affected_guards
FROM assignments a
JOIN patrol_rounds pr ON pr.assignment_id = a.id
JOIN round_checkpoints rc ON rc.round_id = pr.id
WHERE a.mode = 'FREE'
  AND (rc.on_time = false OR pr.status IN ('partial', 'missed', 'completed_late'));
```

### Query 3: Check if QR codes have names
```sql
SELECT 
  id,
  name,
  qr_code,
  admin_id,
  created_at
FROM checkpoints
WHERE qr_code IS NOT NULL
LIMIT 5;
```

---

## Documents Created

1. **INVESTIGATION-REPORT.md** (10 pages)
   - Detailed technical analysis
   - Code snippets showing exact problems
   - Database schema analysis

2. **FIX-PLAN-CHECKPOINT-MODE-ISSUES.md** (25 pages)
   - Complete implementation plan
   - Exact code changes needed
   - SQL migration scripts
   - Test cases with expected results
   - Manual checklist for verification

3. **ISSUES-SUMMARY.md** (this document)
   - Executive overview
   - Quick reference
   - Decision points

---

## Next Steps

1. **Review Documents**: Read investigation report and fix plan
2. **Run Queries**: See actual data impact
3. **Make Decisions**: Answer the 5 questions above
4. **Approve Plan**: Green light to start implementation
5. **Choose Phase**: Which to implement first?

---

## Estimated Timeline

**If approved today:**
- Phase 1 (Quick Wins): Tomorrow (4-6 hours)
- Phase 2-3 (FREE Mode): Days 2-3 (10-14 hours)
- Phase 4 (Data Correction): Day 3 (2-3 hours)
- Phase 5 (Unified Status): Day 4 (6-8 hours)
- Phase 6 (Testing): Day 5 (8 hours)

**Total**: 4-5 working days for complete fix

**Production deployment**: End of Day 5 or Day 6

---

## Ready to Proceed?

All analysis complete. All fixes documented. Just need your approval to start.

**What would you like to do first?**
