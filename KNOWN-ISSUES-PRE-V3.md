# Known Issues - Pre-v3 Baseline

**Branch:** pre-v3-baseline  
**Date:** 2026-12-26  
**Status:** Baseline commit before v3 migration

---

## ✅ Completed Features

### Phase 1: Scheduled Mode
- Patrol mode toggle (FREE/SCHEDULED)
- Schedule configuration (time range, frequency, grace period)
- Schedule preview with timeline visualization
- Open rounds generation system
- Cron job for automated round creation

### Phase 2: Assignments System
- Assignment creation with preview
- Assignment management (cancel, reassign)
- Guard-specific assignments
- Mode-aware round generation (FREE vs SCHEDULED)
- Mid-shift handover support
- Assignment progress tracking

### Phase 3: Bug Fixes
- Open rounds reconciliation (async consistency)
- Assignment-checkpoint relationship fix
- Timezone handling (Nairobi EAT)
- Deduplication system (clientScanId)
- Test suite for all functionality

---

## ⚠️ Known Issues (Require v3 Migration)

### 1. **Supervisor Assignments Use Wrong Mode** 🔴 CRITICAL
**Location:** `patrol-backend/src/controllers/assignments.controller.js:183`

**Bug:**
```javascript
const adminId = req.user.id  // ← Returns supervisor's ID
const admin = await getAdminById(adminId)
const patrolMode = admin?.patrolMode || 'FREE'
```

**Impact:**
- When a supervisor creates an assignment, `adminId` = supervisor's ID
- Supervisors don't have `patrolMode` set properly
- Assignment may use wrong mode or default to FREE

**Workaround:** Only admins create assignments
**Fix Required:** v3 `getBranchAdminId()` helper

---

### 2. **Checkpoints Created by Supervisors Missing from Open Rounds** 🔴 CRITICAL
**Location:** `patrol-backend/src/utils/rounds.js:143`

**Bug:**
```javascript
const adminCheckpoints = allCheckpoints.filter(cp => 
  cp.created_by === adminId || cp.created_by === null
)
```

**Impact:**
- Filters by `created_by` (who made it) instead of branch ownership
- Checkpoints created by supervisors are excluded from open rounds
- Scheduled mode misses checkpoints

**Workaround:** Only admins create checkpoints
**Fix Required:** Add `admin_id` column to checkpoints, change filter

---

### 3. **Supervisors Can Access Settings Page** 🟡 MEDIUM
**Locations:**
- `src/components/layout/Sidebar.jsx` - Shows Settings link
- `src/App.jsx` - Route allows supervisor access

**Impact:**
- Supervisors can view and modify patrol settings
- Should be admin-only per v3 spec

**Workaround:** None (access control issue)
**Fix Required:** Hide Settings sidebar item, add route guard

---

### 4. **No Audit Trail** 🟡 MEDIUM
**Missing:** `activity_log` table doesn't exist

**Impact:**
- No record of who created/cancelled assignments
- No oversight capability
- Cannot track admin overrides

**Workaround:** Manual logging in notes field
**Fix Required:** Create activity_log table, log all mutations

---

### 5. **Single Organization Model** 🟡 MEDIUM
**Architecture:** All admins share one patrol mode

**Impact:**
- Cannot support multiple client sites with different schedules
- Settings changes affect entire organization
- No branch isolation

**Workaround:** Use separate database instances per client
**Fix Required:** Multi-branch architecture (v3)

---

### 6. **No Branch Ownership Tracking** 🟡 MEDIUM
**Missing columns:**
- `admins.manager_id` (supervisor → admin link)
- `checkpoints.admin_id` (branch ownership)
- `incidents.admin_id` (branch traceability)
- `scans.admin_id` (branch traceability)
- `assignments.created_by` (audit)
- `assignments.supervisor_id` (historical tracking)
- `assignments.cancelled_by` (audit)

**Impact:**
- Cannot trace data to specific branches
- Cannot implement branch-scoped filtering
- Historical data incomplete

