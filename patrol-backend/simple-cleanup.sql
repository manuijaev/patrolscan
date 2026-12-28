-- Simple cleanup: check for failed scans linked to rounds and unlink them
-- This uses snake_case column names which is what Sequelize creates

-- First, let's see what failed scans exist
SELECT 
  COUNT(*) as total_failed_scans
FROM scans
WHERE result = 'failed';

-- Check if any failed scans are linked to round_checkpoints
SELECT 
  COUNT(*) as failed_scans_linked
FROM scans s
WHERE s.result = 'failed'
  AND EXISTS (
    SELECT 1 FROM round_checkpoints rc 
    WHERE rc.scan_id = s.id
  );

-- Show the failed scans that are linked (for verification)
SELECT 
  s.id as scan_id,
  s.result,
  s.failure_reason,
  s.scanned_at
FROM scans s
WHERE s.result = 'failed'
  AND EXISTS (
    SELECT 1 FROM round_checkpoints rc 
    WHERE rc.scan_id = s.id
  )
ORDER BY s.scanned_at DESC
LIMIT 10;
