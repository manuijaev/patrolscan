# Roles & Permissions v3 - Visual Comparison

## Architecture Change

### CURRENT: Single Organization Model

```
┌─────────────────────────────────────────────────────┐
│          ORGANIZATION (Shared Settings)              │
│                                                      │
│  Patrol Mode: SCHEDULED                             │
│  Schedule: 06:00-18:00, hourly                      │
├─────────────────────────────────────────────────────┤
│                                                      │
│  Super Admin ──┐                                    │
│               │                                     │
│  Admin 1 ─────┼──► All share same patrol mode      │
│               │                                     │
│  Admin 2 ─────┘                                    │
│                                                      │
│  Supervisor A ──┐                                   │
│                │                                    │
│  Supervisor B ──┼──► All use same schedule         │
│                │                                    │
│  Supervisor C ──┘                                   │
│                                                      │
│  Guard 1, Guard 2, Guard 3...                       │
│  └─► All follow organization-wide settings          │
│                                                      │
└─────────────────────────────────────────────────────┘

PROBLEM: 
- One admin changes mode → affects everyone
- Supervisor creates assignment → might use wrong mode
- Cannot support multiple locations with different schedules
```

---

### V3: Multi-Branch Model

```
┌──────────────────────────────────────────────────────────────────┐
│                       SUPER ADMIN                                 │
│                   (Sees all branches)                             │
└───────────────┬──────────────────────┬──────────────────────────┘
                │                      │
    ┌───────────▼──────────┐  ┌───────▼──────────────┐
    │   BRANCH A           │  │   BRANCH B           │
    │   (Admin 1)          │  │   (Admin 2)          │
    │                      │  │                      │
    │  Mode: FREE          │  │  Mode: SCHEDULED     │
    │  No schedule         │  │  06:00-18:00, hourly │
    ├──────────────────────┤  ├──────────────────────┤
    │                      │  │                      │
    │  Supervisor A        │  │  Supervisor C        │
    │  └─► Guard 1         │  │  ├─► Guard 3         │
    │      Guard 2         │  │  └─► Guard 4         │
    │                      │  │                      │
    │  Supervisor B        │  │  Supervisor D        │
    │  └─► Guard 5         │  │  └─► Guard 6         │
    │                      │  │                      │
    │  Checkpoints: 10     │  │  Checkpoints: 15     │
    │  (Branch A only)     │  │  (Branch B only)     │
    │                      │  │                      │
    └──────────────────────┘  └──────────────────────┘

SOLUTION:
✅ Each branch has independent settings
✅ Supervisors automatically use their branch admin's mode
✅ Can support multiple locations/clients
✅ Audit trail shows which branch performed actions
```

---

## Data Flow Comparison

### CURRENT: Assignment Creation by Supervisor

```
1. Supervisor clicks "Create Assignment"
   
2. Backend: 
   const adminId = req.user.id  ← Supervisor's ID (123)
   
3. Database:
   assignments {
     adminId: 123,  ← WRONG! This is supervisor's ID
     guardId: 5,
     ...
   }
   
4. Get patrol mode:
   SELECT patrolMode FROM admins WHERE id = 123
   └─► Returns NULL or undefined (supervisors don't have patrolMode)
   
5. Result: 
   ❌ Assignment uses default mode or fails
   ❌ Open rounds don't include this assignment's checkpoints
```

---

### V3: Assignment Creation by Supervisor

```
1. Supervisor clicks "Create Assignment"
   
2. Backend: 
   const branchAdminId = await getBranchAdminId(req.user)
   └─► Looks up supervisor.managerId → 456 (Admin 2)
   
3. Database:
   assignments {
     adminId: 456,        ← Branch admin's ID
     guardId: 5,
     createdBy: 123,      ← Supervisor's ID (audit trail)
     supervisorId: 123,   ← Guard's supervisor at this time
     ...
   }
   
4. Get patrol mode:
   SELECT patrolMode FROM admins WHERE id = 456
   └─► Returns "SCHEDULED" (Branch B's mode)
   
5. Result: 
   ✅ Assignment uses correct branch mode
   ✅ Open rounds generation includes right checkpoints
   ✅ Audit trail shows who created it
```

---

## Checkpoint Filtering Comparison

### CURRENT: Open Rounds Generation

