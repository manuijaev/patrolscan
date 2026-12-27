# Phase 1 Quick Reference Card

## What Changed

| Feature | Before | After |
|---------|--------|-------|
| Max schedule | 12 hours | 24 hours (24/7 supported) |
| Leftover time | Dropped | Creates partial final slot |
| Timezone | Mixed (local + manual) | Consistent (Africa/Nairobi) |
| Grace period | Not supported | Configurable (default 10 min) |
| Settings API | 2 separate calls | 1 unified transaction |

## New API Endpoint

```bash
PUT /api/settings/patrol
```

```json
{
  "patrolMode": "SCHEDULED|FREE",
  "scheduleConfig": {
    "startTime": "HH:MM",
    "endTime": "HH:MM",
    "frequencyMinutes": 15-480,
    "graceMinutes": 0-frequency
  }
}
```

## Quick Tests

```bash
# Run automated tests
cd patrol-backend && node test-phase1.js

# Expected: 10/10 tests passing
```

## Schedule Examples

### 24/7 Operation
```json
{
  "startTime": "00:00",
  "endTime": "00:00",
  "frequencyMinutes": 60
}
// Result: 24 hourly slots
```

### Overnight Shift
```json
{
  "startTime": "20:00",
  "endTime": "06:00",
  "frequencyMinutes": 90
}
// Result: 7 slots (includes 60-min partial)
```

### Day Shift
```json
{
  "startTime": "08:00",
  "endTime": "17:00",
  "frequencyMinutes": 60
}
// Result: 9 hourly slots
```

## Validation Rules

- ✅ Frequency: 15-480 minutes
- ✅ Grace: 0 to (frequency - 1) minutes
- ✅ Max slots: 100
- ✅ 24-hour schedules allowed
- ✅ Overnight schedules allowed

## Migration Status

```sql
-- Applied: add-grace-minutes-to-schedule-configs.sql
ALTER TABLE schedule_configs ADD COLUMN grace_minutes INTEGER DEFAULT 10;
ALTER TABLE schedule_configs ADD CONSTRAINT one_config_per_admin UNIQUE (admin_id);
```

✅ Migration applied successfully

## Backend Status

```bash
cd patrol-backend && npm start
# Server: http://localhost:5000
# Database: PostgreSQL (patrol_dashboard)
```

✅ Backend running

## Next: Phase 2

- Create assignments table
- Create patrol_rounds table
- Create round_checkpoints table
- Implement scan-to-round matching
- Add background jobs

## Files to Review

| Purpose | File |
|---------|------|
| Implementation details | `PHASE1-IMPLEMENTATION-COMPLETE.md` |
| Full documentation | `PHASE1-COMPLETE-SUMMARY.md` |
| Quick reference | `PHASE1-QUICK-REFERENCE.md` (this file) |
| Test suite | `patrol-backend/test-phase1.js` |

## Support

All Phase 1 changes are backward compatible. Existing code continues to work.

---

**Status**: ✅ Phase 1 Complete  
**Ready for**: Phase 2 Implementation
