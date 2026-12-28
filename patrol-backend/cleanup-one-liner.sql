-- One-liner cleanup for Railway web console
-- Copy and paste this entire block into Railway's database query interface

BEGIN; UPDATE round_checkpoints rc SET scan_id = NULL, on_time = NULL, scanned_at = NULL FROM scans s WHERE rc.scan_id = s.id AND s.result = 'failed'; SELECT COUNT(*) as unlinked_failed_scans FROM scans WHERE result = 'failed' AND id NOT IN (SELECT scan_id FROM round_checkpoints WHERE scan_id IS NOT NULL); COMMIT;
