# Railway Database Cleanup Instructions

## Step 1: Connect to Railway Database

```bash
cd /home/emmanuel/Desktop/patrolscan
railway link  # Already done
railway connect Postgres
```

This will open a psql session connected to your production database.

## Step 2: Check for Failed Scans

Run this query to see if there are any failed scans linked to rounds:

```sql
-- Count failed scans
SELECT COUNT(*) as total_failed_scans
FROM scans
WHERE result = 'failed';

-- Count failed scans that are incorrectly linked to rounds
SELECT COUNT(*) as failed_scans_wrongly_linked
FROM scans s
INNER JOIN round_checkpoints rc ON rc.scan_id = s.id
WHERE s.result = 'failed';
```

## Step 3: View the Failed Scans (Before Cleanup)

```sql
SELECT 
  s.id,
  s.guard_id,
  s.checkpoint_id,
  s.result,
  s.failure_reason,
  s.scanned_at AT TIME ZONE 'Africa/Nairobi' as scanned_at_eat,
  rc.round_id
FROM scans s
INNER JOIN round_checkpoints rc ON rc.scan_id = s.id
WHERE s.result = 'failed'
ORDER BY s.scanned_at DESC
LIMIT 10;
```

## Step 4: Unlink Failed Scans (THE FIX)

```sql
BEGIN;

-- Unlink failed scans from rounds
UPDATE round_checkpoints rc
SET 
  scan_id = NULL,
  on_time = NULL,
  scanned_at = NULL
FROM scans s
WHERE rc.scan_id = s.id
  AND s.result = 'failed';

-- Verify: should return 0
SELECT COUNT(*) as failed_scans_still_linked
FROM scans s
INNER JOIN round_checkpoints rc ON rc.scan_id = s.id
WHERE s.result = 'failed';

-- If verification shows 0, commit:
COMMIT;

-- If anything looks wrong, rollback:
-- ROLLBACK;
```

## Step 5: Verify the Fix

```sql
-- Should return 0
SELECT COUNT(*) as failed_scans_linked
FROM scans s
INNER JOIN round_checkpoints rc ON rc.scan_id = s.id
WHERE s.result = 'failed';

-- Check a recent failed scan to confirm it's not linked
SELECT 
  s.id,
  s.result,
  s.failure_reason,
  s.scanned_at,
  CASE 
    WHEN EXISTS (SELECT 1 FROM round_checkpoints WHERE scan_id = s.id) 
    THEN 'LINKED (BAD)' 
    ELSE 'NOT LINKED (GOOD)' 
  END as status
FROM scans s
WHERE s.result = 'failed'
ORDER BY s.scanned_at DESC
LIMIT 5;
```

## Alternative: Run SQL File

If you prefer to run the entire script at once:

```bash
# From your local machine
cd /home/emmanuel/Desktop/patrolscan/patrol-backend

# Create a simple cleanup file
cat > cleanup-now.sql << 'EOF'
BEGIN;

UPDATE round_checkpoints rc
SET 
  scan_id = NULL,
  on_time = NULL,
  scanned_at = NULL
FROM scans s
WHERE rc.scan_id = s.id
  AND s.result = 'failed';

SELECT COUNT(*) as unlinked_count FROM scans s
WHERE s.result = 'failed' AND NOT EXISTS (
  SELECT 1 FROM round_checkpoints WHERE scan_id = s.id
);

COMMIT;
EOF

# Run it via Railway
railway run --service Postgres bash -c "psql \$DATABASE_PUBLIC_URL -f cleanup-now.sql"
```

## What This Does

1. **Finds all failed scans** (`result = 'failed'`)
2. **Finds their links** in `round_checkpoints` table (via `scan_id`)
3. **Removes the links** by setting `scan_id`, `on_time`, and `scanned_at` to NULL
4. **Verifies** that no failed scans are linked anymore

## Expected Results

**Before cleanup**:
- Failed scans linked to rounds: 1-10+ (depending on how many guards scanned out of range)
- Dashboard shows success notifications for failed scans
- Scan counts include failed scans

**After cleanup**:
- Failed scans linked to rounds: 0
- Dashboard only shows notifications for passed scans
- Scan counts only include passed scans
- Guard history still shows failed scans with "Failed" badge (preserved for audit)

## Important Notes

- ✅ Failed scans are **kept** in the `scans` table (audit trail)
- ✅ Only the **link** to `round_checkpoints` is removed
- ✅ Guards can still see their failed scans in history
- ✅ Failed scans won't trigger notifications going forward
- ✅ The fix in the code prevents new failed scans from being linked

## Restart Backend After Cleanup

After running the cleanup, restart your backend service to load the new code:

```bash
railway up --service patrol-backend
# Or via Railway dashboard: Deployments → Redeploy
```

This ensures the new logic (only link passed scans) is active.
