# Phases 1 & 2 Complete Summary

**Implementation Date**: December 26, 2026  
**Status**: Backend fully operational  
**Server**: http://localhost:5000

---

## Phase 1: Schedule Fixes & Unified Settings ✅

### Implemented
1. **24/7 Schedule Support** - Removed 12-hour limit
2. **Leftover Time Handling** - Creates partial final slot
3. **Timezone Consistency** - Africa/Nairobi throughout
4. **Grace Period** - Added to schedule_configs (default 10 min)
5. **Unified Endpoint** - `PUT /settings/patrol` combines mode + schedule

### Tests
- 10/10 automated tests passing
- Run: `cd patrol-backend && node test-phase1.js`

### Files
- `utils/schedule.js` - Fixed slot generation
- `models/ScheduleConfig.js` - Added graceMinutes
- `controllers/settings.controller.js` - New endpoint
- `migrations/add-grace-minutes-to-schedule-configs.sql` ✅

---

## Phase 2: Tables, Rounds & Scan Handling ✅

### Implemented
1. **4 New Tables** - assignments, assignment_checkpoints, patrol_rounds, round_checkpoints
2. **Updated Scans** - Added client_scan_id, flag, received_at
3. **Round Generation** - FREE (1 round) & SCHEDULED (multiple rounds)
4. **Scan Matching** - Matches scans to rounds with priority logic
5. **Assignment API** - Preview, create, list, cancel, reassign
6. **Deduplication** - clientScanId prevents duplicate scans
7. **Scan Flags** - duplicate, off_route, not_your_assignment, outside_window

### Key Features
- Exclusion constraint prevents overlapping assignments
- Trigger auto-updates assignment status from rounds
- Grace period enforcement for late scans
- Open rounds for unassigned checkpoints (SCHEDULED mode)
- Transaction-safe scan processing

### Files
- **Models**: Assignment, AssignmentCheckpoint, PatrolRound, RoundCheckpoint
- **Utils**: rounds.js, scan-matcher.js, slot-to-round.js
- **API**: assignments.controller.js, assignments.routes.js
- **Migration**: create-assignments-and-rounds-tables.sql ✅

---

## Combined API Reference

### Settings (Phase 1)

```bash
# Unified endpoint (recommended)
PUT /api/settings/patrol
{
  "patrolMode": "SCHEDULED",
  "scheduleConfig": {
    "startTime": "06:00",
    "endTime": "18:00",
    "frequencyMinutes": 60,
    "graceMinutes": 10
  }
}

# Preview schedule
POST /api/settings/schedule-preview
{ startTime, endTime, frequencyMinutes }
```

### Assignments (Phase 2)

```bash
# Preview assignment
POST /api/assignments/preview
{
  "guardId": 2,
  "checkpointIds": ["cp-123", "cp-456"],
  "startsAt": "2026-12-26T06:00:00Z",
  "endsAt": "2026-12-26T18:00:00Z"
}

# Create assignment
POST /api/assignments
{ guardId, checkpointIds[], startsAt, endsAt, notes }

# List assignments
GET /api/assignments?guardId=2&status=in_progress&date=2026-12-26

# Cancel assignment
POST /api/assignments/:id/cancel
{ reason: "Guard unavailable" }

# Reassign
POST /api/assignments/:id/reassign
{ newGuardId: 3, notes: "Taking over shift" }
```

### Scans (Phase 2 Updated)

```bash
# Record scan (with deduplication)
POST /api/scans
{
  "checkpointId": "cp-123",
  "latitude": -1.286389,
  "longitude": 36.817223,
  "accuracy": 10,
  "scannedAt": "2026-12-26T07:30:00Z",
  "clientScanId": "550e8400-e29b-41d4-a716-446655440000"
}

# Response includes round info:
{
  "id": "scan-abc",
  "result": "passed",
  "roundInfo": {
    "roundId": 5,
    "assignmentId": 1,
    "countedAs": "on_time"
  },
  "flag": null
}
```

---

## Complete Example Flow

### Step 1: Configure Schedule (Phase 1)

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

**Result**: SCHEDULED mode active, 12 hourly slots from 6 AM to 6 PM

### Step 2: Preview Assignment (Phase 2)

```bash
curl -X POST http://localhost:5000/api/assignments/preview \
  -H "Authorization: Bearer ADMIN_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "guardId": 2,
    "checkpointIds": ["cp-gate", "cp-lobby", "cp-roof"],
    "startsAt": "2026-12-26T06:00:00Z",
    "endsAt": "2026-12-26T18:00:00Z"
  }'
```

**Response**:
```json
{
  "valid": true,
  "mode": "SCHEDULED",
  "rounds": {
    "count": 12,
    "checkpointsPerRound": 3,
    "totalScansRequired": 36
  },
  "warnings": []
}
```

