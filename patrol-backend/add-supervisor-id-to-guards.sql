-- Check current guards table structure
SELECT column_name, data_type, is_nullable
FROM information_schema.columns 
WHERE table_name = 'guards'
ORDER BY ordinal_position;

-- Add supervisor_id column if it doesn't exist
ALTER TABLE guards 
ADD COLUMN IF NOT EXISTS supervisor_id INTEGER NULL;

-- Assign all guards to supervisor ID 4 (hiltoppinyi@gmail.com)
UPDATE guards 
SET supervisor_id = 4 
WHERE supervisor_id IS NULL;

-- Verify the changes
SELECT id, name, email, supervisor_id 
FROM guards 
ORDER BY id;

-- Check summary
SELECT 
  CASE 
    WHEN supervisor_id IS NULL THEN 'No Supervisor'
    ELSE 'Has Supervisor (ID ' || supervisor_id || ')'
  END as status,
  COUNT(*) as count
FROM guards
GROUP BY supervisor_id;
