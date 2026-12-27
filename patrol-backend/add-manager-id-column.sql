-- Migration: Add manager_id column to admins table
-- Run this ONLY if check-prod-database.sql shows manager_id column is missing

-- Step 1: Add the column if it doesn't exist
ALTER TABLE admins 
ADD COLUMN IF NOT EXISTS manager_id INTEGER NULL;

-- Step 2: Set up the hierarchy (adjust IDs based on your actual admin IDs)
-- Get the super-admin/top admin ID first by running:
-- SELECT id, email, role FROM admins WHERE email = 'kenyaniemmanuel44@gmail.com';

-- Then update all supervisors to report to that admin
-- REPLACE '1' with the actual ID from the query above
UPDATE admins 
SET manager_id = 1 
WHERE role = 'supervisor' 
AND email IN ('hiltoppinyi@gmail.com', 'pilejack31@gmail.com');

-- Step 3: Verify the changes
SELECT id, email, role, manager_id 
FROM admins 
ORDER BY id;