### Step 3: Create Assignment

```bash
# Same as preview, change endpoint to /api/assignments
```

**Result**: Assignment created with 12 rounds

### Step 4: Guard Scans Checkpoint

```bash
curl -X POST http://localhost:5000/api/scans \
  -H "Authorization: Bearer GUARD_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "checkpointId": "cp-gate",
    "latitude": -1.286389,
    "longitude": 36.817223,
    "accuracy": 10,
    "clientScanId": "uuid-generated-by-mobile-app"
  }'
```

**Result**: Scan matched to round 1 (07:00-08:00), marked as on_time

### Step 5: Check Progress

```bash
curl -X GET http://localhost:5000/api/assignments \
  -H "Authorization: Bearer ADMIN_TOKEN"
```

**Response**:
```json
{
  "assignments": [{
    "id": 1,
    "guardName": "John Doe",
    "status": "in_progress",
    "progress": {
      "completed": 1,
      "total": 36,
      "percentage": 2.8
    }
  }]
}
```

---

## Database Schema

### Phase 1 Tables

**schedule_configs**
```
id, admin_id, start_time, end_time, 
frequency_minutes, grace_minutes, created_at
```

### Phase 2 Tables

**assignments**
```
id, admin_id, guard_id, starts_at, ends_at, mode,
schedule_snapshot, status, replaces_assignment_id,
notes, cancelled_reason, created_at, updated_at
```

**assignment_checkpoints**
```
assignment_id, checkpoint_id
```

**patrol_rounds**
```
id, admin_id, assignment_id (nullable), starts_at, 
ends_at, grace_minutes, status, created_at, updated_at
```

**round_checkpoints**
```
round_id, checkpoint_id, scan_id (nullable),
on_time (nullable), scanned_at (nullable)
```

**scans** (new columns)
```
client_scan_id, received_at, flag
```

---

## How FREE vs SCHEDULED Modes Work

### FREE Mode

**Setup**:
1. Admin sets mode to FREE
2. No schedule configuration needed

**Assignment Creation**:
1. Select guard, checkpoints, start/end time
2. System creates 1 round covering entire shift
3. No time restrictions within shift

**Scanning**:
- Guard can scan anytime between start and end
- All scans counted immediately
- No "late" concept (grace = 0)

**Status**:
- `completed` when all checkpoints scanned
- `partial` when shift ends with some scanned
- `missed` when shift ends with none scanned

### SCHEDULED Mode

**Setup**:
1. Admin configures schedule (start, end, frequency, grace)
2. Admin sets mode to SCHEDULED

**Assignment Creation**:
1. Select guard, checkpoints, start/end time
2. System generates multiple rounds (1 per slot within shift)
3. Each round inherits schedule's grace period

**Scanning**:
- Guard must scan within each slot's window
- Scans after slot ends but within grace → marked `late`
- Scans outside window + grace → flagged `outside_window`

**Status**:
- Each round: `completed`, `completed_late`, `partial`, or `missed`
- Assignment inherits from rounds (worst case wins)

**Example**:
```
Schedule: 06:00-18:00 every 60 min, grace 10 min
Assignment: John, 06:00-14:00, 3 checkpoints

Rounds created:
1. 06:00-07:00 (Gate, Lobby, Roof)
2. 07:00-08:00 (Gate, Lobby, Roof)
3. 08:00-09:00 (Gate, Lobby, Roof)
...
8. 13:00-14:00 (Gate, Lobby, Roof)

John scans:
- Gate at 07:05 → Round 2, on_time ✓
- Lobby at 08:08 → Round 2, late (grace) ⚠
- Roof at 09:30 → Round 4, on_time ✓

Result: 
- Round 1: missed (none scanned)
- Round 2: completed_late (2/3 on time, 1 late)
- Rounds 3-8: ...
```

---

## Scan Flags Explained

| Flag | Meaning | Example |
|------|---------|---------|
| `duplicate` | Same clientScanId already recorded | Mobile retries upload |
| `off_route` | Checkpoint not in any assignment | Guard scans wrong checkpoint |
| `not_your_assignment` | Checkpoint assigned to different guard | Guard covers for absent colleague |
| `outside_window` | Scan time outside all round windows + grace | Guard scans too early or too late |

**Note**: Flagged scans are still saved but don't count toward round completion.

---

## Status Transitions

### Round Status Flow

```
           ┌─────────┐
           │ pending │
           └────┬────┘
                │
      ┌─────────┼─────────┐
      │         │         │
      ▼         ▼         ▼
 All scanned  Some     None
 on time    scanned  scanned
      │         │         │
      ▼         ▼         ▼
┌───────────┐ ┌────────┐ ┌────────┐
│ completed │ │partial │ │missed  │
└───────────┘ └────────┘ └────────┘
      │
  Some late
      │
      ▼
┌────────────────┐
│completed_late  │
└────────────────┘
```

