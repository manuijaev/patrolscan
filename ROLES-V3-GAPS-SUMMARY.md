# Roles & Permissions v3 - Executive Summary

**Date:** 2026-12-26  
**Status:** Code analyzed, waiting for user approval before implementation

---

## What Changed in v3

The v3 specification fundamentally changes PatrolScan from a **single-organization** system to a **multi-branch** system:

### Current Architecture:
```
Super Admin / Admins (all share one patrol mode)
  └── Supervisors (share the same settings)
      └── Guards (follow organization-wide settings)
```

### v3 Architecture:
```
Super Admin (firm owner, sees all branches)
  └── Branch Admin (owns patrol settings)
      └── Supervisors (belong to one branch)
          └── Guards (follow their branch's settings)
```

**Key difference:** Each admin becomes a "branch" with independent settings. Supervisors belong to a specific admin's branch.

---

## Critical Bugs Found

### 1. **Supervisor Assignments Use Wrong Mode** ⚠️
**Location:** `assignments.controller.js` line 183-184

**Bug:**
```javascript
const adminId = req.user.id  // ← Wrong for supervisors!
const admin = await getAdminById(adminId)
const patrolMode = admin?.patrolMode || 'FREE'
```

**Impact:** 
- When a supervisor creates an assignment, `adminId` = supervisor's ID
- Supervisor rows don't have patrol mode set correctly
- Assignment might use wrong mode or fail

