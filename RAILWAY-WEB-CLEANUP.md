# Railway Web Dashboard Cleanup Instructions

Since `railway connect` is not working via CLI, use Railway's web interface instead.

## Step 1: Open Railway Dashboard

1. Go to https://railway.app
2. Login to your account
3. Navigate to your project: **intelligent-inspiration**
4. Click on the **Postgres** service
5. Click on the **Data** tab (or **Query** tab if available)

## Step 2: Run the Cleanup Query

Copy this entire SQL block and paste it into the query editor:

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

-- Verify: should show how many failed scans were unlinked
SELECT 
  COUNT(*) as total_failed_scans,
  COUNT(CASE WHEN id NOT IN (SELECT scan_id FROM round_checkpoints WHERE scan_id IS NOT NULL) THEN 1 END) as unlinked,
  COUNT(CASE WHEN id IN (SELECT scan_id FROM round_checkpoints WHERE scan_id IS NOT NULL) THEN 1 END) as still_linked
FROM scans
WHERE result = 'failed';

COMMIT;
```

## Step 3: Verify Results

After running the query, you should see:
- `total_failed_scans`: Number of failed scans in database (1-10+)
- `unlinked`: Should equal total_failed_scans (all failed scans are now unlinked)
- `still_linked`: Should be 0

## Step 4: Restart Backend Service

After cleanup, restart your backend to load the new code:

1. In Railway dashboard, go to your **patrol-backend** service
2. Click **Deployments**
3. Click **Redeploy** on the latest deployment

OR via CLI:
```bash
cd /home/emmanuel/Desktop/patrolscan
railway up --service patrol-backend
```

---

## Alternative: Use Railway Shell (If Available)

If Railway provides a shell/terminal feature:

1. Open Railway dashboard
2. Navigate to Postgres service
3. Look for "Shell", "Terminal", or "Connect" button
4. Once in the shell, run:

```bash
psql $DATABASE_URL
```

Then paste the SQL from Step 2 above.

---

## What to Expect After Cleanup

✅ **Immediate effects**:
- Failed scans no longer linked to any rounds
- Dashboard notifications will only show passed scans
- Scan counts only include passed scans

✅ **Preserved**:
- Failed scans still in database (audit trail)
- Guard history shows failed scans with "Failed" badge
- Failure reasons preserved

✅ **Going forward** (after backend restart):
- New failed scans won't be linked to rounds
- Only passed scans count toward completion
- Guards see proper error messages

---

## Troubleshooting

### If you can't find the Query/Data tab:

Try using a database GUI tool:
1. Download **TablePlus** or **DBeaver**
2. Get database credentials from Railway:
   ```bash
   railway variables | grep PG
   ```
3. Create new connection with public host (might need to enable public networking in Railway)

### If still stuck:

The database cleanup is optional - the code fix is already deployed. The backend will:
- ✅ Prevent new failed scans from being linked (fix is in code)
- ❌ Old failed scans will stay linked until cleanup runs

You can run the cleanup later when Railway CLI works properly.

---

## Minimal One-Liner (For Quick Cleanup)

If you just want to run a single command without verification:

```sql
UPDATE round_checkpoints rc SET scan_id = NULL, on_time = NULL, scanned_at = NULL FROM scans s WHERE rc.scan_id = s.id AND s.result = 'failed';
```

This removes the links without any checks. Use only if you're confident!