**Workaround:** Use `created_by` field (insufficient)
**Fix Required:** Add columns, run migration

---

### 7. **Supervisor Permission Issues** 🟢 LOW
**Current behavior:**
- Supervisors can delete checkpoints (should be blocked in v3)
- Supervisors can delete incidents (should be blocked in v3)

**Impact:**
- Minor security/permission misalignment with v3 spec

**Workaround:** Trust supervisors not to delete
**Fix Required:** Add role checks in controllers

---

## 🧪 Test Status

### ✅ Passing Tests
- `test-phase1.js` - Scheduled mode basics ✅
- `test-phase2.js` - Assignment creation ✅
- `test-phase2-real.js` - Real database assignment tests ✅
- `test-reassignment.js` - Reassignment logic ✅ (all 3 runs)
- `test-open-rounds-api.js` - Open rounds reconciliation ✅ (all 3 runs)
- `test-rounds-safety.js` - Safety checks ✅

### ⏭️ Skipped Tests
- None (all tests execute and pass)

### ❌ Known Test Limitations
- Tests assume single admin/organization model
- No tests for multi-branch scenarios
- No tests for supervisor-created checkpoints/assignments
- No tests for activity logging (doesn't exist yet)

---

## 📋 Migration Checklist (v3)

### Phase 1: Foundation (BLOCKING)
- [ ] Back up database
- [ ] Create migration scripts (up + down)
- [ ] Add database columns
- [ ] Populate manager_id for supervisors
- [ ] Populate admin_id for checkpoints/incidents/scans
- [ ] Fix existing assignments with wrong adminId
- [ ] Implement `getBranchAdminId()` helper
- [ ] Update assignments controller
- [ ] Update rounds utility
- [ ] Create activity_log table
- [ ] Start logging all mutations

### Phase 2: Quick Wins
- [ ] Hide Settings from supervisors (Sidebar)
- [ ] Block Settings route for supervisors
- [ ] Block checkpoint delete for supervisors
- [ ] Block incident delete for supervisors
- [ ] Add `GET /api/patrol-context` endpoint

### Phase 3: Testing
- [ ] Write multi-branch tests
- [ ] Test supervisor restrictions
- [ ] Test cross-branch isolation
- [ ] Verify migration rollback

---

## 🔄 Database Backup Required

**Before v3 migration:**
```bash
# Backup production data
pg_dump $DATABASE_URL > backup-pre-v3-$(date +%Y%m%d-%H%M%S).sql

# Verify backup
psql test_database < backup-pre-v3-*.sql
```

---

## 📄 Related Documentation

- `ROLES-V3-IMPLEMENTATION-GAPS.md` - Detailed technical analysis
- `ROLES-V3-GAPS-SUMMARY.md` - Executive summary
- `ROLES-V3-VISUAL-COMPARISON.md` - Visual diagrams
- `ROLES-AND-PERMISSIONS-v3.md` - v3 specification
- `ASSIGNMENTS-SYSTEM-DESIGN.md` - Current assignment system docs

---

## ⚡ Quick Reference

**Can use safely:**
- ✅ Admins creating assignments
- ✅ Admins creating checkpoints
- ✅ Scheduled mode (single organization)
- ✅ Assignment cancellation/reassignment
- ✅ Open rounds generation (admin-created checkpoints only)

**Use with caution:**
- ⚠️ Supervisors creating assignments (may use wrong mode)
- ⚠️ Supervisors creating checkpoints (excluded from open rounds)
- ⚠️ Multiple admins with different modes (no isolation)

**Do not use:**
- ❌ Multi-branch scenarios (not supported)
- ❌ Audit trail queries (doesn't exist)
- ❌ Cross-branch filtering (not implemented)

---

## 🎯 Next Steps

1. Review this known issues list
2. Back up database
3. Review migration scripts
4. Approve migration
5. Run Phase 1 migration
6. Implement Phase 2 quick wins
7. Add comprehensive tests

**Migration will be presented for approval before execution.**