**Fix Required:** Use `getBranchAdminId()` helper (doesn't exist yet)

---

### 2. **Checkpoints Created by Supervisors Missing from Open Rounds** ⚠️
**Location:** `rounds.js` line 143

**Bug:**
```javascript
const adminCheckpoints = allCheckpoints.filter(cp => 
  cp.created_by === adminId || cp.created_by === null
)
```

**Impact:**
- Filters by `created_by` (who made it)
- Should filter by `admin_id` (which branch owns it)
- Supervisor-created checkpoints excluded from open rounds generation

**Fix Required:** Add `admin_id` column to checkpoints, change filter logic

---

### 3. **Supervisors Can Access Settings** ⚠️
**Locations:** 
- `Sidebar.jsx` - Shows Settings link to supervisors
- `App.jsx` - Route allows supervisors through

**Impact:** V3 spec requires blocking supervisors entirely from Settings

**Fix Required:** 
- Hide Settings in sidebar for supervisors
- Add route guard to block supervisor access
- Already blocked on backend ✅

---

## Database Changes Required

### New Columns Needed:

| Table | Column | Purpose |
|-------|--------|---------|
| `admins` | `manager_id` | Links supervisor to their branch admin |
| `checkpoints` | `admin_id` | Identifies which branch owns checkpoint |
| `incidents` | `admin_id` | Traces incident to branch |
| `scans` | `admin_id` | Traces scan to branch |
| `assignments` | `created_by` | Who created the assignment |
| `assignments` | `supervisor_id` | Guard's supervisor at that time |
| `assignments` | `cancelled_by` | Who cancelled it |

### New Table:

**`activity_log`** - Audit trail for oversight
```sql
CREATE TABLE activity_log (
  id SERIAL PRIMARY KEY,
  admin_id INTEGER NOT NULL,
  actor_id INTEGER NOT NULL,
  actor_role VARCHAR(50) NOT NULL,
  action VARCHAR(100) NOT NULL,
  target_type VARCHAR(50),
  target_id INTEGER,
  details JSONB,
  reason TEXT,
  created_at TIMESTAMP DEFAULT NOW()
);
```

---

## New Core Helper Function

**Must be implemented and used throughout codebase:**

```javascript
async function getBranchAdminId(user) {
  if (user.role === 'super-admin' || user.role === 'admin') {
    return user.id
  }
  
  if (user.role === 'supervisor') {
    return user.managerId  // From new column
  }
  
  if (user.role === 'guard') {
    const supervisor = await getAdminById(user.supervisorId)
    return supervisor.managerId
  }
  
  throw new Error('Unknown role')
}
```

**Used everywhere you currently use `req.user.id` as adminId**

---

## Permission Changes

### Two NEW Restrictions for Supervisors:

| Action | Was | Now |
|--------|-----|-----|
| Delete checkpoints | ✅ Allowed | ❌ Blocked |
| Archive incidents | ✅ Allowed | ❌ Blocked |

### Implementation:
Add role checks to:
- `checkpoints.controller.js:remove()` 
- `incidents.controller.js:remove()`

```javascript
if (req.user.role === 'supervisor') {
  return res.status(403).json({ error: 'Supervisors cannot delete checkpoints' })
}
```

---

## Missing Features (UI)

### Management Screens (all missing):

1. **Assignments Management Table** (Admin/Super Admin)
   - View all assignments with filters
   - Expandable rows showing progress, scans, incidents
   - Cancel/reassign with reason

2. **Team Overview** (Admin/Super Admin)
   - One row per supervisor
   - Metrics: guards count, assignments, completion rate

3. **Activity Log Viewer**
   - Filter by person, action, date
   - Branch-scoped

4. **Branches Dashboard** (Super Admin only)
   - Cards showing each branch
   - Branch selector to filter other screens

5. **Staff Profiles**
   - Supervisor: guards, assignments created, activity
   - Guard: shift history, completion rate, incidents

---

## Implementation Phases

### Phase 1: Foundation (Blocking)
**Cannot proceed with current work until this is done:**

1. Database migration (add columns)
2. Create `getBranchAdminId()` helper
3. Fix assignments controller to use branch admin ID
4. Fix open rounds generation (checkpoint filtering)
5. Activity log table creation

**Estimated:** 3-4 days

---

### Phase 2: Quick Wins (Can do now)
**No database changes needed:**

1. ✅ Hide Settings from supervisors (Sidebar)
2. ✅ Block Settings route for supervisors (App.jsx)
3. ✅ Block checkpoint delete for supervisors
4. ✅ Block incident delete for supervisors
5. ✅ Write tests for supervisor restrictions

**Estimated:** 1 day

---

### Phase 3: Activity Logging
**Must do early - can't recover history later:**

1. Implement activity log writes
2. Add to all create/update/delete operations
3. Record reasons for cancellations/overrides
4. Add notifications for supervisor overrides

**Estimated:** 2-3 days

---

### Phase 4: Management UI
**New screens:**

1. Assignments management table
2. Team overview
3. Activity log viewer
4. Staff profiles

**Estimated:** 5-7 days

---

### Phase 5: Super Admin Branch View
**Super Admin features:**

1. Branches dashboard
2. Branch selector component
3. Cross-branch views and comparisons

**Estimated:** 3-4 days

---

## Total Effort Estimate

**Full v3 implementation:** 2-3 weeks

**Broken down:**
- Phase 1 (blocking): 3-4 days
- Phase 2 (quick wins): 1 day  
- Phase 3 (activity log): 2-3 days
- Phase 4 (management UI): 5-7 days
- Phase 5 (super admin): 3-4 days
- Testing & refinement: 2-3 days

---

## Immediate Blockers

**Current assignment work is affected by these bugs:**

❌ Supervisor-created assignments might use wrong mode  
❌ Supervisor-created checkpoints missing from open rounds  
❌ No audit trail for who creates/cancels assignments  
❌ Settings changes affect all "branches" (no isolation yet)

**Recommendation:** 
1. Finish and commit current assignments work AS-IS
2. Document known limitations
3. Get user approval for v3 scope and timeline
4. Start with Phase 1 (foundation)

---

## Questions for User

1. **Scope approval:** Proceed with full multi-branch refactor?
2. **Data migration:** How to assign existing supervisors to admins?
3. **Timeline:** Accept 2-3 week timeline, or prioritize differently?
4. **Security fixes:** Implement PIN security now or separately? (Section 9 of spec)
5. **Breaking changes:** Existing assignments/checkpoints - which branch do they belong to?

---

## What Works Today vs. v3

| Feature | Current | v3 Spec | Status |
|---------|---------|---------|--------|
| Single patrol mode for all | ✅ Works | ❌ Each branch needs own mode | Breaking change |
| Supervisor creates checkpoints | ✅ Works | ❌ Missing from open rounds | Bug |
| Supervisor creates assignments | ⚠️ Might use wrong mode | ❌ Uses wrong adminId | Bug |
| Supervisors access Settings | ⚠️ Can access | ❌ Should be blocked | Bug |
| Supervisors delete checkpoints | ✅ Can delete | ❌ Should be blocked | New restriction |
| Supervisors delete incidents | ✅ Can delete | ❌ Should be blocked | New restriction |
| Activity audit log | ❌ Doesn't exist | ✅ Required | Missing feature |
| Branch management UI | ❌ Doesn't exist | ✅ Required for Super Admin | Missing feature |

---

## Recommended Next Steps

**Option A: Full v3 Implementation (Recommended)**
1. Get user approval on scope, timeline, and breaking changes
2. Back up database
3. Implement Phase 1 (foundation) - blocks current bugs
4. Implement Phase 2 (quick wins) - immediate improvements
5. Continue through Phase 3-5 with user review after each

**Option B: Quick Fixes Only**
1. Implement Phase 2 (quick wins) - no DB changes
2. Add warnings to supervisor features about known bugs
3. Plan full v3 for later milestone

**Option C: Defer v3**
1. Document current limitations
2. Continue with current assignments work
3. Accept single-organization model for now
4. Plan multi-branch as separate major version

---

## Risk Assessment

**If we DON'T implement v3:**
- ❌ Supervisor assignments may use wrong patrol mode
- ❌ Checkpoints created by supervisors might be excluded from rounds
- ❌ No audit trail for oversight (required for compliance)
- ❌ Cannot support multiple organizations/branches
- ❌ Settings changes affect everyone (no isolation)

**If we DO implement v3:**
- ✅ Fixes critical bugs in assignment workflow
- ✅ Enables multi-branch support (scales to multiple locations)
- ✅ Provides audit trail for compliance
- ✅ Cleaner separation of branch vs. acting user
- ⚠️ Requires database migration (some downtime)
- ⚠️ 2-3 week development effort

---

## Conclusion

The v3 specification fixes real bugs in the current system and enables future scalability. The changes are significant but necessary for correctness.

**Recommended action:** Proceed with full v3 implementation, starting with Phase 1 to fix blocking bugs, then continue through remaining phases with user review checkpoints.

**Files ready for review:**
- `ROLES-V3-IMPLEMENTATION-GAPS.md` - Detailed technical analysis
- `ROLES-V3-GAPS-SUMMARY.md` - This executive summary

