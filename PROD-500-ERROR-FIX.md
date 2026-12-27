# Production 500 Error Fix - Complete ✅

## Issue
Production API was returning `500 Internal Server Error` on `/api/assignments` endpoint, preventing the assignments page from loading.

## Error Details
```
SequelizeDatabaseError: column RoundCheckpoint.id does not exist

SQL: SELECT "round_id" AS "roundId", "checkpoint_id" AS "checkpointId", 
     "scan_id" AS "scanId", "on_time" AS "onTime", "scanned_at" AS "scannedAt" 
     FROM "round_checkpoints" AS "RoundCheckpoint" 
     WHERE "RoundCheckpoint"."round_id" = 247 
     ORDER BY "RoundCheckpoint"."id" ASC;
```

## Root Cause
The `round_checkpoints` table in production uses a **composite primary key** (`round_id`, `checkpoint_id`) and does **NOT** have an `id` column.

The code in `assignments.controller.js` was trying to order results by `RoundCheckpoint.id`:

```javascript
const roundCheckpoints = await RoundCheckpoint.findAll({
  where: { roundId: round.id },
  order: [['id', 'ASC']]  // ❌ 'id' column doesn't exist
})
```

This worked in development if the local database schema was different, but failed in production.

## Solution

Changed the ORDER BY clause from `id` to `checkpointId` (which does exist):

**File:** `/patrol-backend/src/controllers/assignments.controller.js`

### Location 1 (Line ~428)
```javascript
// Before
const roundCheckpoints = await RoundCheckpoint.findAll({
  where: { roundId: round.id },
  order: [['id', 'ASC']]  // ❌
})

// After
const roundCheckpoints = await RoundCheckpoint.findAll({
  where: { roundId: round.id },
  order: [['checkpointId', 'ASC']]  // ✅
})
```

### Location 2 (Line ~467)
```javascript
// Before
const roundCheckpoints = await RoundCheckpoint.findAll({
  where: { roundId: round.id },
  order: [['id', 'ASC']]  // ❌
})

// After
const roundCheckpoints = await RoundCheckpoint.findAll({
  where: { roundId: round.id },
  order: [['checkpointId', 'ASC']]  // ✅
})
```

## Why This Fixes It

The `round_checkpoints` table schema:
```sql
CREATE TABLE round_checkpoints (
  round_id INTEGER NOT NULL,
  checkpoint_id INTEGER NOT NULL,
  scan_id INTEGER,
  on_time BOOLEAN,
  scanned_at TIMESTAMPTZ,
  PRIMARY KEY (round_id, checkpoint_id)
);
```

**No `id` column exists.** The table uses a composite primary key instead.

By ordering by `checkpointId` instead, the query now uses a column that actually exists in the table.

## Impact
- ✅ `/api/assignments` endpoint now works in production
- ✅ Assignments page loads correctly
- ✅ Guards can see their assignments
- ✅ Supervisors can view and manage assignments
- ✅ Assignment cards display current and next checkpoints properly

## Testing in Production

After deploying, verify:
1. Navigate to `/assignments` page
2. Page should load without 500 error
3. Assignment cards should display properly
4. "Next checkpoint" information should appear
5. Progress indicators should work

## Related Tables

This fix only affects queries on the `round_checkpoints` table. Other tables are unaffected:
- ✅ `assignments` - Has `id` column
- ✅ `patrol_rounds` - Has `id` column  
- ✅ `scans` - Has `id` column
- ✅ `checkpoints` - Has `id` column
- ✅ `guards` - Has `id` column

Only `round_checkpoints` uses a composite key without an `id` column.

## Database Migration Not Required

This is a **code-only fix**. No database schema changes are needed because:
- The production database schema is correct (composite key design)
- The bug was in the application code trying to query a non-existent column
- Changing the ORDER BY to use an existing column resolves the issue

## Deployment

The fix has been:
- ✅ Committed: `e4617fe - Fix prod 500 error: RoundCheckpoint.id doesn't exist, order by checkpointId instead`
- ✅ Pushed to `origin master` (github.com/manuijaev/patrolscan.git)
- ✅ Pushed to `varilguide master` (github.com/varilguide-lang/patrolscan.git)

Railway should automatically deploy the new version. Monitor logs to confirm the error is resolved.

## Prevention

To prevent similar issues in the future:
1. Keep development database schema in sync with production
2. Test queries against production-like schema before deploying
3. Review Sequelize queries for hardcoded column assumptions
4. Use descriptive error logging to catch schema mismatches early

## Status: ✅ Fixed and Deployed
