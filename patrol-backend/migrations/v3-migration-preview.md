# v3 Migration Preview

**Database:** patrol_dashboard  
**Backup:** `backups/backup-pre-v3-20261226-224151.sql`  
**Migration:** `v3-add-branch-columns-UP.sql`  
**Rollback:** `v3-add-branch-columns-DOWN.sql`

---

## Current Database State

### Admins (3 total)
```
ID | Email                           | Role        | Name
---+---------------------------------+-------------+------------------
 1 | kenyaniemmanuel44@gmail.com     | super-admin | Emmanuel Kenyani
 7 | hiltoppinyi@gmail.com           | admin       | (null)
 9 | joshuatsingavi@gmail.com        | supervisor  | Joshua Tsingavi
```

### Guards (2 active)
```
ID | Name         | Supervisor ID
---+--------------+--------------
 1 | gha          | (null)
 5 | john higgins | 9 (Joshua Tsingavi)
```

### Checkpoints (4 total)
```
ID                           | Name                | Created By
-----------------------------+---------------------+-----------
cp-1798073017954-qx31j1a24   | gate b              | 1 (super-admin)
test-or-cp1                  | Test OR Checkpoint 1| 1 (super-admin)
test-or-cp2                  | Test OR Checkpoint 2| 1 (super-admin)
test-phase2-cp               | Test Phase2 CP      | 7 (admin)
```

### Assignments (1 total)
```
ID | Admin ID | Guard ID | Mode | Status    | Date
---+----------+----------+------+-----------+------------
33 | 1        | 5        | FREE | cancelled | 2026-12-26
```

### Incidents (count)
```sql
SELECT COUNT(*) FROM incidents;
-- Will query during migration
```

### Scans (count)
```sql
SELECT COUNT(*) FROM scans;
-- Will query during migration
```

---

## Migration Changes

### 1. Supervisors → Branch Assignment

**supervisor.id = 9** (Joshua Tsingavi)
```
BEFORE:
  id: 9
  email: joshuatsingavi@gmail.com
  role: supervisor
  manager_id: NULL  ← No branch assignment

AFTER:
  id: 9
  email: joshuatsingavi@gmail.com
  role: supervisor
  manager_id: 1  ← Assigned to super-admin for review

ACTION REQUIRED:
  Review this assignment. Options:
  - Keep as-is (super-admin manages this supervisor)
  - Change to: manager_id = 7 (admin manages this supervisor)
  
  To change:
  UPDATE admins SET manager_id = 7 WHERE id = 9;
```

---

### 2. Checkpoints → Branch Ownership

**Checkpoint: cp-1798073017954-qx31j1a24** (gate b)
```
BEFORE:
  created_by: 1
  admin_id: NULL

AFTER:
  created_by: 1
  admin_id: 1  ← Owned by super-admin's branch
```

**Checkpoint: test-or-cp1** (Test OR Checkpoint 1)
```
BEFORE:
  created_by: 1
  admin_id: NULL

AFTER:
  created_by: 1
  admin_id: 1  ← Owned by super-admin's branch
```

**Checkpoint: test-or-cp2** (Test OR Checkpoint 2)
```
BEFORE:
  created_by: 1
  admin_id: NULL

AFTER:
  created_by: 1
  admin_id: 1  ← Owned by super-admin's branch
```

**Checkpoint: test-phase2-cp** (Test Phase2 Checkpoint)
```
BEFORE:
  created_by: 7
  admin_id: NULL

AFTER:
  created_by: 7
  admin_id: 7  ← Owned by admin's branch
```

**Result:** 4 checkpoints assigned to branches (3 to branch 1, 1 to branch 7)

---

### 3. Assignments → Bug Fixes & Audit Trail

**Assignment #33**
```
BEFORE:
  id: 33
  admin_id: 1
  guard_id: 5
  mode: FREE
  status: cancelled
  created_by: NULL       ← No audit trail
  supervisor_id: NULL    ← No historical tracking
  cancelled_by: NULL     ← No audit trail

AFTER:
  id: 33
  admin_id: 1            ← Unchanged (already correct)
  guard_id: 5
  mode: FREE
  status: cancelled
  created_by: NULL       ← Remains NULL (historical data)
  supervisor_id: 9       ← Guard 5's supervisor at that time
  cancelled_by: NULL     ← Remains NULL (historical data)
```