```sql
-- Get checkpoints for open rounds
SELECT * FROM checkpoints 
WHERE created_by = 456  -- Admin ID
   OR created_by IS NULL;

Result:
✅ CP1 (created by Admin 456)
✅ CP2 (created by Admin 456)
❌ CP3 (created by Supervisor 123) ← MISSING!
✅ CP4 (created_by = NULL)
```

**BUG:** Supervisor-created checkpoints excluded from open rounds

---

### V3: Open Rounds Generation

```sql
-- Get checkpoints for branch
SELECT * FROM checkpoints 
WHERE admin_id = 456;  -- Branch ID

Result:
✅ CP1 (admin_id: 456, created_by: 456)
✅ CP2 (admin_id: 456, created_by: 456)
✅ CP3 (admin_id: 456, created_by: 123) ← INCLUDED!
✅ CP4 (admin_id: 456, created_by: 999)
```

**FIXED:** All branch checkpoints included, regardless of who created them

---

## Permissions Matrix

### Current vs. v3

| Action | Super Admin | Admin | Supervisor |
|--------|-------------|-------|------------|
| **Access Settings Page** |
| Current | ✅ | ✅ | ⚠️ **Can access (bug)** |
| v3 | ✅ | ✅ | ❌ Blocked |
| **Change Patrol Mode** |
| Current | ✅ Affects all | ✅ Affects all | ❌ |
| v3 | ✅ Any branch | ✅ Own branch | ❌ |
| **Delete Checkpoint** |
| Current | ✅ | ✅ | ⚠️ **Can delete** |
| v3 | ✅ | ✅ Own branch | ❌ Blocked |
| **Delete Incident** |
| Current | ✅ | ✅ | ⚠️ **Can delete** |
| v3 | ✅ | ✅ Own branch | ❌ Blocked |
| **Create Assignment** |
| Current | ✅ | ✅ | ⚠️ **Uses wrong mode** |
| v3 | ✅ | ✅ | ✅ Uses branch mode |
| **View Activity Log** |
| Current | ❌ Doesn't exist | ❌ | ❌ |
| v3 | ✅ All branches | ✅ Own branch | ✅ Own guards |

---

## Real-World Scenario

### Scenario: Security Company with Multiple Client Sites

**Current System (broken):**
```
Company: SecureGuard Inc.

Client A (Shopping Mall):
- Needs hourly rounds, 24/7
- 20 checkpoints
- 5 guards

Client B (Office Building):  
- Needs 2 rounds per day (morning/evening)
- 10 checkpoints
- 2 guards

PROBLEM:
❌ One patrol mode for entire company
❌ If set to SCHEDULED (hourly), office guards do 24 rounds/day
❌ If set to FREE, mall loses compliance tracking
❌ Cannot customize per client
```

---

**V3 System (works):**
```
Company: SecureGuard Inc.
Super Admin: Company Owner

Branch A (Admin: John - Mall Manager):
✅ Mode: SCHEDULED
✅ Schedule: 00:00-24:00, every 60 minutes
✅ Supervisors: 2 shift leads
✅ Guards: 5
✅ Checkpoints: 20 (mall locations)

Branch B (Admin: Sarah - Office Manager):
✅ Mode: SCHEDULED  
✅ Schedule: 08:00-09:00, 17:00-18:00 (2 rounds/day)
✅ Supervisors: 1
✅ Guards: 2
✅ Checkpoints: 10 (office floors)

SOLUTION:
✅ Each client has independent settings
✅ Mall guards patrol hourly
✅ Office guards patrol twice daily
✅ Super Admin sees both branches
✅ Activity log tracks all actions
```

---

## Database Schema Changes

### New Columns (Color-Coded)

```
admins table:
  id
  email
  name
  role
  patrolMode
  + manager_id  🟢 NEW - Links supervisor to their branch admin
  
checkpoints table:
  id
  name
  created_by
  + admin_id  🟢 NEW - Branch ownership
  
assignments table:
  id
  adminId  🟡 CHANGED - Now always = branch admin ID
  guardId
  + created_by  🟢 NEW - Who created it (audit)
  + supervisor_id  🟢 NEW - Guard's supervisor at that time
  + cancelled_by  🟢 NEW - Who cancelled it
  
incidents table:
  id
  guardId
  checkpointId
  + admin_id  🟢 NEW - Branch traceability
  
scans table:
  id
  guardId
  checkpointId
  + admin_id  🟢 NEW - Branch traceability

activity_log table:  🟢 NEW - Audit trail
  id
  admin_id
  actor_id
  actor_role
  action
  target_type
  target_id
  details
  reason
  created_at
```

