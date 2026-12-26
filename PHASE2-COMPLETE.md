# Phase 2 Complete: Tables, Rounds & Scan Handling ✅

**Date**: December 26, 2026  
**Status**: Backend implementation complete

---

## What Was Implemented

### 1. Database Tables ✅

Created 4 new tables and updated the scans table:

**New Tables:**
- `assignments` - Time-bound guard shifts
- `assignment_checkpoints` - Links checkpoints to assignments
- `patrol_rounds` - Individual patrol rounds within assignments
- `round_checkpoints` - Checkpoint requirements and completion per round

**Updated Table:**
- `scans` - Added `client_scan_id`, `received_at`, `flag` columns

**Key Features:**
- Exclusion constraint prevents overlapping assignments
- Trigger auto-updates assignment status from rounds
- Unique constraint: one open round per admin per time slot
- Full referential integrity with CASCADE deletes

### 2. Sequelize Models ✅

Created models for all new tables:
- `Assignment.js`
- `AssignmentCheckpoint.js`
- `PatrolRound.js`
- `RoundCheckpoint.js`
- Updated `Scan.js` with new fields
- Exported all from `models/index.js`

### 3. Round Generation Utilities ✅

**`utils/rounds.js`:**
- `generateFreeRounds()` - Creates 1 round per FREE assignment
- `generateScheduledRounds()` - Creates multiple rounds per SCHEDULED assignment
- `generateOpenRounds()` - Creates open rounds for unassigned checkpoints
- `updateRoundStatus()` - Updates round status based on scans
- `closeExpiredRounds()` - Background job to close expired rounds
- `getAssignmentProgress()` - Calculate assignment completion

**`utils/slot-to-round.js`:**
- `createRoundsFromSlots()` - Converts schedule slots to actual date/time rounds
- `findSlotForTime()` - Find which slot a timestamp falls into
- `calculateRoundCount()` - Preview how many rounds an assignment will create

### 4. Scan Matching System ✅

**`utils/scan-matcher.js`:**
- `findCandidateRounds()` - Find which round(s) a scan could count for
- `determineScanFlag()` - Identify why a scan doesn't match (duplicate, off_route, etc.)
- `matchScanToRound()` - Main function: match scan to best round

**Matching Priority:**
1. Guard's own assigned round
2. Open round (any guard can scan)
3. Earliest `ends_at` timestamp

**Scan Flags:**
- `duplicate` - Same scan uploaded twice
- `off_route` - Checkpoint not in guard's assignment
- `not_your_assignment` - Checkpoint assigned to different guard
- `outside_window` - Scan outside time window + grace

### 5. Updated Scan Controller ✅

**New scan processing flow:**
1. Check for duplicate by `clientScanId` (UUID from mobile app)
2. Validate GPS location
3. Try to match scan to a round
4. If matched: fill `round_checkpoints` entry, mark as on_time/late
5. If not matched: set appropriate flag
6. Update round status
7. Return scan result with round info or flag

**Transaction safety:** All scan operations use database transactions

### 6. Assignments API ✅

**New Endpoints:**

| Endpoint | Method | Purpose |
|----------|--------|---------|
| `/api/assignments/preview` | POST | Preview assignment before creating |
| `/api/assignments` | POST | Create new assignment |
| `/api/assignments` | GET | List assignments (with filters) |
| `/api/assignments/:id/cancel` | POST | Cancel assignment |
| `/api/assignments/:id/reassign` | POST | Reassign to another guard |

**Preview Response:**
```json
{
  "valid": true,
  "mode": "SCHEDULED",
  "shift": {
    "startsAt": "2026-12-26T06:00:00Z",
    "endsAt": "2026-12-26T18:00:00Z",
    "durationHours": 12
  },
  "rounds": {
    "count": 12,
    "checkpointsPerRound": 3,
    "totalScansRequired": 36
  },
  "scheduleSnapshot": {
    "startTime": "06:00",
    "endTime": "18:00",
    "frequencyMinutes": 60,
    "graceMinutes": 10
  },
  "warnings": []
}
```

**Create Response:**
```json
{
  "message": "Assignment created successfully",
  "assignment": {
    "id": 1,
    "guardId": 2,
    "startsAt": "2026-12-26T06:00:00Z",
    "endsAt": "2026-12-26T18:00:00Z",
    "mode": "SCHEDULED",
    "status": "in_progress",
    "checkpointCount": 3,
    "roundCount": 12,
    "totalScansRequired": 36
  }
}
```

---

## How It Works

### FREE Mode

1. Admin creates assignment with:
   - Guard
   - Checkpoints
   - Start/end time
   
2. System creates **1 round** covering entire shift
3. Guard can scan checkpoints anytime during shift
4. No grace period (grace = 0)
5. Status: `completed` when all scanned, `partial`/`missed` when shift ends