**Note:** No assignments have supervisor IDs in admin_id field (bug not present in current data)

---

### 4. Incidents → Branch Traceability

**All incidents will be assigned admin_id based on guard's supervisor's branch**

Logic:
```
incident.guardId → guard.supervisorId → supervisor.manager_id = admin_id
```

For example, if incident belongs to guard #5:
```
Guard 5 → Supervisor 9 → Branch Admin 1
Result: incident.admin_id = 1
```

---

### 5. Scans → Branch Traceability

**Same logic as incidents**

For scans by guard #5:
```
Scan.guardId=5 → Guard.supervisorId=9 → Supervisor.manager_id=1
Result: scan.admin_id = 1
```

---

### 6. Activity Log → New Table

**Will be created empty, then populated with migration events:**

```sql
INSERT INTO activity_log:
  - migration.supervisor_assigned (1 entry for supervisor #9)
  - migration.checkpoint_assigned (4 entries for checkpoints)
  - migration.assignment_fixed (0 entries - no bugs to fix)
```

**Future entries will be logged automatically for:**
- assignment.create
- assignment.cancel
- assignment.reassign
- checkpoint.create
- checkpoint.update
- checkpoint.delete
- incident.create
- incident.delete
- guard.create
- guard.update
- guard.deactivate
- settings.update

---

## Data Integrity Checks

### Before Migration:
```sql
-- Count admins by role
SELECT role, COUNT(*) FROM admins GROUP BY role;
-- Expected: super-admin=1, admin=1, supervisor=1

-- Count guards with supervisors
SELECT COUNT(*) FROM guards WHERE "supervisorId" IS NOT NULL;
-- Expected: 1 (guard #5)

-- Count checkpoints
SELECT COUNT(*) FROM checkpoints;
-- Expected: 4

-- Count assignments
SELECT COUNT(*) FROM assignments;
-- Expected: 1
```

### After Migration:
```sql
-- Verify all supervisors have manager_id
SELECT COUNT(*) FROM admins WHERE role = 'supervisor' AND manager_id IS NULL;
-- Expected: 0

-- Verify all checkpoints have admin_id
SELECT COUNT(*) FROM checkpoints WHERE admin_id IS NULL;
-- Expected: 0

-- Verify all incidents have admin_id
SELECT COUNT(*) FROM incidents WHERE admin_id IS NULL;
-- Expected: 0

-- Verify all scans have admin_id
SELECT COUNT(*) FROM scans WHERE admin_id IS NULL;
-- Expected: 0

-- Verify activity_log has entries
SELECT COUNT(*) FROM activity_log;
-- Expected: >= 5 (migration events)
```

---

## Rollback Procedure

### If migration fails:
```bash
# 1. Rollback transaction (automatic if error occurs)
# Migration is wrapped in BEGIN/COMMIT

# 2. If committed but need to revert:
cd /home/emmanuel/Desktop/patrolscan/patrol-backend
PGPASSWORD=admin123 psql -h localhost -p 5432 -U admin -d patrol_dashboard < migrations/v3-add-branch-columns-DOWN.sql

# 3. Restore from backup if needed:
PGPASSWORD=admin123 psql -h localhost -p 5432 -U admin -d postgres -c "DROP DATABASE patrol_dashboard;"
PGPASSWORD=admin123 psql -h localhost -p 5432 -U admin -d postgres -c "CREATE DATABASE patrol_dashboard;"
PGPASSWORD=admin123 psql -h localhost -p 5432 -U admin -d patrol_dashboard < backups/backup-pre-v3-20261226-224151.sql
```

---

## Post-Migration Actions Required

### 1. Review Supervisor Assignments
```sql
SELECT 
  s.id,
  s.email,
  s.name,
  s.manager_id,
  a.email as branch_admin_email
FROM admins s
LEFT JOIN admins a ON s.manager_id = a.id
WHERE s.role = 'supervisor';
```