---

## Migration Path

### Step 1: Add Columns (Nullable)
```sql
ALTER TABLE admins ADD COLUMN manager_id INTEGER;
ALTER TABLE checkpoints ADD COLUMN admin_id INTEGER;
ALTER TABLE incidents ADD COLUMN admin_id INTEGER;
ALTER TABLE scans ADD COLUMN admin_id INTEGER;
ALTER TABLE assignments ADD COLUMN created_by INTEGER;
ALTER TABLE assignments ADD COLUMN supervisor_id INTEGER;
ALTER TABLE assignments ADD COLUMN cancelled_by INTEGER;
```

### Step 2: Populate Data
```sql
-- Link supervisors to admins (manual review needed)
-- Set checkpoint admin_id from creator's branch
-- Fix assignments where adminId = supervisor ID
-- Add admin_id to existing incidents/scans
```

### Step 3: Make Required
```sql
ALTER TABLE checkpoints ALTER COLUMN admin_id SET NOT NULL;
ALTER TABLE incidents ALTER COLUMN admin_id SET NOT NULL;
-- (manager_id only required for supervisors)
```

### Step 4: Add Activity Log
```sql
CREATE TABLE activity_log (...);
CREATE INDEX idx_activity_log_admin ON activity_log(admin_id);
CREATE INDEX idx_activity_log_created ON activity_log(created_at DESC);
```

---

## Code Changes Required

### Before (Current - Broken)
```javascript
// assignments.controller.js
export async function createAssignment(req, res) {
  const adminId = req.user.id  // ❌ Wrong for supervisors
  const admin = await getAdminById(adminId)
  const mode = admin?.patrolMode || 'FREE'
  // ...
}

// rounds.js  
export async function generateOpenRounds(adminId, ...) {
  const checkpoints = allCheckpoints.filter(cp => 
    cp.created_by === adminId  // ❌ Excludes supervisor-created
  )
  // ...
}
```

---

### After (v3 - Fixed)
```javascript
// utils/access.js (NEW)
export async function getBranchAdminId(user) {
  if (user.role === 'admin' || user.role === 'super-admin') {
    return user.id
  }
  if (user.role === 'supervisor') {
    return user.managerId  // NEW column
  }
  if (user.role === 'guard') {
    const supervisor = await getAdminById(user.supervisorId)
    return supervisor.managerId
  }
}

// assignments.controller.js
export async function createAssignment(req, res) {
  const branchAdminId = await getBranchAdminId(req.user)  // ✅ Correct
  const admin = await getAdminById(branchAdminId)
  const mode = admin.patrolMode
  
  const assignment = await Assignment.create({
    adminId: branchAdminId,  // ✅ Branch admin
    guardId: req.body.guardId,
    createdBy: req.user.id,  // ✅ Audit trail
    supervisorId: req.user.role === 'supervisor' ? req.user.id : null,
    // ...
  })
  
  // Log activity
  await ActivityLog.create({
    admin_id: branchAdminId,
    actor_id: req.user.id,
    actor_role: req.user.role,
    action: 'assignment.create',
    target_type: 'assignment',
    target_id: assignment.id,
    details: { guardId, checkpointIds, ... }
  })
}

// rounds.js
export async function generateOpenRounds(adminId, ...) {
  const checkpoints = allCheckpoints.filter(cp => 
    cp.admin_id === adminId  // ✅ Includes all branch checkpoints
  )
  // ...
}
```

---

## UI Changes Required

### Settings Page Access

**Before:**
```jsx
// Sidebar.jsx - Shows to everyone
const setup = [
  { name: 'Settings', path: '/settings', icon: IconSettings }
]

// App.jsx - Allows supervisors
<Route 
  element={<RequireAuth role={["admin", "supervisor"]}><Layout /></RequireAuth>}
>
  <Route path="settings" element={<Settings />} />
</Route>
```

