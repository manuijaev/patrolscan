-- Analysis Queries for Checkpoint & Mode Issues
-- Run these to see actual impact before fixing
-- Date: December 27, 2026

-- =============================================================================
-- ISSUE 1: Cross-Branch Checkpoint Scans
-- =============================================================================

-- Query 1A: Find scans where guard and checkpoint are from different branches
SELECT 
  COUNT(*) as cross_branch_scans,
  COUNT(DISTINCT g.id) as affected_guards,
  COUNT(DISTINCT c.id) as affected_checkpoints
FROM scans s
JOIN guards g ON g.id = s.guard_id
JOIN checkpoints c ON c.id = s.checkpoint_id
WHERE g.admin_id != c.admin_id;

-- Query 1B: Details of cross-branch scans
SELECT 
  s.id as scan_id,
  g.id as guard_id,
  g.name as guard_name,
  g.admin_id as guard_branch,
  c.id as checkpoint_id,
  c.name as checkpoint_name,
  c.admin_id as checkpoint_branch,
  s.scanned_at,
  s.result
FROM scans s
JOIN guards g ON g.id = s.guard_id
JOIN checkpoints c ON c.id = s.checkpoint_id
WHERE g.admin_id != c.admin_id
ORDER BY s.scanned_at DESC
LIMIT 20;

-- Query 1C: Check if any guards have cross-branch checkpoint assignments
SELECT 
  g.id as guard_id,
  g.name as guard_name,
  g.admin_id as guard_branch,
  g.assigned_checkpoints,
  COUNT(*) as cross_branch_assignments
FROM guards g
JOIN checkpoints c ON c.id = ANY(g.assigned_checkpoints)
WHERE g.admin_id != c.admin_id
GROUP BY g.id, g.name, g.admin_id, g.assigned_checkpoints;

-- =============================================================================
-- ISSUE 2: FREE Mode Problems
-- =============================================================================

-- Query 2A: Count FREE assignments with "Late" labels
SELECT 
  COUNT(DISTINCT s.id) as late_scans,
  COUNT(DISTINCT a.id) as affected_assignments,
  COUNT(DISTINCT a.guard_id) as affected_guards,
  COUNT(DISTINCT pr.id) as affected_rounds
FROM assignments a
JOIN patrol_rounds pr ON pr.assignment_id = a.id
JOIN round_checkpoints rc ON rc.round_id = pr.id
LEFT JOIN scans s ON s.id = rc.scan_id
WHERE a.mode = 'FREE'
  AND (rc.on_time = false OR pr.status IN ('partial', 'missed', 'completed_late'));

-- Query 2B: Details of FREE assignments with wrong status
SELECT 
  a.id as assignment_id,
  g.name as guard_name,
  a.mode,
  a.status as assignment_status,
  a.starts_at,
  a.ends_at,
  pr.id as round_id,
  pr.status as round_status,
  COUNT(rc.id) as total_checkpoints,
  COUNT(rc.scan_id) as scanned_checkpoints,
  COUNT(CASE WHEN rc.on_time = false THEN 1 END) as late_scans
FROM assignments a
JOIN guards g ON g.id = a.guard_id
JOIN patrol_rounds pr ON pr.assignment_id = a.id
JOIN round_checkpoints rc ON rc.round_id = pr.id
WHERE a.mode = 'FREE'
GROUP BY a.id, g.name, a.mode, a.status, a.starts_at, a.ends_at, pr.id, pr.status
HAVING COUNT(CASE WHEN rc.on_time = false THEN 1 END) > 0
   OR pr.status IN ('partial', 'missed', 'completed_late')
ORDER BY a.starts_at DESC;

-- Query 2C: FREE mode round statistics
SELECT 
  pr.status as round_status,
  COUNT(*) as round_count,
  COUNT(DISTINCT pr.assignment_id) as assignment_count
FROM patrol_rounds pr
JOIN assignments a ON a.id = pr.assignment_id
WHERE a.mode = 'FREE'
GROUP BY pr.status
ORDER BY round_count DESC;

