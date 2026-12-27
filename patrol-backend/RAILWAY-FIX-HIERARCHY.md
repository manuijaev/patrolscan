# Fix Production Hierarchy - Railway Database

**Run these commands in Railway's PostgreSQL console**

## Step 1: Verify Current State

```sql
-- Check all admins and their current managers
SELECT 
  id, email, role, name, manager_id 
FROM admins 
ORDER BY role, email;
```

## Step 2: Get kenyaniemmanuel@gmail.com ID

```sql
-- Find the top admin's ID
SELECT id, email, role FROM admins WHERE email = 'kenyaniemmanuel@gmail.com';
```

**Note the ID** (let's say it's `1` for example)

## Step 3: Fix Hierarchy (All-in-One Command)

**Replace `1` with the actual ID from Step 2**

```sql
-- Update all supervisors and admins to report to kenyaniemmanuel@gmail.com
WITH top_admin AS (
  SELECT id FROM admins WHERE email = 'kenyaniemmanuel@gmail.com' LIMIT 1
)
UPDATE admins 
SET manager_id = (SELECT id FROM top_admin)
WHERE role IN ('supervisor', 'admin') 
  AND email != 'kenyaniemmanuel@gmail.com';

-- Ensure top admin has no manager
UPDATE admins 
SET manager_id = NULL 
WHERE email = 'kenyaniemmanuel@gmail.com';
```

## Step 4: Verify Fix

```sql
-- Check hierarchy is correct
SELECT 
  a.id,
  a.email,
  a.role,
  a.manager_id,
  m.email as manager_email
FROM admins a
LEFT JOIN admins m ON a.manager_id = m.id
ORDER BY a.role, a.email;
```

**Expected Result:**
- kenyaniemmanuel@gmail.com: `manager_id = NULL`
- hiltoppinyi@gmail.com: `manager_id = <kenyaniemmanuel's ID>`
- All other admins/supervisors: `manager_id = <kenyaniemmanuel's ID>`

## Step 5: Verify Guards Have Supervisors

```sql
-- Check guards are assigned
SELECT 
  g.id,
  g.name,
  g.supervisor_id,
  s.email as supervisor_email
FROM guards g
LEFT JOIN admins s ON g.supervisor_id = s.id
ORDER BY g.supervisor_id, g.name;
```

**If any guards have NULL supervisor_id, assign them:**

```sql
-- Assign unassigned guards to hiltoppinyi@gmail.com
UPDATE guards 
SET supervisor_id = (SELECT id FROM admins WHERE email = 'hiltoppinyi@gmail.com' LIMIT 1)
WHERE supervisor_id IS NULL;
```

## Alternative: Quick Fix (Copy & Paste)

**If kenyaniemmanuel@gmail.com has ID = 1:**

```sql
-- Set all supervisors and admins to report to admin ID 1
UPDATE admins SET manager_id = 1 WHERE role IN ('supervisor', 'admin') AND email != 'kenyaniemmanuel@gmail.com';
UPDATE admins SET manager_id = NULL WHERE email = 'kenyaniemmanuel@gmail.com';
```

**If kenyaniemmanuel@gmail.com has a different ID, replace `1` with the correct ID**

## How to Access Railway Database

1. Go to Railway dashboard: https://railway.app
2. Select your project
3. Click on PostgreSQL service
4. Go to "Data" tab
5. Use the Query console
6. Paste and run the SQL commands above

---

## After Running SQL

**Restart the backend service in Railway:**
1. Go to backend service in Railway
2. Click "Redeploy" button
3. Wait for deployment to complete

**Test the fix:**
1. Login as hiltoppinyi@gmail.com (supervisor)
2. Dashboard should load without 500 errors
3. Should see only guards assigned to this supervisor

---

## Troubleshooting

**Still getting 500 errors?**
- Check Railway logs for the actual error message
- Verify manager_id is set correctly with Step 4 query
- Make sure backend code is deployed (commit 4a37def or later)

**Supervisor sees no data?**
- Verify guards are assigned to supervisor with Step 5 query
- Assign guards to supervisor using the UPDATE query in Step 5

---

**Date**: December 27, 2026  
**Required Backend Commit**: 4a37def or later