**Action:** Verify supervisor #9 should report to admin.id=1 or change to admin.id=7

---

### 2. Review Checkpoint Ownership
```sql
SELECT 
  c.id,
  c.name,
  c.created_by,
  c.admin_id,
  a.email as branch_admin_email
FROM checkpoints c
LEFT JOIN admins a ON c.admin_id = a.id
ORDER BY c.admin_id, c.name;
```

**Action:** Verify checkpoint assignments are correct

---

### 3. Test Branch Isolation
```sql
-- As admin.id=7, should only see checkpoints with admin_id=7
SELECT * FROM checkpoints WHERE admin_id = 7;
-- Expected: 1 checkpoint (test-phase2-cp)

-- As super-admin, should see all
SELECT * FROM checkpoints;
-- Expected: 4 checkpoints
```

---

### 4. Update Application Code

**Before running migration, ensure code changes are ready:**
- [ ] `getBranchAdminId()` helper implemented
- [ ] Assignments controller uses branch admin ID
- [ ] Open rounds generation filters by admin_id
- [ ] Activity logging implemented
- [ ] All queries use branch-scoped filtering

---

## Approval Checklist

Before running migration, confirm:

- [x] Database backup created and verified
- [x] Backup restore tested successfully
- [x] Migration script reviewed
- [x] Rollback script reviewed
- [x] Data changes preview reviewed
- [ ] **Supervisor #9 → Admin assignment approved** (1 or 7?)
- [ ] Checkpoint ownership assignments approved
- [ ] Code changes ready to deploy
- [ ] Test environment verified first
- [ ] Downtime window scheduled (if needed)

---

## Migration Execution Plan

### Step 1: Pre-Flight Checks (5 min)
```bash
# Verify backup exists
ls -lh patrol-backend/backups/backup-pre-v3-*.sql

# Verify test restore worked
PGPASSWORD=admin123 psql -h localhost -p 5432 -U admin -d patrol_dashboard_test -c "SELECT COUNT(*) FROM admins;"

# Check server is stopped (or in maintenance mode)
# If using Railway/production, enable maintenance mode
```

### Step 2: Run Migration (2 min)
```bash
cd /home/emmanuel/Desktop/patrolscan/patrol-backend

# Run migration
PGPASSWORD=admin123 psql -h localhost -p 5432 -U admin -d patrol_dashboard -f migrations/v3-add-branch-columns-UP.sql

# Check output for errors
# Look for "Migration completed successfully" message
```

### Step 3: Verification (3 min)
```bash
# Run integrity checks
PGPASSWORD=admin123 psql -h localhost -p 5432 -U admin -d patrol_dashboard <<EOF
SELECT COUNT(*) as supervisor_with_manager FROM admins WHERE role = 'supervisor' AND manager_id IS NOT NULL;
SELECT COUNT(*) as checkpoints_with_admin FROM checkpoints WHERE admin_id IS NOT NULL;
SELECT COUNT(*) as activity_log_entries FROM activity_log;
EOF
```

### Step 4: Deploy Code Changes (10 min)
```bash
# Restart backend with updated code
cd patrol-backend
npm run start

# Verify endpoints work
curl http://localhost:5000/api/health
```

### Step 5: Post-Migration Review (10 min)
- Review supervisor assignments
- Review checkpoint ownership
- Test assignment creation
- Test open rounds generation
- Verify activity log is recording

**Total Time:** ~30 minutes

---

## Emergency Contacts

**If migration fails:**
1. Check terminal output for error message
2. Transaction will auto-rollback if error occurs
3. If needed, restore from backup (see Rollback Procedure)
4. Contact: Emmanuel Kenyani (kenyaniemmanuel44@gmail.com)

---

## Sign-Off

**Migration reviewed by:** _________________  
**Date:** _________________  
**Approved to proceed:** [ ] YES  [ ] NO  

**Notes:**
_______________________________________________________
_______________________________________________________
_______________________________________________________