-- Query 2D: FREE mode vs SCHEDULED mode comparison
SELECT 
  mode,
  COUNT(*) as total_assignments,
  COUNT(CASE WHEN status = 'upcoming' THEN 1 END) as upcoming,
  COUNT(CASE WHEN status = 'in_progress' THEN 1 END) as in_progress,
  COUNT(CASE WHEN status = 'completed' THEN 1 END) as completed,
  COUNT(CASE WHEN status = 'partial' THEN 1 END) as partial,
  COUNT(CASE WHEN status = 'missed' THEN 1 END) as missed,
  COUNT(CASE WHEN status = 'cancelled' THEN 1 END) as cancelled
FROM assignments
GROUP BY mode;

-- =============================================================================
-- ISSUE 3: Assignment Checkpoint Ordering
-- =============================================================================

-- Query 3A: Check if assignment_checkpoints have any ordering
SELECT 
  table_name,
  column_name,
  data_type
FROM information_schema.columns
WHERE table_name = 'assignment_checkpoints'
  AND column_name LIKE '%order%';

-- Query 3B: Sample assignment checkpoints (to see current order)
SELECT 
  ac.assignment_id,
  ac.checkpoint_id,
  c.name as checkpoint_name,
  ac.created_at
FROM assignment_checkpoints ac
JOIN checkpoints c ON c.id = ac.checkpoint_id
WHERE ac.assignment_id IN (
  SELECT id FROM assignments WHERE mode = 'SCHEDULED' AND status = 'in_progress' LIMIT 1
)
ORDER BY ac.checkpoint_id;

-- =============================================================================
-- GENERAL STATISTICS
-- =============================================================================

-- Query 4A: Overall system statistics
SELECT 
  'Total Assignments' as metric,
  COUNT(*) as count
FROM assignments
UNION ALL
SELECT 'Total Guards', COUNT(*) FROM guards WHERE is_active = true
UNION ALL
SELECT 'Total Checkpoints', COUNT(*) FROM checkpoints
UNION ALL
SELECT 'Total Scans', COUNT(*) FROM scans WHERE is_alert != true
UNION ALL
SELECT 'Total Rounds', COUNT(*) FROM patrol_rounds
UNION ALL
SELECT 'Total Branches', COUNT(DISTINCT admin_id) FROM admins;

-- Query 4B: Assignment mode distribution over time
SELECT 
  DATE(created_at) as date,
  mode,
  COUNT(*) as assignments_created
FROM assignments
WHERE created_at >= CURRENT_DATE - INTERVAL '30 days'
GROUP BY DATE(created_at), mode
ORDER BY date DESC, mode;

-- Query 4C: Scan success rate by mode
SELECT 
  a.mode,
  COUNT(*) as total_scans,
  COUNT(CASE WHEN s.result = 'passed' THEN 1 END) as passed_scans,
  COUNT(CASE WHEN s.result = 'failed' THEN 1 END) as failed_scans,
  ROUND(100.0 * COUNT(CASE WHEN s.result = 'passed' THEN 1 END) / COUNT(*), 2) as success_rate
FROM scans s
JOIN round_checkpoints rc ON rc.scan_id = s.id
JOIN patrol_rounds pr ON pr.id = rc.round_id
JOIN assignments a ON a.id = pr.assignment_id
WHERE s.is_alert != true
GROUP BY a.mode;

-- =============================================================================
-- DATA QUALITY CHECKS
-- =============================================================================

-- Query 5A: Orphaned scans (not linked to any round or assignment)
SELECT 
  COUNT(*) as orphaned_scans,
  COUNT(DISTINCT guard_id) as affected_guards
FROM scans s
WHERE s.id NOT IN (SELECT scan_id FROM round_checkpoints WHERE scan_id IS NOT NULL)
  AND s.is_alert != true;

