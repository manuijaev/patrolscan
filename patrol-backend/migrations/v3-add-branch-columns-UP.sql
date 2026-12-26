-- PatrolScan v3 Migration: Add Branch Hierarchy Columns
-- Purpose: Enable multi-branch architecture where each admin is a branch
-- Date: 2026-12-26
-- Status: AWAITING APPROVAL - DO NOT RUN WITHOUT REVIEW

-- ========================================
-- PHASE 1: ADD COLUMNS (NULLABLE)
-- ========================================

BEGIN;

-- 1. Add manager_id to admins (supervisor → branch admin link)
ALTER TABLE admins 
ADD COLUMN IF NOT EXISTS manager_id INTEGER REFERENCES admins(id) ON DELETE SET NULL;

COMMENT ON COLUMN admins.manager_id IS 'For supervisors: ID of their branch admin. NULL for super-admin and admin roles.';

-- 2. Add admin_id to checkpoints (branch ownership)
ALTER TABLE checkpoints 
ADD COLUMN IF NOT EXISTS admin_id INTEGER REFERENCES admins(id) ON DELETE CASCADE;

COMMENT ON COLUMN checkpoints.admin_id IS 'Branch admin who owns this checkpoint. For multi-branch isolation.';

-- 3. Add admin_id to incidents (branch traceability)
ALTER TABLE incidents 
ADD COLUMN IF NOT EXISTS admin_id INTEGER REFERENCES admins(id) ON DELETE CASCADE;

COMMENT ON COLUMN incidents.admin_id IS 'Branch admin for traceability and filtering.';

-- 4. Add admin_id to scans (branch traceability)
ALTER TABLE scans 
ADD COLUMN IF NOT EXISTS admin_id INTEGER REFERENCES admins(id) ON DELETE CASCADE;

COMMENT ON COLUMN scans.admin_id IS 'Branch admin for traceability and filtering.';

-- 5. Add audit columns to assignments
ALTER TABLE assignments 
ADD COLUMN IF NOT EXISTS created_by INTEGER REFERENCES admins(id) ON DELETE SET NULL;

ALTER TABLE assignments 
ADD COLUMN IF NOT EXISTS supervisor_id INTEGER REFERENCES admins(id) ON DELETE SET NULL;

ALTER TABLE assignments 
ADD COLUMN IF NOT EXISTS cancelled_by INTEGER REFERENCES admins(id) ON DELETE SET NULL;

COMMENT ON COLUMN assignments.created_by IS 'Admin or supervisor who created this assignment (audit trail).';
COMMENT ON COLUMN assignments.supervisor_id IS 'Guard''s supervisor at time of assignment (historical tracking).';
COMMENT ON COLUMN assignments.cancelled_by IS 'Who cancelled the assignment (audit trail).';

