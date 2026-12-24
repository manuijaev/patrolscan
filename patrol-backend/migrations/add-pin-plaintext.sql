-- Migration: Add pin_plaintext column to guards table
-- Date: 2026-12-24
-- Purpose: Store plaintext PINs for dashboard display and uniqueness checking

-- Connect as the database owner (usually 'postgres' or your DB user)
-- Usage: psql -U postgres -d patrol_dashboard -f patrol-backend/migrations/add-pin-plaintext.sql

-- Add pin_plaintext column
ALTER TABLE guards 
ADD COLUMN IF NOT EXISTS pin_plaintext VARCHAR(4);

-- For existing guards, set to NULL (they'll need PIN reset)
UPDATE guards 
SET pin_plaintext = NULL 
WHERE pin_plaintext IS NULL OR pin_plaintext = '';

-- Add index for faster PIN lookups (optional but recommended)
CREATE INDEX IF NOT EXISTS idx_guards_pin_plaintext ON guards(pin_plaintext) 
WHERE pin_plaintext IS NOT NULL;

-- Done
SELECT 'Migration completed successfully!' as status;