**After:**
```jsx
// Sidebar.jsx - Conditional rendering
const setup = [
  ...(user.role !== 'supervisor' && [
    { name: 'Settings', path: '/settings', icon: IconSettings }
  ])
]

// App.jsx - Block supervisors
<Route 
  element={<RequireAuth role={["admin", "super-admin"]}><Layout /></RequireAuth>}
>
  <Route path="settings" element={<Settings />} />
</Route>
```

---

### New Screens Required

**1. Assignments Management (Admin/Super Admin)**
```
┌──────────────────────────────────────────────────┐
│ Assignments                           [Filters ▼]│
├──────────────────────────────────────────────────┤
│ Guard      │ Supervisor │ Assigned by│ Status    │
├──────────────────────────────────────────────────┤
│ John Doe   │ Mary W.    │ Mary W.    │ ● In prog│
│ ├─ 26 Dec, 06:00-14:00  12/24 checkpoints       │
│ └─ [View Details] [Cancel] [Reassign]            │
├──────────────────────────────────────────────────┤
│ Jane Smith │ Paul K.    │ Admin 1    │ ⌛ Upcoming│
│ ├─ 27 Dec, 06:00-18:00  24/24 checkpoints       │
│ └─ [View Details] [Cancel] [Reassign]            │
└──────────────────────────────────────────────────┘
```

**2. Activity Log (Admin/Super Admin)**
```
┌──────────────────────────────────────────────────┐
│ Activity Log                          [Filters ▼]│
├──────────────────────────────────────────────────┤
│ 26 Dec, 10:30 │ Admin 1 cancelled assignment #45│
│               │ Reason: Guard called in sick    │
├──────────────────────────────────────────────────┤
│ 26 Dec, 09:15 │ Supervisor B created checkpoint │
│               │ CP-123 "Main Entrance"          │
├──────────────────────────────────────────────────┤
│ 26 Dec, 08:00 │ Admin 2 changed patrol mode     │
│               │ FREE → SCHEDULED                │
└──────────────────────────────────────────────────┘
```

**3. Branches Dashboard (Super Admin Only)**
```
┌─────────────────────────────────────────────────┐
│ Branches                                         │
├─────────────────────────────────────────────────┤
│  BRANCH A - Admin: John                         │
│  Mode: SCHEDULED │ 2 Supervisors │ 5 Guards     │
│  Completion: 95% │ 2 Open Incidents             │
├─────────────────────────────────────────────────┤
│  BRANCH B - Admin: Sarah                        │
│  Mode: FREE │ 1 Supervisor │ 2 Guards           │
│  Completion: 100% │ 0 Open Incidents            │
└─────────────────────────────────────────────────┘
```

---

## Summary

### Why v3 is Necessary

| Issue | Impact | Fixed by v3 |
|-------|--------|-------------|
| Supervisor assignments use wrong mode | ⚠️ Critical bug | ✅ Uses `getBranchAdminId()` |
| Supervisor checkpoints missing from rounds | ⚠️ Critical bug | ✅ Filters by `admin_id` |
| Cannot support multiple clients | ❌ Scalability block | ✅ Multi-branch architecture |
| No audit trail | ❌ Compliance risk | ✅ Activity log |
| Settings affect everyone | ⚠️ Operational risk | ✅ Branch-scoped settings |
| Supervisors can access Settings | ⚠️ Security issue | ✅ Access blocked |

### Implementation Effort

| Phase | Days | Blocking? |
|-------|------|-----------|
| Phase 1: Foundation | 3-4 | ✅ Yes - Fixes critical bugs |
| Phase 2: Quick Wins | 1 | ❌ No - Can do now |
| Phase 3: Activity Log | 2-3 | ⚠️ Yes - History can't be recovered |
| Phase 4: Management UI | 5-7 | ❌ No - Can defer |
| Phase 5: Super Admin UI | 3-4 | ❌ No - Can defer |
| **TOTAL** | **14-19 days** | **Phases 1 & 3 blocking** |

---

## Decision Required

**Proceed with v3?**

- [ ] Yes - Full implementation (Phases 1-5)
- [ ] Yes - Critical fixes only (Phases 1-3)
- [ ] No - Quick wins only (Phase 2)
- [ ] No - Defer entirely

