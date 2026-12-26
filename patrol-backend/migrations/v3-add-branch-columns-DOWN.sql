-- PatrolScan v3 Rollback: Remove Branch Hierarchy Columns
-- Purpose: Revert to single-organization model
-- Date: 2026-12-26
-- WARNING: This will lose branch separation data!

BEGIN;

-- ========================================
-- PHASE 1: DROP CONSTRAINTS
-- ========================================

ALTER TABLE checkpoints 
ALTER COLUMN admin_id DROP NOT NULL;

ALTER TABLE incidents 
ALTER COLUMN admin_id DROP NOT NULL;

ALTER TABLE scans 
ALTER COLUMN admin_id DROP NOT NULL;

-- ========================================
-- PHASE 2: DROP INDEXES
-- ========================================

DROP INDEX IF EXISTS idx_admins_manager;
DROP INDEX IF EXISTS idx_checkpoints_admin;
DROP INDEX IF EXISTS idx_incidents_admin;
DROP INDEX IF EXISTS idx_scans_admin;
DROP INDEX IF EXISTS idx_assignments_created_by;
DROP INDEX IF EXISTS idx_assignments_supervisor;
DROP INDEX IF EXISTS idx_assignments_cancelled_by;
DROP INDEX IF EXISTS idx_activity_log_admin;
DROP INDEX IF EXISTS idx_activity_log_created;
DROP INDEX IF EXISTS idx_activity_log_actor;
DROP INDEX IF EXISTS idx_activity_log_action;

-- ========================================
-- PHASE 3: DROP COLUMNS
-- ========================================

-- Drop activity_log table (will lose all audit history!)
DROP TABLE IF EXISTS activity_log CASCADE;

-- Drop assignment audit columns
ALTER TABLE assignments 
DROP COLUMN IF EXISTS created_by CASCADE;

ALTER TABLE assignments 
DROP COLUMN IF EXISTS supervisor_id CASCADE;

ALTER TABLE assignments 
DROP COLUMN IF EXISTS cancelled_by CASCADE;

-- Drop admin_id from scans
ALTER TABLE scans 
DROP COLUMN IF EXISTS admin_id CASCADE;

-- Drop admin_id from incidents
ALTER TABLE incidents 
DROP COLUMN IF EXISTS admin_id CASCADE;

-- Drop admin_id from checkpoints
ALTER TABLE checkpoints 
DROP COLUMN IF EXISTS admin_id CASCADE;

-- Drop manager_id from admins
ALTER TABLE admins 
DROP COLUMN IF EXISTS manager_id CASCADE;

-- ========================================
-- VERIFICATION
-- ========================================

DO $$
BEGIN
  RAISE NOTICE '===========================================';
  RAISE NOTICE 'Rollback completed';
  RAISE NOTICE '===========================================';
  RAISE NOTICE 'All v3 columns and tables removed';
  RAISE NOTICE 'WARNING: Audit history lost';
  RAISE NOTICE 'WARNING: Branch assignments lost';
  RAISE NOTICE '===========================================';
END $$;

COMMIT;

-- ========================================
-- POST-ROLLBACK NOTES
-- ========================================

-- Data lost in rollback:
-- 1. Supervisor → Admin assignments (manager_id)
-- 2. Checkpoint branch ownership (admin_id)
-- 3. Incident branch traceability (admin_id)
-- 4. Scan branch traceability (admin_id)
-- 5. Assignment audit trail (created_by, supervisor_id, cancelled_by)
-- 6. ALL activity log entries

-- To restore, you must:
-- 1. Restore from backup
-- 2. Re-run UP migration
