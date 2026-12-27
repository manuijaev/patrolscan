-- Fix Supervisor Hierarchy in Production Database
-- Run this script on production to set up proper reporting structure
-- Date: December 27, 2026

-- Step 1: Find the ID of kenyaniemmanuel@gmail.com (the top admin)
-- This should be the branch admin that everyone reports to

-- Expected result: Get the admin ID for kenyaniemmanuel@gmail.com
-- SELECT id, email, role, name FROM admins WHERE email = 'kenyaniemmanuel@gmail.com';
-- Let's assume this returns ID = 1 (adjust if different)

-- Step 2: Update all supervisors to report to kenyaniemmanuel@gmail.com
-- This sets manager_id for all supervisors to point to the top admin

UPDATE admins 
SET manager_id = (SELECT id FROM admins WHERE email = 'kenyaniemmanuel@gmail.com' LIMIT 1)
WHERE role = 'supervisor' 
  AND email != 'kenyaniemmanuel@gmail.com';

-- Step 3: Update all admins (except super-admin) to also report to kenyaniemmanuel@gmail.com
-- This creates a flat hierarchy where everyone reports to the top admin

UPDATE admins 
SET manager_id = (SELECT id FROM admins WHERE email = 'kenyaniemmanuel@gmail.com' LIMIT 1)
WHERE role = 'admin' 
  AND email != 'kenyaniemmanuel@gmail.com';

-- Step 4: Ensure kenyaniemmanuel@gmail.com has no manager (is the top of hierarchy)

UPDATE admins 
SET manager_id = NULL
WHERE email = 'kenyaniemmanuel@gmail.com';

-- Step 5: Verify the hierarchy
-- This should show all admins/supervisors with their manager

SELECT 
  a.id,
  a.email,
  a.role,
  a.name,
  a.manager_id,
  m.email as manager_email,
  m.name as manager_name
FROM admins a
LEFT JOIN admins m ON a.manager_id = m.id
ORDER BY a.role, a.email;

-- Expected result:
-- kenyaniemmanuel@gmail.com: manager_id = NULL (top admin)
-- hiltoppinyi@gmail.com (supervisor): manager_id = <kenyaniemmanuel's ID>
-- All other admins/supervisors: manager_id = <kenyaniemmanuel's ID>

-- Step 6: Verify guards are assigned to supervisors
-- This ensures guards have supervisorId set

SELECT 
  g.id,
  g.name as guard_name,
  g.supervisor_id,
  s.email as supervisor_email,
  s.name as supervisor_name
FROM guards g
LEFT JOIN admins s ON g.supervisor_id = s.id
ORDER BY g.supervisor_id, g.name;

-- If any guards have NULL supervisor_id, assign them to a supervisor:
-- UPDATE guards 
-- SET supervisor_id = (SELECT id FROM admins WHERE email = 'hiltoppinyi@gmail.com' LIMIT 1)
-- WHERE supervisor_id IS NULL;

-- DONE! All supervisors and admins now report to kenyaniemmanuel@gmail.com
