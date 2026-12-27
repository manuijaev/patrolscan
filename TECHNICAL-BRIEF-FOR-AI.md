# PatrolScan Technical Brief - Current State & Issues

## System Overview
**PatrolScan** is a security guard patrol management system with:
- **Backend:** Node.js/Express + PostgreSQL
- **Frontend:** React (mobile-first PWA for guards, responsive web for admins)
- **Deployment:** Railway (auto-deploy from GitHub)
- **Timezone:** Africa/Nairobi (EAT - UTC+3)

## Core Functionality

### Two Patrol Modes

#### 1. **FREE Mode**
- Guards scan checkpoints anytime during their shift
- No scheduled slots/rounds
- Can scan same checkpoint multiple times
- Progress = "X checkpoints visited" (not rounds)
- Example: Shift 08:00-16:00, guard scans whenever they want

#### 2. **SCHEDULED Mode**
- Guards must scan during specific time slots (rounds)
- Each round has: `startsAt`, `endsAt`, `graceMinutes` (e.g., 10 min grace period)
- Example: Round 1: 02:15 PM - 02:30 PM (grace until 02:40 PM)
- If current time > grace end → round is **MISSED**, show next round
- Progress = "Round 3 of 4" or "Slot 3 of 4"

### Database Schema (Key Tables)

```sql
-- Assignments: Link guard to checkpoints with time window
assignments (
  id, guardId, adminId, startsAt, endsAt, 
  mode ('FREE' | 'SCHEDULED'), status, notes
)

-- Rounds: Time slots for SCHEDULED mode
patrol_rounds (
  id, assignmentId, startsAt, endsAt, 
  graceMinutes, status
)
-- Note: No 'slotNumber' column - calculate dynamically!

-- Round-Checkpoint junction (composite PK, no 'id' column!)
round_checkpoints (
  round_id, checkpoint_id, -- PRIMARY KEY
  scan_id, on_time, scanned_at
)

-- Scans: Every checkpoint scan recorded here
scans (
  id, guardId, checkpointId, result ('passed'|'failed'),
  scannedAt, location, isAlert, alertAcknowledged
)
```

## Current Issues & Recent Fixes

### ✅ FIXED Issues

1. **Production 500 Error**
   - **Issue:** `RoundCheckpoint.id does not exist` - tried to `ORDER BY id`
   - **Fix:** Changed to `ORDER BY checkpointId` (no id column, composite PK)

2. **Alert Notifications Persisting**
   - **Issue:** SOS alerts reappeared after acknowledgment on every login
   - **Fix:** Filter `alertAcknowledged !== true` in `getAlerts()` endpoint

3. **Grace Period Not Working**
   - **Issue:** Expired slots showed as "current" (e.g., slot ended 02:30 PM + 10 min grace = 02:40 PM, but at 14:26 still showed as current)
   - **Fix:** Changed from `endsAt >= now` to properly check `now <= (endsAt + graceMinutes)`
   
   ```javascript
   // Before (WRONG)
   where: { endsAt: { [Op.gte]: now } }
   
   // After (CORRECT)
   const potentialRounds = await PatrolRound.findAll({
     where: { startsAt: { [Op.lte]: now } }
   })
   const currentRound = potentialRounds.find(round => {
     const graceEnd = new Date(round.endsAt.getTime() + round.graceMinutes * 60000)
     return now <= graceEnd
   })
   ```

4. **Slot Display "Slot 1 of 0"**
   - **Issue:** `totalRounds` not calculated, `slotNumber` not sent
   - **Fix:** Added dynamic calculation:
   ```javascript
   const totalRounds = allRounds.length
   const currentSlotNumber = sortedRounds.findIndex(r => r.id === currentRound.id) + 1
   ```

5. **Scans Today Count Wrong**
   - **Issue:** Only counted scans for assigned checkpoints
   - **Fix:** Count ALL successful scans by guard today:
   ```javascript
   // Before: checkpointId: { [Op.in]: assignedCheckpointIds }
   // After: Removed checkpoint filter entirely
   ```

6. **Multiple Scans Blocked**
   - **Issue:** Scan-matcher prevented scanning same checkpoint twice
   - **Fix:** Removed `if (roundCheckpoint.scanId !== null) continue` check

7. **Scan Validation Wrong**
   - **Issue:** Showed "Scan did not meet requirements" for successful scans
   - **Fix:** Changed from `result === 'passed' && designated === true` to `result === 'passed' || result !== 'failed'`

8. **Scanner Stuck After Scan**
   - **Issue:** Scanner didn't auto-close or redirect after successful scan
   - **Fix:** Added auto-close + navigate to dashboard with refresh flag

### ⚠️ REMAINING ISSUES

#### **Issue A: Dashboard Not Updating Dynamically**

**Symptoms (from screenshots):**
1. Admin dashboard shows "John weru: Round 4/4" but time window passed
2. Shows "Next: Gate f in 6 min" but scan history shows last scan at 14:22, it's now 14:26+
3. Assignment time is 13:31 - 14:31 (already ended)

**Problem Analysis:**
- Assignment status should be "ended" or "completed", not "in_progress"
- Backend calculates `nextCheckpoint` and `timeToNext` in `getAssignmentDisplayFields()`
- This calculation is based on current round, but current round detection may be stale
- Dashboard doesn't refresh frequently enough to show real-time updates

