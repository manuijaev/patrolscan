# SQL Column Name Fix - Production Database

## Issue
The production data correction SQL file `fix-john-weru-slot-data.sql` was failing with error:
```
column "scanned_at" does not exist
```

## Root Cause
The `scans` table in the production database uses **camelCase** column names (e.g., `scannedAt`), not snake_case (`scanned_at`).

When Sequelize creates tables without explicit `field:` mappings, it may preserve the JavaScript camelCase naming depending on configuration. PostgreSQL is case-sensitive when column names are quoted, so:
- `scanned_at` → PostgreSQL looks for lowercase "scanned_at"
- `"scannedAt"` → PostgreSQL looks for the exact case "scannedAt"

## Model Configuration
Looking at `patrol-backend/src/db/models/Scan.js`:

```javascript
scannedAt: {
  type: DataTypes.DATE,
  defaultValue: DataTypes.NOW
  // No field: 'scanned_at' mapping!
}
```

Without an explicit `field:` mapping, Sequelize keeps the camelCase name in the database.

Compare this to `RoundCheckpoint.js` which explicitly maps:

```javascript
scannedAt: {
  type: DataTypes.DATE,
  allowNull: true,
  field: 'scanned_at'  // ← Explicit snake_case mapping
}
```

## Fix Applied

### Files Updated
1. ✅ `patrol-backend/fix-john-weru-slot-data.sql`
2. ✅ `patrol-backend/query-schema.sql`

### Changes Made
Changed all references from:
```sql
scanned_at
```

To quoted camelCase:
```sql
"scannedAt"
```

Example:
```sql
-- OLD (incorrect)
SELECT scanned_at FROM scans ORDER BY scanned_at;

-- NEW (correct)
SELECT "scannedAt" FROM scans ORDER BY "scannedAt";
```

## Other Tables
The other tables (`assignments`, `patrol_rounds`, `round_checkpoints`) use snake_case column names correctly, so no changes were needed for those.

## Next Steps

1. **Test on database copy first**: Run `query-schema.sql` against production to verify column names
2. **Run the SELECT queries**: Verify they return data without errors
3. **Review the BEFORE state**: Make sure current data matches expectations
4. **Execute corrections**: Run the UPDATE statements
5. **Verify AFTER state**: Confirm data was corrected properly
6. **Commit**: Change `ROLLBACK` to `COMMIT` only after verification

## Verification Command

Before running the fix SQL, verify the actual column names with:

```sql
SELECT column_name, data_type 
FROM information_schema.columns 
WHERE table_name = 'scans' 
ORDER BY ordinal_position;
```

This will show whether the production DB uses `scannedAt` or `scanned_at`.