### SCHEDULED Mode

1. Admin creates assignment with same inputs
2. System generates **multiple rounds** (one per schedule slot)
3. Each round has:
   - Start/end time matching schedule slot
   - Grace period (default 10 minutes)
   - Same checkpoints as assignment
4. Guard must scan within each slot's window
5. Scans are marked `on_time` or late (in grace period)
6. Round status: `completed`, `completed_late`, `partial`, or `missed`

### Open Rounds

In SCHEDULED mode, checkpoints not assigned to any guard get placed in **open rounds**:
- Any guard can scan these
- One open round per time slot
- Same grace period as schedule config
- Dynamically generated by background job

### Scan Processing

```
1. Scan arrives with clientScanId (UUID)
2. Check for duplicate by clientScanId → return existing if found
3. Validate GPS location → fail if out of range
4. Find candidate rounds:
   - Checkpoint matches
   - Time within window (+ grace)
   - Not yet filled
   - Guard's own rounds OR open rounds
5. Pick best candidate (own round > open round, earliest ends_at)
6. Fill round_checkpoint with scan_id
7. Mark as on_time (before ends_at) or late (in grace period)
8. Update round status
9. Return result with round info
```

If no match found, scan is saved with a flag indicating why.

---

## Migration Applied

**File:** `create-assignments-and-rounds-tables.sql`

✅ All tables created  
✅ All indexes created  
✅ Trigger created  
✅ Constraints added  
✅ Scan table updated  

---

## Files Created

### Database
- `/migrations/create-assignments-and-rounds-tables.sql`

### Models
- `/src/db/models/Assignment.js`
- `/src/db/models/AssignmentCheckpoint.js`
- `/src/db/models/PatrolRound.js`
- `/src/db/models/RoundCheckpoint.js`
- Updated `/src/db/models/Scan.js`
- Updated `/src/db/models/index.js`

### Utilities
- `/src/utils/rounds.js`
- `/src/utils/slot-to-round.js`
- `/src/utils/scan-matcher.js`

### API
- `/src/controllers/assignments.controller.js`
- `/src/routes/assignments.routes.js`
- Updated `/src/controllers/scans.controller.js`
- Updated `/src/app.js`

---

## API Examples

### Preview Assignment

```bash
curl -X POST http://localhost:5000/api/assignments/preview \
  -H "Authorization: Bearer TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "guardId": 2,
    "checkpointIds": ["cp-123", "cp-456", "cp-789"],
    "startsAt": "2026-12-26T06:00:00Z",
    "endsAt": "2026-12-26T18:00:00Z",
    "notes": "Morning shift"
  }'
```

### Create Assignment

```bash
curl -X POST http://localhost:5000/api/assignments \
  -H "Authorization: Bearer TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "guardId": 2,
    "checkpointIds": ["cp-123", "cp-456"],
    "startsAt": "2026-12-26T06:00:00Z",
    "endsAt": "2026-12-26T14:00:00Z"
  }'
```

### List Assignments

```bash
# All assignments
curl -X GET http://localhost:5000/api/assignments \
  -H "Authorization: Bearer TOKEN"

# Filter by guard
curl -X GET "http://localhost:5000/api/assignments?guardId=2" \
  -H "Authorization: Bearer TOKEN"

# Filter by date
curl -X GET "http://localhost:5000/api/assignments?date=2026-12-26" \
  -H "Authorization: Bearer TOKEN"

# Filter by status
curl -X GET "http://localhost:5000/api/assignments?status=in_progress" \
  -H "Authorization: Bearer TOKEN"
```

### Scan with Round Matching

```bash
curl -X POST http://localhost:5000/api/scans \
  -H "Authorization: Bearer GUARD_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "checkpointId": "cp-123",
    "latitude": -1.286389,
    "longitude": 36.817223,
    "accuracy": 10,
    "scannedAt": "2026-12-26T07:30:00Z",
    "clientScanId": "550e8400-e29b-41d4-a716-446655440000"
  }'
```

**Success Response:**
```json
{
  "id": "scan-abc123",
  "guardId": 2,
  "checkpointId": "cp-123",
  "result": "passed",
  "scannedAt": "2026-12-26T07:30:00Z",
  "clientScanId": "550e8400-e29b-41d4-a716-446655440000",
  "roundInfo": {
    "roundId": 5,
    "assignmentId": 1,
    "countedAs": "on_time"
  },
  "flag": null
}
```

**Flagged Scan Response:**
```json
{
  "id": "scan-def456",
  "result": "passed",
  "scannedAt": "2026-12-26T07:30:00Z",
  "roundInfo": null,
  "flag": "outside_window"
}
```

---

## Validation Rules

### Assignment Creation

