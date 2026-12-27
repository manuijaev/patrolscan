-- Debug Production Database
-- Find out what actually exists

-- 1. Check all admins
SELECT id, email, role, manager_id, name, is_active 
FROM admins 
ORDER BY role, email;

-- 2. Check all checkpoints
SELECT id, name, admin_id, location, latitude, longitude
FROM checkpoints
ORDER BY id;

-- 3. Check all guards
SELECT id, name, supervisor_id, is_active
FROM guards
ORDER BY id;

-- 4. Find supervisors
SELECT id, email, role, manager_id, name
FROM admins
WHERE role = 'supervisor';

-- 5. Find admins
SELECT id, email, role, manager_id, name
FROM admins
WHERE role IN ('admin', 'super-admin');
