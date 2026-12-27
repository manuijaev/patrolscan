-- Production Database Health Check
-- Run these queries to verify database schema is correct

-- 1. Check if manager_id column exists in admins table
SELECT column_name, data_type, is_nullable
FROM information_schema.columns 
WHERE table_name = 'admins' 
AND column_name = 'manager_id';

-- If the above returns NO ROWS, run this:
-- ALTER TABLE admins ADD COLUMN manager_id INTEGER NULL;

-- 2. Check current admin hierarchy
SELECT 
  id, 
  email, 
  role, 
  manager_id,
  is_active
FROM admins 
ORDER BY 
  CASE 
    WHEN role = 'super-admin' THEN 1 
    WHEN role = 'admin' THEN 2 
    WHEN role = 'supervisor' THEN 3 
  END,
  id;

-- 3. Verify all supervisors have manager_id set
SELECT 
  id,
  email,
  role,
  manager_id,
  CASE 
    WHEN manager_id IS NULL THEN '❌ NO MANAGER'
    ELSE '✅ HAS MANAGER'
  END as status
FROM admins
WHERE role = 'supervisor'
ORDER BY id;

-- 4. Check checkpoint ownership
SELECT 
  COUNT(*) as total_checkpoints,
  COUNT(CASE WHEN admin_id IS NULL THEN 1 END) as without_admin,
  COUNT(CASE WHEN admin_id IS NOT NULL THEN 1 END) as with_admin
FROM checkpoints;

-- 5. Check if any checkpoints are orphaned
SELECT id, name, admin_id
FROM checkpoints
WHERE admin_id IS NULL OR admin_id NOT IN (SELECT id FROM admins WHERE is_active = true);

-- 6. Verify guards have supervisor assignments
SELECT 
  COUNT(*) as total_guards,
  COUNT(CASE WHEN supervisor_id IS NULL THEN 1 END) as without_supervisor,
  COUNT(CASE WHEN supervisor_id IS NOT NULL THEN 1 END) as with_supervisor
FROM guards
WHERE is_active = true;

-- 7. Check assignments table structure
SELECT column_name, data_type, is_nullable
FROM information_schema.columns 
WHERE table_name = 'assignments' 
AND column_name IN ('admin_id', 'created_by', 'supervisor_id', 'cancelled_by')
ORDER BY ordinal_position;

-- Expected columns:
-- admin_id: INTEGER, nullable (should exist)
-- created_by: INTEGER, nullable (tracks who created)
-- supervisor_id: INTEGER, nullable (tracks supervisor if applicable)
-- cancelled_by: INTEGER, nullable (tracks who cancelled)
