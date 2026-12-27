-- Query actual database schema for production data correction

-- 1. Check assignments table structure
SELECT column_name, data_type, is_nullable
FROM information_schema.columns
WHERE table_name = 'assignments'
ORDER BY ordinal_position;

-- 2. Check patrol_rounds table structure
SELECT column_name, data_type, is_nullable
FROM information_schema.columns
WHERE table_name = 'patrol_rounds'
ORDER BY ordinal_position;

-- 3. Check round_checkpoints table structure
SELECT column_name, data_type, is_nullable
FROM information_schema.columns
WHERE table_name = 'round_checkpoints'
ORDER BY ordinal_position;

-- 4. Check scans table structure
SELECT column_name, data_type, is_nullable
FROM information_schema.columns
WHERE table_name = 'scans'
ORDER BY ordinal_position;

-- 5. Show John Weru's assignment (ID 5) current state
SELECT 
  id,
  guard_id,
  starts_at,
  ends_at,
  status,
  mode,
  schedule_snapshot,
  created_at
FROM assignments
WHERE id = 5;

-- 6. Show rounds for assignment 5
SELECT 
  id,
  assignment_id,
  starts_at,
  ends_at,
  grace_minutes,
  status
FROM patrol_rounds
WHERE assignment_id = 5
ORDER BY starts_at;

-- 7. Show round_checkpoints with scan links
SELECT 
  rc.id,
  rc.round_id,
  rc.checkpoint_id,
  rc.scan_id,
  rc.on_time,
  rc.scanned_at,
  pr.starts_at as round_starts,
  pr.ends_at as round_ends
FROM round_checkpoints rc
JOIN patrol_rounds pr ON pr.id = rc.round_id
WHERE pr.assignment_id = 5
ORDER BY pr.starts_at, rc.checkpoint_id;

-- 8. Show relevant scans
-- Note: scans table may use camelCase column names
SELECT 
  id,
  "guardId",
  "checkpointId",
  "scannedAt",
  result,
  flag
FROM scans
WHERE "guardId" = 1
  AND "scannedAt" >= '2026-12-27 10:00:00'
  AND "scannedAt" <= '2026-12-27 12:00:00'
ORDER BY "scannedAt";
