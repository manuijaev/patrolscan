-- Assign guards to supervisors in production
-- This fixes the issue where guards have NULL supervisor_id

-- Step 1: Check current guard status
SELECT id, name, supervisor_id
FROM guards
ORDER BY id;

-- Step 2: Get supervisor IDs
SELECT id, email, role 
FROM admins 
WHERE role = 'supervisor';

-- Expected supervisors:
-- ID 4: hiltoppinyi@gmail.com
-- ID 5: pilejack31@gmail.com

-- Step 3: Assign ALL guards to supervisor ID 4 (or choose specific supervisor)
-- OPTION A: Assign all guards to first supervisor (ID 4)
UPDATE guards 
SET supervisor_id = 4 
WHERE supervisor_id IS NULL;

-- OPTION B: Split guards between two supervisors
-- Assign half to supervisor 4, half to supervisor 5
-- UPDATE guards 
-- SET supervisor_id = CASE 
--   WHEN id % 2 = 0 THEN 4
--   ELSE 5
-- END
-- WHERE supervisor_id IS NULL;

-- Step 4: Verify the assignment
SELECT 
  g.id,
  g.name,
  g.supervisor_id,
  a.email as supervisor_email,
  a.role as supervisor_role
FROM guards g
LEFT JOIN admins a ON g.supervisor_id = a.id
ORDER BY g.supervisor_id, g.id;

-- Step 5: Check summary
SELECT 
  supervisor_id,
  COUNT(*) as guard_count
FROM guards
GROUP BY supervisor_id
ORDER BY supervisor_id;