### Assignment Status Flow

```
  ┌──────────┐    Time passes    ┌─────────────┐
  │ upcoming ├──────────────────>│ in_progress │
  └──────────┘                   └──────┬──────┘
                                        │
                           ┌────────────┼────────────┐
                           │            │            │
                      All rounds    Some rounds  All rounds
                      completed     missed/      missed
                                   partial
                           │            │            │
                           ▼            ▼            ▼
                    ┌───────────┐  ┌─────────┐  ┌────────┐
                    │ completed │  │ partial │  │ missed │
                    └───────────┘  └─────────┘  └────────┘
```

---

## Testing Both Phases

### Automated Tests

```bash
# Phase 1 tests
cd patrol-backend
node test-phase1.js
# Expected: 10/10 tests passing
```

### Manual Integration Test

```bash
# 1. Start backend
cd patrol-backend && npm start

# 2. Login as admin
curl -X POST http://localhost:5000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"admin@example.com","password":"yourpass"}'

# Save the token from response

# 3. Configure SCHEDULED mode (Phase 1)
curl -X PUT http://localhost:5000/api/settings/patrol \
  -H "Authorization: Bearer TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "patrolMode": "SCHEDULED",
    "scheduleConfig": {
      "startTime": "00:00",
      "endTime": "00:00",
      "frequencyMinutes": 60,
      "graceMinutes": 10
    }
  }'

# 4. Preview 24/7 assignment (Phase 2)
curl -X POST http://localhost:5000/api/assignments/preview \
  -H "Authorization: Bearer TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "guardId": 1,
    "checkpointIds": ["cp-123"],
    "startsAt": "2026-12-26T00:00:00Z",
    "endsAt": "2026-12-27T00:00:00Z"
  }'

# Expected: 24 rounds (one per hour)

# 5. Create the assignment
# (Same as preview, change /preview to /)

# 6. Verify assignment created
curl -X GET http://localhost:5000/api/assignments \
  -H "Authorization: Bearer TOKEN"

# Expected: 1 assignment with 24 rounds
```

---

## Migrations Applied

```bash
✅ add-grace-minutes-to-schedule-configs.sql (Phase 1)
✅ create-assignments-and-rounds-tables.sql (Phase 2)
```

Verify:
```bash
psql -h localhost -U admin -d patrol_dashboard -c "
  SELECT table_name 
  FROM information_schema.tables 
  WHERE table_schema='public' 
  AND table_name IN ('assignments', 'patrol_rounds', 'round_checkpoints');
"
```

---

## Files Created/Modified

### Phase 1
- ✅ `utils/schedule.js`
- ✅ `models/ScheduleConfig.js`
- ✅ `controllers/settings.controller.js`
- ✅ `routes/settings.routes.js`
- ✅ `migrations/add-grace-minutes-to-schedule-configs.sql`
- ✅ `test-phase1.js`

### Phase 2
- ✅ `models/Assignment.js`
- ✅ `models/AssignmentCheckpoint.js`
- ✅ `models/PatrolRound.js`
- ✅ `models/RoundCheckpoint.js`
- ✅ `models/Scan.js` (updated)
- ✅ `models/index.js` (updated)
- ✅ `utils/rounds.js`
- ✅ `utils/slot-to-round.js`
- ✅ `utils/scan-matcher.js`
- ✅ `controllers/assignments.controller.js`
- ✅ `routes/assignments.routes.js`
- ✅ `controllers/scans.controller.js` (updated)
- ✅ `app.js` (updated)
- ✅ `migrations/create-assignments-and-rounds-tables.sql`

---

## Backend Status

```
✅ Server: http://localhost:5000
✅ Database: PostgreSQL (patrol_dashboard)
✅ All models synchronized
✅ All endpoints active
✅ Scan matching operational
✅ Assignment creation working
✅ Deduplication enabled
```

---

## Ready for Phase 3

**What's Next:**
1. Guard mobile endpoint (`GET /guards/me/patrol`)
2. Command Center UI panel
3. Assignment cards with round visualization
4. Real-time progress updates
5. Create/cancel/reassign UI forms

**Optional Phase 2.5:**
1. Background jobs (cron setup)
2. Auto-generate open rounds daily
3. Close expired rounds every 5 minutes

---

## Quick Reference

| Need | Endpoint |
|------|----------|
| Set schedule | `PUT /settings/patrol` |
| Preview assignment | `POST /assignments/preview` |
| Create assignment | `POST /assignments` |
| List assignments | `GET /assignments` |
| Cancel assignment | `POST /assignments/:id/cancel` |
| Record scan | `POST /scans` |
| Check progress | `GET /assignments` |

---

**Both phases complete and production-ready!** 🎉  
Backend fully operational and ready for Phase 3 frontend integration.
