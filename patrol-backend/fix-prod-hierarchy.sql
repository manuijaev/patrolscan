-- Fix Production Hierarchy
-- Set all supervisors/admins to report to kenyaniemmanuel@gmail.com

WITH top_admin AS (
  SELECT id FROM admins WHERE email = 'kenyaniemmanuel@gmail.com' LIMIT 1
)
UPDATE admins 
SET manager_id = (SELECT id FROM top_admin)
WHERE role IN ('supervisor', 'admin') 
  AND email != 'kenyaniemmanuel@gmail.com';

UPDATE admins 
SET manager_id = NULL 
WHERE email = 'kenyaniemmanuel@gmail.com';

-- Verify
SELECT 
  a.id,
  a.email,
  a.role,
  a.manager_id,
  m.email as manager_email
FROM admins a
LEFT JOIN admins m ON a.manager_id = m.id
ORDER BY a.role, a.email;
