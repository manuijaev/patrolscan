# Phase 2 Quick Reference

## Status: ✅ Complete

---

## New Tables

| Table | Purpose |
|-------|---------|
| `assignments` | Time-bound guard shifts |
| `assignment_checkpoints` | Links checkpoints to shifts |
| `patrol_rounds` | Individual rounds in shifts |
| `round_checkpoints` | Checkpoint requirements per round |
| `scans` (updated) | Added client_scan_id, flag, received_at |

---

## API Endpoints

### Assignments

```bash
# Preview
POST /api/assignments/preview
{ guardId, checkpointIds[], startsAt, endsAt }

# Create
POST /api/assignments
{ guardId, checkpointIds[], startsAt, endsAt, notes }

# List
GET /api/assignments?guardId=X&status=Y&date=Z

# Cancel
POST /api/assignments/:id/cancel
{ reason }

# Reassign
POST /api/assignments/:id/reassign
{ newGuardId, notes }
```

### Scans (Updated)

```bash
POST /api/scans
{
  checkpointId,
  latitude,
  longitude,
  accuracy,
  scannedAt,
  clientScanId  # UUID for deduplication
}
```

---

## How Rounds Work

### FREE Mode
- **1 round** per assignment
- Covers entire shift
- Scan anytime
- No grace period

### SCHEDULED Mode
- **Multiple rounds** (1 per slot)
- Each has time window
- Grace period (default 10 min)
- Scan marked on_time or late

---

## Scan Matching

**Priority:**
1. Guard's own round
2. Open round
3. Earliest end time

**Flags:**
- `duplicate` - Already scanned
- `off_route` - Not in assignment
- `not_your_assignment` - Wrong guard
- `outside_window` - Outside time + grace

---

## Status Values

### Round Status
- `pending` - Not closed, not all scanned
- `completed` - All scanned on time
- `completed_late` - All scanned, some late
- `partial` - Closed with some scanned
- `missed` - Closed with none scanned
- `cancelled` - Cancelled by supervisor

### Assignment Status
- `upcoming` - Not started
- `in_progress` - Currently active
- `completed` - All rounds completed
- `partial` - Some rounds missed/partial
- `missed` - All rounds missed
- `cancelled` - Cancelled by supervisor

---

## Example Flow

```bash
# 1. Configure schedule (Phase 1)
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

# 2. Preview assignment
POST /api/assignments/preview
{
  "guardId": 2,
  "checkpointIds": ["cp-123", "cp-456"],
  "startsAt": "2026-12-26T06:00:00Z",
  "endsAt": "2026-12-26T18:00:00Z"
}

# Response: 12 rounds, 2 checkpoints each = 24 total scans

# 3. Create assignment
POST /api/assignments
{ same body as preview }

# 4. Guard scans
POST /api/scans (as guard)
{
  "checkpointId": "cp-123",
  "latitude": -1.286389,
  "longitude": 36.817223,
  "accuracy": 10,
  "clientScanId": "uuid-here"
}

# Response: Matched to round 1, marked on_time

# 5. Check progress
GET /api/assignments
# Returns: { completed: 1, total: 24, percentage: 4.2 }
```

---

## Key Files

| File | Purpose |
|------|---------|
| `utils/rounds.js` | Round generation |
| `utils/scan-matcher.js` | Scan matching logic |
| `utils/slot-to-round.js` | Slot conversion |
| `controllers/assignments.controller.js` | Assignment API |
| `controllers/scans.controller.js` | Updated scan handling |

---

## Migration

```bash
cd patrol-backend
PGPASSWORD=admin123 psql -h localhost -U admin -d patrol_dashboard \
  -f migrations/create-assignments-and-rounds-tables.sql
```

✅ Applied successfully

---

## Backend Running

```
http://localhost:5000
✅ All endpoints active
✅ Scan matching operational
✅ Assignment creation working
```

---

## Next: Phase 3

- Guard endpoint: `GET /guards/me/patrol`
- Command Center UI
- Assignment cards with progress
- Real-time updates

---

**Phase 2 Complete!**  
Backend ready for Phase 3 frontend integration.
