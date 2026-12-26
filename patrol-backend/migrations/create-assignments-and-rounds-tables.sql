-- Migration: Create assignments and patrol rounds tables
-- Date: 2026-12-26
-- Purpose: Implement Phase 2 - Assignments and Rounds System

-- Enable btree_gist extension for exclusion constraints
CREATE EXTENSION IF NOT EXISTS btree_gist;

-- =============================================================================
-- ASSIGNMENTS TABLE
-- =============================================================================
-- Time-bound guard shifts with mode and schedule snapshot
CREATE TABLE IF NOT EXISTS assignments (
  id SERIAL PRIMARY KEY,
  admin_id INTEGER NOT NULL REFERENCES admins(id) ON DELETE CASCADE,
  guard_id INTEGER NOT NULL REFERENCES guards(id) ON DELETE CASCADE,
  starts_at TIMESTAMPTZ NOT NULL,
  ends_at TIMESTAMPTZ NOT NULL,
  mode VARCHAR(20) NOT NULL CHECK (mode IN ('FREE', 'SCHEDULED')),
  schedule_snapshot JSONB, -- Stores schedule config at time of creation (null in FREE mode)
  status VARCHAR(20) NOT NULL DEFAULT 'upcoming' CHECK (status IN ('upcoming', 'in_progress', 'completed', 'partial', 'missed', 'cancelled')),
  replaces_assignment_id INTEGER REFERENCES assignments(id),
  notes TEXT,
  cancelled_reason TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  
  CONSTRAINT valid_time_range CHECK (ends_at > starts_at),
  
  -- Prevent overlapping assignments for the same guard (unless cancelled)
  EXCLUDE USING gist (
    guard_id WITH =, 
    tstzrange(starts_at, ends_at) WITH &&
  ) WHERE (status <> 'cancelled')
);

CREATE INDEX idx_assignments_admin ON assignments(admin_id);
CREATE INDEX idx_assignments_guard ON assignments(guard_id);
CREATE INDEX idx_assignments_status ON assignments(status);
CREATE INDEX idx_assignments_time ON assignments(starts_at, ends_at);

-- =============================================================================
-- ASSIGNMENT_CHECKPOINTS TABLE
-- =============================================================================
-- Links checkpoints to assignments (which checkpoints must be scanned)
CREATE TABLE IF NOT EXISTS assignment_checkpoints (
  assignment_id INTEGER NOT NULL REFERENCES assignments(id) ON DELETE CASCADE,
  checkpoint_id TEXT NOT NULL, -- Can be string IDs like 'cp-...'
  PRIMARY KEY (assignment_id, checkpoint_id)
);

CREATE INDEX idx_assignment_checkpoints_assignment ON assignment_checkpoints(assignment_id);
CREATE INDEX idx_assignment_checkpoints_checkpoint ON assignment_checkpoints(checkpoint_id);

-- =============================================================================
-- PATROL_ROUNDS TABLE
-- =============================================================================
-- Individual patrol rounds (time windows for scanning checkpoints)
CREATE TABLE IF NOT EXISTS patrol_rounds (
  id SERIAL PRIMARY KEY,
  admin_id INTEGER NOT NULL REFERENCES admins(id) ON DELETE CASCADE,
  assignment_id INTEGER REFERENCES assignments(id) ON DELETE CASCADE, -- NULL = open round
  starts_at TIMESTAMPTZ NOT NULL,
  ends_at TIMESTAMPTZ NOT NULL,
  grace_minutes INTEGER NOT NULL DEFAULT 0,
  status VARCHAR(20) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'completed', 'completed_late', 'partial', 'missed', 'cancelled')),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  
  CONSTRAINT valid_round_time CHECK (ends_at > starts_at)
);

CREATE INDEX idx_patrol_rounds_admin ON patrol_rounds(admin_id);
CREATE INDEX idx_patrol_rounds_assignment ON patrol_rounds(assignment_id);
CREATE INDEX idx_patrol_rounds_status ON patrol_rounds(status);
CREATE INDEX idx_patrol_rounds_time ON patrol_rounds(starts_at, ends_at);

-- Unique constraint: one open round per admin per time slot
CREATE UNIQUE INDEX one_open_round ON patrol_rounds(admin_id, starts_at)
  WHERE assignment_id IS NULL AND status <> 'cancelled';

-- =============================================================================
-- ROUND_CHECKPOINTS TABLE
-- =============================================================================
-- Links checkpoints to rounds and tracks scan completion
CREATE TABLE IF NOT EXISTS round_checkpoints (
  round_id INTEGER NOT NULL REFERENCES patrol_rounds(id) ON DELETE CASCADE,
  checkpoint_id TEXT NOT NULL, -- Can be string IDs like 'cp-...'
  scan_id TEXT UNIQUE, -- References scans(id), nullable until scanned
  on_time BOOLEAN, -- TRUE if scanned before grace period expired
  scanned_at TIMESTAMPTZ, -- When this checkpoint was scanned
  PRIMARY KEY (round_id, checkpoint_id)
);