-- 6. Create activity_log table
CREATE TABLE IF NOT EXISTS activity_log (
  id SERIAL PRIMARY KEY,
  admin_id INTEGER NOT NULL REFERENCES admins(id) ON DELETE CASCADE,
  actor_id INTEGER NOT NULL,
  actor_role VARCHAR(50) NOT NULL CHECK (actor_role IN ('super-admin', 'admin', 'supervisor', 'guard')),
  action VARCHAR(100) NOT NULL,
  target_type VARCHAR(50),
  target_id INTEGER,
  details JSONB DEFAULT '{}',
  reason TEXT,
  created_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_activity_log_admin ON activity_log(admin_id);
CREATE INDEX IF NOT EXISTS idx_activity_log_created ON activity_log(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_activity_log_actor ON activity_log(actor_id);
CREATE INDEX IF NOT EXISTS idx_activity_log_action ON activity_log(action);

COMMENT ON TABLE activity_log IS 'Audit trail for all significant actions. Required for oversight and compliance.';

-- ========================================
-- PHASE 2: POPULATE DATA
-- ========================================

-- 2.1: Set manager_id for supervisors
-- Strategy: Assign to super-admin (id=1) per user decision
-- Current data: supervisor.id=9, super-admin.id=1, admin.id=7

UPDATE admins 
SET manager_id = 1  -- USER DECISION: Supervisor #9 reports to super-admin
WHERE role = 'supervisor' 
  AND manager_id IS NULL;

-- Log this action
INSERT INTO activity_log (admin_id, actor_id, actor_role, action, target_type, target_id, details, reason, created_at)
SELECT 
  1,  -- Super admin's branch
  1,  -- Migration script
  'super-admin',
  'migration.supervisor_assigned',
  'admin',
  id,
  jsonb_build_object(
    'supervisorId', id,
    'supervisorEmail', email,
    'assignedTo', 1,
    'migration', 'v3-initial'
  ),
  'Initial v3 migration - assigned to super-admin for review',
  NOW()
FROM admins 
WHERE role = 'supervisor';

-- 2.2: Set admin_id for checkpoints
-- Strategy: Determine branch from creator's role
--   - If created by admin/super-admin: admin_id = created_by
--   - If created by supervisor: admin_id = supervisor's manager_id
--   - If created_by is NULL: assign to super-admin

UPDATE checkpoints SET admin_id = (
  CASE
    -- Created by admin or super-admin: they own it
    WHEN created_by IN (SELECT id FROM admins WHERE role IN ('admin', 'super-admin'))
      THEN created_by
    -- Created by supervisor: belongs to their branch admin
    WHEN created_by IN (SELECT id FROM admins WHERE role = 'supervisor')
      THEN (SELECT manager_id FROM admins WHERE id = checkpoints.created_by)
    -- NULL or unknown: assign to super-admin
    ELSE 1
  END
)
WHERE admin_id IS NULL;

-- Log checkpoint assignments
INSERT INTO activity_log (admin_id, actor_id, actor_role, action, target_type, target_id, details, reason, created_at)
SELECT 
  COALESCE(admin_id, 1),
  1,
  'super-admin',
  'migration.checkpoint_assigned',
  'checkpoint',
  NULL,
  jsonb_build_object(
    'checkpointId', id,
    'checkpointName', name,
    'admin_id', admin_id,
    'created_by', created_by,
    'migration', 'v3-initial'
  ),
  'Initial v3 migration - assigned checkpoints to branches',
  NOW()
FROM checkpoints;

-- 2.3: Fix assignments where adminId is a supervisor's ID
-- This is a CRITICAL bug fix - supervisors' IDs should never be in adminId
-- Find: assignments where admin_id references a supervisor
-- Fix: Change to that supervisor's manager_id

-- First, log which assignments will be fixed
INSERT INTO activity_log (admin_id, actor_id, actor_role, action, target_type, target_id, details, reason, created_at)
SELECT 
  COALESCE(a_fix.manager_id, 1),
  1,
  'super-admin',
  'migration.assignment_fixed',
  'assignment',
  asn.id,
  jsonb_build_object(
    'assignmentId', asn.id,
    'guardId', asn.guard_id,
    'oldAdminId', asn.admin_id,
    'newAdminId', COALESCE(a_fix.manager_id, 1),
    'supervisorEmail', a_fix.email,
    'migration', 'v3-bug-fix'
  ),
  'Fixed bug: assignment had supervisor ID instead of branch admin ID',
  NOW()
FROM assignments asn
JOIN admins a_fix ON asn.admin_id = a_fix.id
WHERE a_fix.role = 'supervisor';

-- Now fix the assignments
UPDATE assignments
SET admin_id = (
  SELECT COALESCE(a.manager_id, 1)
  FROM admins a
  WHERE a.id = assignments.admin_id
  AND a.role = 'supervisor'
)
WHERE admin_id IN (SELECT id FROM admins WHERE role = 'supervisor');

-- 2.4: Populate supervisor_id for existing assignments
-- Use the guard's current supervisor (best we can do for historical data)
UPDATE assignments
SET supervisor_id = (
  SELECT "supervisorId"
  FROM guards
  WHERE guards.id = assignments.guard_id
)
WHERE supervisor_id IS NULL
  AND guard_id IS NOT NULL;

-- 2.5: Set admin_id for incidents
-- Trace through: incident → guard → supervisor → branch admin
UPDATE incidents
SET admin_id = (
  SELECT COALESCE(a.manager_id, a.id, 1)
  FROM guards g
  LEFT JOIN admins a ON g."supervisorId" = a.id
  WHERE g.id = incidents."guardId"
)
WHERE admin_id IS NULL;

-- 2.6: Set admin_id for scans
-- Trace through: scan → guard → supervisor → branch admin
UPDATE scans
SET admin_id = (
  SELECT COALESCE(a.manager_id, a.id, 1)
  FROM guards g
  LEFT JOIN admins a ON g."supervisorId" = a.id
  WHERE g.id = scans."guardId"
)
WHERE admin_id IS NULL;

-- ========================================
-- PHASE 3: ADD CONSTRAINTS
-- ========================================

-- Make admin_id NOT NULL where it must exist
ALTER TABLE checkpoints 
ALTER COLUMN admin_id SET NOT NULL;

ALTER TABLE incidents 
ALTER COLUMN admin_id SET NOT NULL;

ALTER TABLE scans 
ALTER COLUMN admin_id SET NOT NULL;

-- Note: manager_id is only required for supervisors, not all admins
-- We'll enforce this at application level

-- ========================================
-- PHASE 4: CREATE INDEXES FOR PERFORMANCE
-- ========================================

CREATE INDEX IF NOT EXISTS idx_admins_manager ON admins(manager_id) WHERE manager_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_checkpoints_admin ON checkpoints(admin_id);
CREATE INDEX IF NOT EXISTS idx_incidents_admin ON incidents(admin_id);
CREATE INDEX IF NOT EXISTS idx_scans_admin ON scans(admin_id);
CREATE INDEX IF NOT EXISTS idx_assignments_created_by ON assignments(created_by);
CREATE INDEX IF NOT EXISTS idx_assignments_supervisor ON assignments(supervisor_id);
CREATE INDEX IF NOT EXISTS idx_assignments_cancelled_by ON assignments(cancelled_by);

-- ========================================
-- PHASE 5: VERIFICATION
-- ========================================

-- Count records affected
DO $$
DECLARE
  supervisor_count INT;
  checkpoint_count INT;
  incident_count INT;
  scan_count INT;
  assignment_fixed_count INT;
BEGIN
  SELECT COUNT(*) INTO supervisor_count FROM admins WHERE role = 'supervisor' AND manager_id IS NOT NULL;
  SELECT COUNT(*) INTO checkpoint_count FROM checkpoints WHERE admin_id IS NOT NULL;
  SELECT COUNT(*) INTO incident_count FROM incidents WHERE admin_id IS NOT NULL;
  SELECT COUNT(*) INTO scan_count FROM scans WHERE admin_id IS NOT NULL;
  
  RAISE NOTICE '===========================================';
  RAISE NOTICE 'Migration completed successfully';
  RAISE NOTICE '===========================================';
  RAISE NOTICE 'Supervisors assigned to branches: %', supervisor_count;
  RAISE NOTICE 'Checkpoints with admin_id: %', checkpoint_count;
  RAISE NOTICE 'Incidents with admin_id: %', incident_count;
  RAISE NOTICE 'Scans with admin_id: %', scan_count;
  RAISE NOTICE '===========================================';
  RAISE NOTICE 'Activity log created with % entries', (SELECT COUNT(*) FROM activity_log WHERE action LIKE 'migration.%');
  RAISE NOTICE '===========================================';
END $$;

COMMIT;

-- ========================================
-- POST-MIGRATION MANUAL REVIEW REQUIRED
-- ========================================

-- Review supervisor assignments:
-- SELECT id, email, name, role, manager_id FROM admins WHERE role = 'supervisor';

-- Review fixed assignments:
-- SELECT * FROM activity_log WHERE action = 'migration.assignment_fixed';

-- Review checkpoint ownership:
-- SELECT id, name, created_by, admin_id FROM checkpoints;