**Expected Behavior:**
- At 14:31: Assignment ends, status → "ended" or "completed"
- At 14:26: Since assignment window ended, should show "Completed" or "Shift Ended"
- Should NOT show "Round 4/4" or "Next: Gate f in 6 min"

**Data from Report:**
- 9 scans total today (all passed)
- Last scan: 14:22
- Assignment: 13:31 - 14:31 (1 hour shift)
- Current time: ~14:43 (from report generation time)

#### **Issue B: Assignment Status Not Transitioning**

**Problem:** Assignment still shows as "ACTIVE" / "IN PROGRESS" after shift end time

**Root Cause:** Need to check:
1. Is there a background job that updates assignment statuses?
2. Does the status update happen on API fetch or via scheduled job?
3. Backend logic in `getAssignments()` or `getMyPatrol()` should check if `endsAt < now` and update status

**Expected Logic:**
```javascript
const now = new Date()
if (assignment.endsAt < now && assignment.status === 'in_progress') {
  // Update status to 'ended' or 'completed'
  await Assignment.update(
    { status: allCheckpointsVisited ? 'completed' : 'ended' },
    { where: { id: assignment.id } }
  )
}
```

## Code Locations

### Backend Controllers
- `/patrol-backend/src/controllers/guards-patrol.controller.js` - Guard mobile API (`/guards/me/patrol`)
- `/patrol-backend/src/controllers/assignments.controller.js` - Admin assignments API
- `/patrol-backend/src/controllers/scans.controller.js` - Scan recording & validation
- `/patrol-backend/src/utils/scan-matcher.js` - Match scans to rounds
- `/patrol-backend/src/utils/rounds.js` - Round generation & status updates

### Frontend Components
- `/src/pages/GuardDashboard.jsx` - Guard mobile dashboard
- `/src/pages/ScanQR.jsx` - QR scanner page
- `/src/components/guard/ScheduledAssignmentCard.jsx` - Guard's assignment display
- `/src/components/assignments/AssignmentRow.jsx` - Admin's assignment list row
- `/src/components/assignments/AssignmentCard.jsx` - Admin's assignment card

### Key API Endpoints
- `GET /guards/me/patrol` - Guard's current patrol data
- `GET /assignments` - List all assignments (admin)
- `GET /assignments/:id/rounds` - Get rounds for assignment
- `POST /scans/record` - Submit checkpoint scan
- `GET /scans/alerts` - Get unacknowledged alerts

## Recent Changes (Deployed)

### Commits (in order):
1. `bf8f26d` - Fix persistent alert notifications
2. `e4617fe` - Fix prod 500 error (RoundCheckpoint.id)
3. `86d98bb` - Fix scan logic (grace period, slot numbers, scans count)
4. `bf4a9c8` - Fix scan result validation and auto-redirect
5. `5ac20d8` - Add auto-refresh to guard dashboard

### Auto-Refresh Implementation
- Guard dashboard refreshes every 30 seconds
- Refreshes on visibility change (tab focus)
- Refreshes after navigation from scan page
- **But:** Admin dashboard may not have similar refresh logic

## What Needs Investigation

1. **Assignment Status Transitions**
   - How/when does `in_progress` → `ended`/`completed` happen?
   - Is there a cron job or is it calculated on-the-fly?
   - Check `updateRoundStatus()` in `rounds.js`

2. **Admin Dashboard Refresh**
   - Does admin dashboard poll for updates?
   - Are assignments cached client-side?
   - Check if `onRefresh()` is called automatically

3. **Current Round Calculation**
   - In `getAssignmentDisplayFields()`, is grace period check correct?
   - Are rounds sorted by `startsAt` before finding current?

4. **Time Zone Consistency**
   - All times stored in UTC in database
   - Frontend displays in Africa/Nairobi (EAT)
   - Ensure backend calculations use UTC, frontend displays EAT

## Recommendations for Next Steps

1. **Add Assignment Status Auto-Update**
   - On every `/assignments` or `/guards/me/patrol` request, check if assignment has ended
   - Update status if `now > endsAt`

2. **Fix Admin Dashboard Stale Data**
   - Add auto-refresh to admin assignments page (like guard dashboard)
   - Refresh every 30 seconds OR on visibility change

3. **Improve Current Round Detection**
   - Ensure grace period logic is consistent everywhere
   - Add logging to track when rounds transition states

4. **Add Real-Time Updates (Future)**
   - Consider WebSocket for live assignment/scan updates
   - Or implement Server-Sent Events (SSE) for notifications

## Testing Checklist

After any fixes, test:
- [ ] Create SCHEDULED assignment (1 hour, 4 rounds, 10 min grace)
- [ ] Guard scans during round → Should see "Round X of 4"
- [ ] Wait until grace period expires → Should move to next round
- [ ] Wait until shift ends → Status should change to "ended"/"completed"
- [ ] Admin dashboard should reflect changes within 30 seconds
- [ ] "Next: checkpoint" should update or disappear when shift ends

## Contact & Deployment
- GitHub: github.com/manuijaev/patrolscan.git
- GitHub: github.com/varilguide-lang/patrolscan.git
- Deployment: Railway (auto-deploys from master branch)
- Database: PostgreSQL on Railway

---

**Last Updated:** 27 Dec 2026
**Current Production State:** Mostly functional, needs assignment status auto-update fix
