-- ============================================================================
-- PRODUCTION DATA CORRECTION: John Weru 14:22 Scan Mislink
-- ============================================================================
-- Issue: scan-1798370557386 (14:22 EAT) went to round 248 instead of round 249
-- Root cause: scan matcher sorted by earliest endsAt, allowed filled slot overwrite
-- 
-- SAFETY: Run on a database COPY first. Verify SELECT outputs before UPDATE.
-- ============================================================================

BEGIN;

-- ────────────────────────────────────────────────────────────────────────────
-- STEP 1: VERIFY CURRENT STATE
-- ────────────────────────────────────────────────────────────────────────────

-- Show assignment 5 (John Weru, 13:31-14:31 EAT on 27 Dec 2026)
SELECT 
  'ASSIGNMENT' as record_type,
  id,
  guard_id,
  starts_at AT TIME ZONE 'UTC' AT TIME ZONE 'Africa/Nairobi' as starts_at_eat,
  ends_at AT TIME ZONE 'UTC' AT TIME ZONE 'Africa/Nairobi' as ends_at_eat,
  status,
  mode
FROM assignments
WHERE id = 5;

-- Show rounds for assignment 5
SELECT 
  'ROUND' as record_type,
  id as round_id,
  starts_at AT TIME ZONE 'UTC' AT TIME ZONE 'Africa/Nairobi' as starts_eat,
  ends_at AT TIME ZONE 'UTC' AT TIME ZONE 'Africa/Nairobi' as ends_eat,
  grace_minutes,
  status
FROM patrol_rounds
WHERE assignment_id = 5
ORDER BY starts_at;

-- Show round_checkpoints with their current scan links
SELECT 
  'ROUND_CHECKPOINT' as record_type,
  rc.round_id,
  pr.starts_at AT TIME ZONE 'UTC' AT TIME ZONE 'Africa/Nairobi' as round_starts_eat,
  pr.ends_at AT TIME ZONE 'UTC' AT TIME ZONE 'Africa/Nairobi' as round_ends_eat,
  rc.checkpoint_id,
  rc.scan_id,
  rc.on_time
FROM round_checkpoints rc
JOIN patrol_rounds pr ON pr.id = rc.round_id
WHERE pr.assignment_id = 5
ORDER BY pr.starts_at, rc.checkpoint_id;

-- Show the three scans
-- Note: The scans table uses camelCase column names, not snake_case
SELECT 
  'SCAN' as record_type,
  id as scan_id,
  "scannedAt" AT TIME ZONE 'UTC' AT TIME ZONE 'Africa/Nairobi' as scanned_at_eat,
  "checkpointId",
  result,
  flag
FROM scans
WHERE id IN (
  'scan-1798368611313-kes664yao',  -- 13:50 EAT (round 247)
  'scan-1798370557386-0ifdd2ek5'   -- 14:22 EAT (currently in round 248, should be 249)
)
ORDER BY "scannedAt";

-- ────────────────────────────────────────────────────────────────────────────
-- STEP 2: IDENTIFY AFFECTED RECORDS
-- ────────────────────────────────────────────────────────────────────────────

-- Round 248 (11:00-11:15 UTC = 14:00-14:15 EAT)
-- Currently linked to: scan-1798370557386-0ifdd2ek5 (14:22 EAT - WRONG, this is too late)
-- Analysis: There is NO 14:02 scan in the database. Round 248 should have NO scan (missed).

-- Round 249 (11:15-11:30 UTC = 14:15-14:30 EAT)
-- Currently: no scan (empty - WRONG)
-- Should be linked to: scan-1798370557386-0ifdd2ek5 (14:22 EAT - this fits in 249's grace window)

SELECT 
  'BEFORE CORRECTION' as stage,
  pr.id as round_id,
  pr.starts_at AT TIME ZONE 'UTC' AT TIME ZONE 'Africa/Nairobi' as round_start_eat,
  pr.ends_at AT TIME ZONE 'UTC' AT TIME ZONE 'Africa/Nairobi' as round_end_eat,
  pr.status as round_status,
  rc.scan_id as current_scan,
  rc.on_time as current_on_time
FROM patrol_rounds pr
LEFT JOIN round_checkpoints rc ON rc.round_id = pr.id
WHERE pr.id IN (248, 249)
ORDER BY pr.id;

-- ────────────────────────────────────────────────────────────────────────────
-- STEP 3: DATA CORRECTION
-- ────────────────────────────────────────────────────────────────────────────

-- 3a. Remove the 14:22 scan from round 248 (it doesn't belong there)
UPDATE round_checkpoints
SET 
  scan_id = NULL,
  on_time = NULL,
  scanned_at = NULL
WHERE round_id = 248
  AND checkpoint_id = 'cp-1798346831091-u7sqie53w';  -- Gate f

-- 3b. Update round 248 status to missed (no scan received)
UPDATE patrol_rounds
SET status = 'missed'
WHERE id = 248;

-- 3c. Link round 249 to the 14:22 scan (this is where it belongs)
UPDATE round_checkpoints
SET 
  scan_id = 'scan-1798370557386-0ifdd2ek5',
  on_time = false,  -- scanned after 11:15-11:30 window, but within 11:40 grace
  scanned_at = (SELECT "scannedAt" FROM scans WHERE id = 'scan-1798370557386-0ifdd2ek5')
WHERE round_id = 249
  AND checkpoint_id = 'cp-1798346831091-u7sqie53w';  -- Gate f

-- 3d. Update round 249 status to completed_late
UPDATE patrol_rounds
SET status = 'completed_late'
WHERE id = 249;

-- ────────────────────────────────────────────────────────────────────────────
-- STEP 4: VERIFY CORRECTION
-- ────────────────────────────────────────────────────────────────────────────

SELECT 
  'AFTER CORRECTION' as stage,
  pr.id as round_id,
  pr.starts_at AT TIME ZONE 'UTC' AT TIME ZONE 'Africa/Nairobi' as round_start_eat,
  pr.ends_at AT TIME ZONE 'UTC' AT TIME ZONE 'Africa/Nairobi' as round_end_eat,
  pr.status as round_status,
  rc.scan_id as corrected_scan,
  rc.on_time as corrected_on_time
FROM patrol_rounds pr
LEFT JOIN round_checkpoints rc ON rc.round_id = pr.id
WHERE pr.id IN (248, 249)
ORDER BY pr.id;

-- Show updated assignment progress
-- Expected: 2 done (247, 249), 2 missed (248, 250)
SELECT 
  'ASSIGNMENT PROGRESS' as record_type,
  COUNT(*) FILTER (WHERE status IN ('completed', 'completed_late')) as done_count,
  COUNT(*) FILTER (WHERE status = 'missed') as missed_count,
  COUNT(*) as total_rounds
FROM patrol_rounds
WHERE assignment_id = 5
  AND status != 'cancelled';

-- ────────────────────────────────────────────────────────────────────────────
-- STEP 5: COMMIT OR ROLLBACK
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
-- [ ] 3. Verify all SELECT outputs show expected state
-- [ ] 4. Run query-schema.sql to confirm column names
-- [ ] 5. Get user approval
-- [ ] 6. Run on production with COMMIT
-- [ ] 7. Verify frontend shows corrected data
-- ============================================================================
