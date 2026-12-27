# Assignment Overlap Error - Fixed

## Problem
You were seeing the error: **"Overlapping with assignment from 12/27/2026, 7:44:00 AM"** when trying to create a new assignment, even though you thought there was no assignment for that guard.

## Root Cause
There **IS** an active assignment for that guard:
- **Guard**: john higgins (ID: 5)
- **Assignment ID**: 72
- **Time**: 7:44 AM - 7:44 PM (12-hour shift)
- **Status**: in_progress
- **Current time**: 11:16 AM

The guard is currently 3.5 hours into their shift, so the overlap detection is working correctly - you cannot create overlapping assignments.

## What Was Fixed

### 1. **Backend 500 Error** ✅
- **Issue**: Guard model had incorrect field mapping (`supervisor_id` → `supervisorId`)
- **Fix**: Removed the incorrect field mapping since the database uses camelCase `supervisorId`
- **File**: `patrol-backend/src/db/models/Guard.js`

### 2. **Better Error Messages** ✅
- **Before**: "Overlapping with assignment from 12/27/2026, 7:44:00 AM"
- **After**: "This guard already has an active assignment (Dec 27, 7:44 AM - 7:44 PM). Cancel or edit that assignment first."
- **Files**: 
  - `src/components/assignments/CreateAssignmentModal.jsx`
  - `src/components/assignments/EditAssignmentPanel.jsx`

## What To Do

### To Create a New Assignment for This Guard:

**Option 1: Cancel the existing assignment**
1. Go to **Assignments** page
2. Find the assignment starting at 7:44 AM for john higgins
3. Click **Cancel** on that assignment
4. Create your new assignment

**Option 2: Edit the existing assignment**
1. Go to **Assignments** page  
2. Find the assignment for john higgins
3. Click **Edit**
4. Change the times, checkpoints, or notes as needed

**Option 3: Wait for it to end**
- The current assignment ends at 7:44 PM today
- After that, you can create a new assignment

**Option 4: Use a different guard**
- Create the assignment for a different guard who doesn't have an active assignment

## Technical Details

### Database Query
```sql
SELECT id, guard_id, starts_at, ends_at, status 
FROM assignments 
WHERE guard_id = 5 
  AND status != 'cancelled'
ORDER BY starts_at DESC;

-- Result:
-- id: 72
-- guard_id: 5
-- starts_at: 2026-12-27 07:44:00+03
-- ends_at: 2026-12-27 19:44:00+03
-- status: in_progress
```

### Overlap Logic
The system prevents overlapping assignments to ensure:
1. A guard can only be in one place at a time
2. Scans are properly attributed to the correct assignment
3. Reports and analytics are accurate

## Branch
- **Branch**: `feature/guard-simplification`
- **Commits**: 
  - `a1e8e57` - Fix database model mismatch and improve overlap error messages
- **Status**: Pushed to remote

## Testing
1. Try to create an assignment with overlapping times → see the improved error message
2. The error now shows readable times and suggests what to do
3. Backend is running without 500 errors

---

**Summary**: The overlap detection is working correctly. The guard has an active assignment, so you need to cancel/edit that one first or choose a different guard.