-- Query 5B: Rounds without checkpoints
SELECT 
  pr.id as round_id,
  pr.assignment_id,
  pr.status,
  pr.starts_at,
  pr.ends_at,
  COUNT(rc.id) as checkpoint_count
FROM patrol_rounds pr
LEFT JOIN round_checkpoints rc ON rc.round_id = pr.id
GROUP BY pr.id, pr.assignment_id, pr.status, pr.starts_at, pr.ends_at
HAVING COUNT(rc.id) = 0;

-- Query 5C: Duplicate scans (same guard, checkpoint, within 1 minute)
SELECT 
  s1.guard_id,
  g.name as guard_name,
  s1.checkpoint_id,
  c.name as checkpoint_name,
  COUNT(*) as duplicate_count,
  MIN(s1.scanned_at) as first_scan,
  MAX(s1.scanned_at) as last_scan
FROM scans s1
JOIN scans s2 ON s2.guard_id = s1.guard_id 
  AND s2.checkpoint_id = s1.checkpoint_id
  AND s2.scanned_at BETWEEN s1.scanned_at AND s1.scanned_at + INTERVAL '1 minute'
  AND s2.id != s1.id
JOIN guards g ON g.id = s1.guard_id
JOIN checkpoints c ON c.id = s1.checkpoint_id
WHERE s1.is_alert != true
GROUP BY s1.guard_id, g.name, s1.checkpoint_id, c.name
HAVING COUNT(*) > 1
ORDER BY duplicate_count DESC;

-- =============================================================================
-- SAMPLE DATA INSPECTION
-- =============================================================================

-- Query 6A: Sample checkpoints with their QR data
SELECT 
  id,
  name,
  admin_id as branch,
  latitude,
  longitude,
  allowed_radius,
  created_at,
  LENGTH(qr_code) as qr_code_length,
  CASE WHEN qr_code IS NOT NULL THEN 'Has QR' ELSE 'No QR' END as qr_status
FROM checkpoints
ORDER BY created_at DESC
LIMIT 10;

-- Query 6B: Sample FREE mode assignment with its data
SELECT 
  a.id,
  g.name as guard_name,
  a.mode,
  a.status,
  a.starts_at,
  a.ends_at,
  (
    SELECT COUNT(*) 
    FROM patrol_rounds pr 
    WHERE pr.assignment_id = a.id
  ) as rounds_created,
  (
    SELECT COUNT(*) 
    FROM assignment_checkpoints ac 
    WHERE ac.assignment_id = a.id
  ) as checkpoints_assigned
FROM assignments a
JOIN guards g ON g.id = a.guard_id
WHERE a.mode = 'FREE'
ORDER BY a.created_at DESC
LIMIT 5;

-- Query 6C: Sample SCHEDULED mode assignment with its data
SELECT 
  a.id,
  g.name as guard_name,
  a.mode,
  a.status,
  a.starts_at,
  a.ends_at,
  (
    SELECT COUNT(*) 
    FROM patrol_rounds pr 
    WHERE pr.assignment_id = a.id
  ) as rounds_created,
  (
    SELECT COUNT(*) 
    FROM assignment_checkpoints ac 
    WHERE ac.assignment_id = a.id
  ) as checkpoints_assigned
FROM assignments a
JOIN guards g ON g.id = a.guard_id
WHERE a.mode = 'SCHEDULED'
ORDER BY a.created_at DESC
LIMIT 5;

-- =============================================================================
-- RECOMMENDATIONS
-- =============================================================================

-- After running these queries, you should see:
-- 
-- 1. Issue 1 Impact:
--    - How many cross-branch scans exist
--    - Which guards and checkpoints are affected
--
-- 2. Issue 2 Impact:
--    - How many FREE assignments show "Late" status
--    - How many scans are incorrectly labeled
--    - Which guards have wrong history
--
-- 3. Data Quality:
--    - Any orphaned or duplicate data
--    - Overall system health
--
-- Share the results and we'll proceed with fixes accordingly.