CREATE INDEX idx_round_checkpoints_round ON round_checkpoints(round_id);
CREATE INDEX idx_round_checkpoints_checkpoint ON round_checkpoints(checkpoint_id);
CREATE INDEX idx_round_checkpoints_scan ON round_checkpoints(scan_id);

-- =============================================================================
-- SCANS TABLE UPDATES
-- =============================================================================
-- Add new columns to scans table for round tracking and deduplication
ALTER TABLE scans 
  ADD COLUMN IF NOT EXISTS client_scan_id UUID UNIQUE,
  ADD COLUMN IF NOT EXISTS received_at TIMESTAMPTZ DEFAULT NOW(),
  ADD COLUMN IF NOT EXISTS flag VARCHAR(50);

-- Index for fast client_scan_id lookups (deduplication)
CREATE INDEX IF NOT EXISTS idx_scans_client_scan_id ON scans(client_scan_id) WHERE client_scan_id IS NOT NULL;

-- Index for flag filtering
CREATE INDEX IF NOT EXISTS idx_scans_flag ON scans(flag) WHERE flag IS NOT NULL;

-- =============================================================================
-- HELPER FUNCTIONS
-- =============================================================================

-- Function to update assignment status based on rounds
CREATE OR REPLACE FUNCTION update_assignment_status() RETURNS TRIGGER AS $$
BEGIN
  -- Update assignment status when a round changes
  IF NEW.assignment_id IS NOT NULL THEN
    UPDATE assignments
    SET 
      status = CASE
        -- If any round is in_progress, assignment is in_progress
        WHEN EXISTS (
          SELECT 1 FROM patrol_rounds 
          WHERE assignment_id = NEW.assignment_id 
          AND status = 'pending'
          AND NOW() >= starts_at 
          AND NOW() < ends_at
        ) THEN 'in_progress'
        
        -- If all rounds are completed (or completed_late), assignment is completed
        WHEN NOT EXISTS (
          SELECT 1 FROM patrol_rounds 
          WHERE assignment_id = NEW.assignment_id 
          AND status NOT IN ('completed', 'completed_late', 'cancelled')
        ) AND EXISTS (
          SELECT 1 FROM patrol_rounds 
          WHERE assignment_id = NEW.assignment_id
        ) THEN 'completed'
        
        -- If any round is missed or partial, assignment is partial or missed
        WHEN EXISTS (
          SELECT 1 FROM patrol_rounds 
          WHERE assignment_id = NEW.assignment_id 
          AND status IN ('partial', 'missed')
        ) THEN 'partial'
        
        -- If all rounds are upcoming
        WHEN NOT EXISTS (
          SELECT 1 FROM patrol_rounds 
          WHERE assignment_id = NEW.assignment_id 
          AND starts_at <= NOW()
        ) THEN 'upcoming'
        
        ELSE status
      END,
      updated_at = NOW()
    WHERE id = NEW.assignment_id;
  END IF;
  
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Trigger to update assignment status when rounds change
DROP TRIGGER IF EXISTS update_assignment_on_round_change ON patrol_rounds;
CREATE TRIGGER update_assignment_on_round_change
  AFTER INSERT OR UPDATE ON patrol_rounds
  FOR EACH ROW
  EXECUTE FUNCTION update_assignment_status();

-- =============================================================================
-- COMMENTS
-- =============================================================================

COMMENT ON TABLE assignments IS 'Time-bound guard shifts with checkpoint assignments';
COMMENT ON TABLE assignment_checkpoints IS 'Links checkpoints to assignments';
COMMENT ON TABLE patrol_rounds IS 'Individual patrol rounds within assignments';
COMMENT ON TABLE round_checkpoints IS 'Checkpoint requirements and completion per round';

COMMENT ON COLUMN assignments.schedule_snapshot IS 'Copy of schedule config at creation time (for SCHEDULED mode)';
COMMENT ON COLUMN assignments.replaces_assignment_id IS 'Reference to previous assignment if this is a reassignment';
COMMENT ON COLUMN patrol_rounds.assignment_id IS 'NULL for open rounds (any guard can scan)';
COMMENT ON COLUMN patrol_rounds.grace_minutes IS 'Extra minutes after ends_at for late scans';
COMMENT ON COLUMN round_checkpoints.on_time IS 'TRUE if scanned before ends_at, FALSE if in grace period';
COMMENT ON COLUMN scans.client_scan_id IS 'UUID from mobile app for deduplication';
COMMENT ON COLUMN scans.received_at IS 'Server timestamp when scan was received';
COMMENT ON COLUMN scans.flag IS 'Scan issue: duplicate, off_route, not_your_assignment, outside_window, etc.';

-- =============================================================================
-- VERIFICATION
-- =============================================================================

SELECT 'Migration completed successfully!' as status;
SELECT 'Created tables: assignments, assignment_checkpoints, patrol_rounds, round_checkpoints' as tables;
SELECT 'Updated table: scans (added client_scan_id, received_at, flag)' as updates;
SELECT 'Created triggers: update_assignment_on_round_change' as triggers;