| Rule | Error Message |
|------|---------------|
| Overlapping assignments | "Guard has an overlapping assignment" |
| Duration < 1 hour | "Shift must be at least 1 hour" |
| Duration > 24 hours | "Shift cannot exceed 24 hours" |
| End in past | "Shift cannot end in the past" |
| No schedule in SCHEDULED mode | "No schedule configuration found" |
| Shift outside schedule | "This shift is completely outside the schedule window" |

### Scan Deduplication

- If `clientScanId` matches existing scan, returns the existing scan immediately
- Prevents double-counting of offline scans uploaded multiple times
- Mobile app generates UUID for each scan attempt

---

## Status Transitions

### Round Status

```
pending → (all scanned on time) → completed
        → (all scanned, some late) → completed_late
        → (window closed, some scanned) → partial
        → (window closed, none scanned) → missed
        → (supervisor cancels) → cancelled
```

### Assignment Status

```
upcoming → (time passes) → in_progress
         → (all rounds completed) → completed
         → (some rounds missed/partial) → partial
         → (all rounds missed) → missed
         → (supervisor cancels) → cancelled
```

---

## Background Jobs (TODO: Phase 2.5)

These need to be implemented as cron jobs:

**closeExpiredRounds()**
- Run every 5-10 minutes
- Closes rounds past their grace period
- Updates assignment statuses

**generateOpenRounds()**
- Run daily at midnight
- Generates open rounds for today + tomorrow
- Only in SCHEDULED mode

---

## Next: Phase 3

Phase 3 will implement:
- Guard mobile endpoint: `GET /guards/me/patrol`
- Command Center UI panel for supervisors
- Assignment cards showing rounds and progress
- Real-time updates (polling or WebSocket)
- Loading, error, empty states

---

## Testing Phase 2

### Manual Testing Steps

1. **Start backend**: `cd patrol-backend && npm start`

2. **Configure SCHEDULED mode** (from Phase 1):
   ```bash
   curl -X PUT http://localhost:5000/api/settings/patrol \
     -H "Authorization: Bearer ADMIN_TOKEN" \
     -H "Content-Type: application/json" \
     -d '{
       "patrolMode": "SCHEDULED",
       "scheduleConfig": {
         "startTime": "06:00",
         "endTime": "18:00",
         "frequencyMinutes": 60,
         "graceMinutes": 10
       }
     }'
   ```

3. **Preview assignment**:
   ```bash
   curl -X POST http://localhost:5000/api/assignments/preview \
     -H "Authorization: Bearer ADMIN_TOKEN" \
     -H "Content-Type: application/json" \
     -d '{
       "guardId": 1,
       "checkpointIds": ["cp-123"],
       "startsAt": "2026-12-26T06:00:00Z",
       "endsAt": "2026-12-26T18:00:00Z"
     }'
   ```

4. **Create assignment**: Replace `/preview` with `/` in step 3

5. **List assignments**:
   ```bash
   curl -X GET http://localhost:5000/api/assignments \
     -H "Authorization: Bearer ADMIN_TOKEN"
   ```

6. **Scan as guard**:
   ```bash
   curl -X POST http://localhost:5000/api/scans \
     -H "Authorization: Bearer GUARD_TOKEN" \
     -H "Content-Type: application/json" \
     -d '{
       "checkpointId": "cp-123",
       "latitude": -1.286389,
       "longitude": 36.817223,
       "accuracy": 10,
       "clientScanId": "550e8400-e29b-41d4-a716-446655440000"
     }'
   ```

7. **Check round was filled**:
   ```bash
   curl -X GET http://localhost:5000/api/assignments \
     -H "Authorization: Bearer ADMIN_TOKEN"
   # Look for progress: { completed: 1, total: 12 }
   ```

---

## Database Schema

### assignments
```
id, admin_id, guard_id, starts_at, ends_at, mode, 
schedule_snapshot, status, replaces_assignment_id, 
notes, cancelled_reason, created_at, updated_at
```

### assignment_checkpoints
```
assignment_id, checkpoint_id
```

### patrol_rounds
```
id, admin_id, assignment_id (nullable), starts_at, ends_at, 
grace_minutes, status, created_at, updated_at
```

### round_checkpoints
```
round_id, checkpoint_id, scan_id (nullable), 
on_time (nullable), scanned_at (nullable)
```

### scans (new columns)
```
client_scan_id, received_at, flag
```

---

## Breaking Changes

None. All existing functionality preserved.

---

## Known Limitations

1. Background jobs not yet implemented (need cron setup)
2. Open rounds not auto-generated (needs daily job)
3. Reassignment uses "now" as boundary (should use next slot boundary in SCHEDULED mode)
4. No WebSocket for real-time updates (uses polling for now)

These will be addressed in Phase 2.5 or Phase 3.

---

**Phase 2 is complete and backend is running!**  
**Next: Phase 3 - UI implementation**
