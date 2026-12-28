-- ============================================================================
-- CLEANUP: Unlink Failed Scans from Rounds
-- ============================================================================
-- Purpose: Remove links between failed scans and round_checkpoints
-- Background: Before the fix, failed scans were incorrectly linked to rounds,
--             causing them to count as successful. This script cleans up those
--             incorrect links.
--
-- SAFETY: Run on a database COPY first. Verify outputs before COMMIT.
-- ============================================================================

BEGIN;

-- ────────────────────────────────────────────────────────────────────────────
-- STEP 1: IDENTIFY AFFECTED SCANS
-- ────────────────────────────────────────────────────────────────────────────

-- Show failed scans that are currently linked to rounds
SELECT 
  'FAILED SCANS LINKED TO ROUNDS' as issue_type,
  s.id as scan_id,
  s."guardId",
  s."checkpointId",
  s.result,
  s."failureReason",
  s."scannedAt" AT TIME ZONE 'UTC' AT TIME ZONE 'Africa/Nairobi' as scanned_at_eat,
  rc."roundId",
  pr."assignmentId",
  pr.status as round_status
FROM scans s
INNER JOIN round_checkpoints rc ON rc."scan_id" = s.id
INNER JOIN patrol_rounds pr ON pr.id = rc."roundId"
WHERE s.result = 'failed'
ORDER BY s."scannedAt" DESC;

-- Count affected records
SELECT 
  'SUMMARY' as record_type,
  COUNT(*) as failed_scans_linked_to_rounds,
  COUNT(DISTINCT rc."roundId") as affected_rounds,
  COUNT(DISTINCT s."guardId") as affected_guards
FROM scans s
INNER JOIN round_checkpoints rc ON rc."scan_id" = s.id
WHERE s.result = 'failed';

-- ────────────────────────────────────────────────────────────────────────────
-- STEP 2: BACKUP BEFORE CHANGES
-- ────────────────────────────────────────────────────────────────────────────

