-- Fix Checkpoint Ownership
-- Set all checkpoints to belong to the top admin (kenyaniemmanuel@gmail.com)

WITH top_admin AS (
  SELECT id FROM admins WHERE email = 'kenyaniemmanuel@gmail.com' LIMIT 1
)
UPDATE checkpoints 
SET admin_id = (SELECT id FROM top_admin);

-- Verify
SELECT 
  c.id,
  c.name,
  c.admin_id,
  a.email as admin_email
FROM checkpoints c
LEFT JOIN admins a ON c.admin_id = a.id
ORDER BY c.id;
