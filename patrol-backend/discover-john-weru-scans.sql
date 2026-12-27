-- ============================================================================
-- DISCOVERY: Find John Weru's actual scan data in production
-- ============================================================================
-- Purpose: Identify what scan records exist before attempting corrections
-- ============================================================================

BEGIN;

-- ────────────────────────────────────────────────────────────────────────────
-- STEP 1: Find John Weru's guard ID
-- ────────────────────────────────────────────────────────────────────────────

SELECT 
  'GUARDS' as record_type,
  id as guard_id,
  name,
  pin,
  "isActive"
FROM guards
WHERE LOWER(name) LIKE '%john%' OR LOWER(name) LIKE '%weru%'
ORDER BY id;

-- ────────────────────────────────────────────────────────────────────────────
-- STEP 2: Find assignments for John Weru on 27 Dec 2026
-- ────────────────────────────────────────────────────────────────────────────

-- Search by date range around 27 Dec 2026
SELECT 
  'ASSIGNMENTS' as record_type,
  a.id as assignment_id,
  a.guard_id,
  g.name as guard_name,
  a.starts_at AT TIME ZONE 'UTC' AT TIME ZONE 'Africa/Nairobi' as starts_eat,
  a.ends_at AT TIME ZONE 'UTC' AT TIME ZONE 'Africa/Nairobi' as ends_eat,
  a.status,
  a.mode
FROM assignments a
JOIN guards g ON g.id = a.guard_id
WHERE a.starts_at >= '2026-12-27 00:00:00'::timestamptz
  AND a.starts_at < '2026-12-28 00:00:00'::timestamptz
  AND LOWER(g.name) LIKE '%john%'
ORDER BY a.starts_at;

-- ────────────────────────────────────────────────────────────────────────────
-- STEP 3: Find all scans for those assignments (by guard + date)
-- ────────────────────────────────────────────────────────────────────────────

-- Show all scans by any guard named John on 27 Dec 2026
SELECT 
  'SCANS' as record_type,
  s.id as scan_id,
  s."guardId",
  g.name as guard_name,
  s."scannedAt" AT TIME ZONE 'UTC' AT TIME ZONE 'Africa/Nairobi' as scanned_eat,
  s."checkpointId",
  s.result,
  s.flag
FROM scans s
JOIN guards g ON g.id = s."guardId"
WHERE LOWER(g.name) LIKE '%john%'
  AND s."scannedAt" >= '2026-12-27 00:00:00'::timestamptz
  AND s."scannedAt" < '2026-12-28 00:00:00'::timestamptz
ORDER BY s."scannedAt";

-- ────────────────────────────────────────────────────────────────────────────
-- STEP 4: Show rounds for the assignment (if we found it)
-- ────────────────────────────────────────────────────────────────────────────

-- This will show rounds if assignment exists
-- Replace 'ASSIGNMENT_ID_HERE' with actual ID from STEP 2
SELECT 
  'ROUNDS' as record_type,
  pr.id as round_id,
  pr.assignment_id,
  pr.starts_at AT TIME ZONE 'UTC' AT TIME ZONE 'Africa/Nairobi' as starts_eat,
  pr.ends_at AT TIME ZONE 'UTC' AT TIME ZONE 'Africa/Nairobi' as ends_eat,
  pr.grace_minutes,
  pr.status
FROM patrol_rounds pr
WHERE pr.assignment_id IN (
  SELECT a.id 
  FROM assignments a
  JOIN guards g ON g.id = a.guard_id
  WHERE a.starts_at >= '2026-12-27 00:00:00'::timestamptz
    AND a.starts_at < '2026-12-28 00:00:00'::timestamptz
    AND LOWER(g.name) LIKE '%john%'
)
ORDER BY pr.starts_at;

-- ────────────────────────────────────────────────────────────────────────────
-- STEP 5: Show round_checkpoints with their current scan links
-- ────────────────────────────────────────────────────────────────────────────

SELECT 
  'ROUND_CHECKPOINTS' as record_type,
  rc.round_id,
  pr.starts_at AT TIME ZONE 'UTC' AT TIME ZONE 'Africa/Nairobi' as round_starts_eat,
  pr.ends_at AT TIME ZONE 'UTC' AT TIME ZONE 'Africa/Nairobi' as round_ends_eat,
  rc.checkpoint_id,
  rc.scan_id,
  rc.on_time,
  rc.scanned_at AT TIME ZONE 'UTC' AT TIME ZONE 'Africa/Nairobi' as scanned_eat
FROM round_checkpoints rc
JOIN patrol_rounds pr ON pr.id = rc.round_id
WHERE pr.assignment_id IN (
  SELECT a.id 
  FROM assignments a
  JOIN guards g ON g.id = a.guard_id
  WHERE a.starts_at >= '2026-12-27 00:00:00'::timestamptz
    AND a.starts_at < '2026-12-28 00:00:00'::timestamptz
    AND LOWER(g.name) LIKE '%john%'
)
ORDER BY pr.starts_at, rc.checkpoint_id;

-- ────────────────────────────────────────────────────────────────────────────
-- STEP 6: Check actual scans table schema
-- ────────────────────────────────────────────────────────────────────────────

SELECT 
  column_name,
  data_type,
  is_nullable
FROM information_schema.columns
WHERE table_name = 'scans'
ORDER BY ordinal_position;

ROLLBACK;

-- ============================================================================
-- NEXT STEPS
-- ============================================================================
-- 1. Run this discovery query on production
-- 2. Note the actual assignment_id, guard_id, and scan IDs
-- 3. Update fix-john-weru-slot-data.sql with the real IDs
-- 4. Verify the issue still exists (scan linked to wrong round)
-- 5. If issue exists, run the corrected fix script
-- ============================================================================