-- Create backup table (optional - keep record of what we're changing)
CREATE TEMP TABLE failed_scan_links_backup AS
SELECT 
  rc.*,
  s.result as scan_result,
  s."failureReason" as scan_failure_reason
FROM round_checkpoints rc
INNER JOIN scans s ON s.id = rc."scan_id"
WHERE s.result = 'failed';

SELECT 
  'BACKUP CREATED' as status,
  COUNT(*) as records_backed_up
FROM failed_scan_links_backup;

-- ────────────────────────────────────────────────────────────────────────────
-- STEP 3: UNLINK FAILED SCANS FROM ROUNDS
-- ────────────────────────────────────────────────────────────────────────────

-- Update round_checkpoints: remove scanId for failed scans
UPDATE round_checkpoints rc
SET 
  "scan_id" = NULL,
  "on_time" = NULL,
  "scanned_at" = NULL
FROM scans s
WHERE rc."scan_id" = s.id
  AND s.result = 'failed';

-- Show update count
SELECT 
  'UNLINKED FAILED SCANS' as action,
  (SELECT COUNT(*) FROM failed_scan_links_backup) as records_updated;

-- ────────────────────────────────────────────────────────────────────────────
-- STEP 4: VERIFY CHANGES
-- ────────────────────────────────────────────────────────────────────────────

-- Check: No failed scans should be linked to rounds anymore
SELECT 
  'VERIFICATION' as check_type,
  COUNT(*) as failed_scans_still_linked
FROM scans s
INNER JOIN round_checkpoints rc ON rc."scan_id" = s.id
WHERE s.result = 'failed';

-- Expected result: 0 (zero failed scans linked)

-- Show affected rounds (these will need status recalculation)
SELECT DISTINCT
  'ROUNDS NEEDING STATUS UPDATE' as action_needed,
  rc."roundId",
  pr."assignmentId",
  pr.status as current_status,
  pr."startsAt" AT TIME ZONE 'UTC' AT TIME ZONE 'Africa/Nairobi' as starts_at_eat,
  pr."endsAt" AT TIME ZONE 'UTC' AT TIME ZONE 'Africa/Nairobi' as ends_at_eat
FROM failed_scan_links_backup rc
INNER JOIN patrol_rounds pr ON pr.id = rc."roundId"
ORDER BY pr."startsAt";

-- ────────────────────────────────────────────────────────────────────────────
-- STEP 5: RECALCULATE ROUND STATUSES
-- ────────────────────────────────────────────────────────────────────────────

-- For each affected round, recalculate status based on actual completion
-- This uses the same logic as updateRoundStatus() in rounds.js

WITH round_stats AS (
  SELECT 
    pr.id as round_id,
    pr.status as old_status,
    pr."endsAt",
    pr."graceMinutes",
    COUNT(rc."checkpoint_id") as total_checkpoints,
    COUNT(rc."scan_id") as scanned_checkpoints,
    COUNT(CASE WHEN rc."on_time" = false THEN 1 END) as late_scans,
    NOW() > (pr."endsAt" + (pr."graceMinutes" || ' minutes')::INTERVAL) as window_closed
  FROM patrol_rounds pr
  INNER JOIN round_checkpoints rc ON rc."roundId" = pr.id
  WHERE pr.id IN (SELECT DISTINCT "roundId" FROM failed_scan_links_backup)
  GROUP BY pr.id, pr.status, pr."endsAt", pr."graceMinutes"
)
SELECT 
  'ROUND STATUS RECALCULATION' as action,
  round_id,
  old_status,
  total_checkpoints,
  scanned_checkpoints,
  late_scans,
  window_closed,
  CASE
    WHEN scanned_checkpoints = total_checkpoints AND late_scans = 0 THEN 'completed'
    WHEN scanned_checkpoints = total_checkpoints AND late_scans > 0 THEN 'completed_late'
    WHEN window_closed AND scanned_checkpoints > 0 THEN 'partial'
    WHEN window_closed AND scanned_checkpoints = 0 THEN 'missed'
    ELSE 'pending'
  END as new_status
FROM round_stats;

-- Apply new statuses
UPDATE patrol_rounds pr
SET status = CASE
  WHEN stats.scanned_checkpoints = stats.total_checkpoints AND stats.late_scans = 0 THEN 'completed'
  WHEN stats.scanned_checkpoints = stats.total_checkpoints AND stats.late_scans > 0 THEN 'completed_late'
  WHEN stats.window_closed AND stats.scanned_checkpoints > 0 THEN 'partial'
  WHEN stats.window_closed AND stats.scanned_checkpoints = 0 THEN 'missed'
  ELSE 'pending'
END
FROM (
  SELECT 
    pr.id,
    COUNT(rc."checkpoint_id") as total_checkpoints,
    COUNT(rc."scan_id") as scanned_checkpoints,
    COUNT(CASE WHEN rc."on_time" = false THEN 1 END) as late_scans,
    NOW() > (pr."endsAt" + (pr."graceMinutes" || ' minutes')::INTERVAL) as window_closed
  FROM patrol_rounds pr
  INNER JOIN round_checkpoints rc ON rc."roundId" = pr.id
  WHERE pr.id IN (SELECT DISTINCT "roundId" FROM failed_scan_links_backup)
  GROUP BY pr.id, pr."endsAt", pr."graceMinutes"
) stats
WHERE pr.id = stats.id;

-- ────────────────────────────────────────────────────────────────────────────
-- STEP 6: FINAL VERIFICATION
-- ────────────────────────────────────────────────────────────────────────────

-- Show final state of affected rounds
SELECT 
  'FINAL STATE' as report_type,
  pr.id as round_id,
  pr."assignmentId",
  pr.status,
  COUNT(rc."checkpoint_id") as total_checkpoints,
  COUNT(rc."scan_id") as scanned_checkpoints,
  ROUND(100.0 * COUNT(rc."scan_id") / NULLIF(COUNT(rc."checkpoint_id"), 0), 1) as completion_percentage
FROM patrol_rounds pr
INNER JOIN round_checkpoints rc ON rc."roundId" = pr.id
WHERE pr.id IN (SELECT DISTINCT "roundId" FROM failed_scan_links_backup)
GROUP BY pr.id, pr."assignmentId", pr.status
ORDER BY pr.id;

-- Show backup table (for reference)
SELECT 
  'BACKUP TABLE' as info,
  COUNT(*) as records_in_backup
FROM failed_scan_links_backup;

-- ────────────────────────────────────────────────────────────────────────────
-- STEP 7: COMMIT OR ROLLBACK
-- ────────────────────────────────────────────────────────────────────────────

-- Review all SELECT outputs above.
-- If everything looks correct:
--   COMMIT;
-- If anything is wrong:
--   ROLLBACK;

-- DO NOT COMMIT YET - waiting for approval
ROLLBACK;

-- ============================================================================
-- EXECUTION CHECKLIST
-- ============================================================================
-- [ ] 1. Create full database backup
-- [ ] 2. Test on a database COPY first
-- [ ] 3. Verify STEP 1 output shows only failed scans
-- [ ] 4. Verify STEP 4 shows 0 failed scans still linked
-- [ ] 5. Verify STEP 5 status recalculations make sense
-- [ ] 6. Verify STEP 6 final state matches expectations
-- [ ] 7. Get approval from user
-- [ ] 8. Run on production with COMMIT
-- [ ] 9. Monitor dashboard notifications (should not include failed scans)
-- [ ] 10. Verify guard dashboards show correct scan counts
-- ============================================================================

-- ============================================================================
-- POST-CLEANUP QUERIES (run after COMMIT to verify)
-- ============================================================================

-- Verify: No failed scans linked to rounds
-- SELECT COUNT(*) FROM scans s
-- INNER JOIN round_checkpoints rc ON rc."scanId" = s.id
-- WHERE s.result = 'failed';
-- Expected: 0

-- Verify: Dashboard notifications don't include failed scans
-- (Check in application or run dashboard query)

-- Verify: Scan counts only include passed scans
-- SELECT "guardId", COUNT(*) as passed_scans_today
-- FROM scans
-- WHERE result != 'failed'
--   AND "isAlert" != true
--   AND "scannedAt" >= CURRENT_DATE
-- GROUP BY "guardId"
-- ORDER BY "guardId";
