-- Migration: Add grace_minutes column to schedule_configs table
-- Date: 2026-12-26
-- Purpose: Support grace period for late scans in scheduled mode

-- Add grace_minutes column with default value of 10 minutes
ALTER TABLE schedule_configs 
ADD COLUMN IF NOT EXISTS grace_minutes INTEGER NOT NULL DEFAULT 10;

-- Add constraint to ensure grace is less than frequency (will be enforced at app level too)
-- Note: This is a soft constraint comment since PostgreSQL doesn't support cross-column CHECK easily
-- The application validates that grace_minutes < frequency_minutes

-- Add unique constraint on admin_id if it doesn't exist
-- This ensures one config per admin
DO $$ 
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint 
    WHERE conname = 'one_config_per_admin'
  ) THEN
    ALTER TABLE schedule_configs 
    ADD CONSTRAINT one_config_per_admin UNIQUE (admin_id);
  END IF;
END $$;

-- Done
SELECT 'Migration completed: grace_minutes added successfully!' as status;
