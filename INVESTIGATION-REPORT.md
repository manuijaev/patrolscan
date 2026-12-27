# Assignment Data Accuracy — Investigation Report
**Branch:** `fix/assignment-data-accuracy`  
**Date:** 27 Dec 2026, ~22:55 EAT  
**Live URL:** https://patrolscan-production-af558a2c.up.railway.app  
**Frontend:** https://patrolscan.vercel.app

---

## 1. Which commit is live?

| Layer | Commit | Message |
|---|---|---|
| **Backend (Railway)** | `742df17` | "Add mode badges, actual scan counts, clickable round details modal for SCHEDULED assignments" |
| **Frontend (Vercel)** | `742df17` | Same — both deploy from `varilguide-lang/patrolscan` master |

The last deployment **succeeded** (`status: SUCCESS`, deployed 2026-12-27T12:13 UTC). No failed deploy to worry about.

---

## 2. Where does the backend run, and do cron jobs actually run there?

**Backend:** Railway project `intelligent-inspiration`, region Amsterdam, Node.js 26, root directory `/patrol-backend`, started via `node src/server.js`. Uses a Railway-managed PostgreSQL database (`postgres.railway.internal:5432/railway`). The `.env` `DB_HOST/DB_NAME` values are local dev overrides; in production `DATABASE_URL` is used.

**Cron jobs — yes, they run.** From the live Railway logs:

```
12:20:00  [Job] Checking for expired rounds... → Closed 1 expired round
12:30:00  [Job] Checking for expired rounds... → Closed 2 expired rounds
12:40:00  [Job] Checking for expired rounds... → Closed 1 expired round
13:00:00  [Job] Checking for expired rounds... → Closed 1 expired round
13:20:00  [Job] Checking for expired rounds... → Closed 1 expired round
14:20:00  [Job] Checking for expired rounds... → Closed 1 expired round
...
```

The job fires every 10 minutes as configured. However, `closeExpiredRounds()` has a hard-coded 60-minute extra lag — it only marks pending rounds whose `endsAt` was more than **60 minutes ago** (not `graceMinutes + 0`). This means a 15-minute slot with 10-minute grace can stay `pending` for up to 70 extra minutes after it has actually expired. That is a cron-dependency bug the spec requires to be removed.

---

## 3. John Weru's 14:22 Gate f scan — the full picture

### Assignment facts (live DB, assignment id=5)

| Field | Value |
|---|---|
| Guard | John weru (guard_id=1) |
| Checkpoint | Gate f (`cp-1798346831091-u7sqie53w`) |
| `startsAt` | 2026-12-27 **10:31:00 UTC** (= 13:31 EAT) |
| `endsAt` | 2026-12-27 **11:31:00 UTC** (= 14:31 EAT) |
| mode | SCHEDULED |
| scheduleSnapshot | startTime=07:00, endTime=18:00, freq=15 min, grace=10 min |
| Final status | `partial` |

### Round rows (live DB)

| round_id | startsAt UTC | endsAt UTC | grace_end UTC | status (DB) | scanned |
|---|---|---|---|---|---|
| 247 | 10:45 | 11:00 | 11:10 | `completed` | 1/1 |
| 248 | 11:00 | 11:15 | 11:25 | `completed_late` | 1/1 |
| 249 | 11:15 | 11:30 | 11:40 | `missed` | **0/1** |
| 250 | 11:30 | **11:31** | 11:41 | `missed` | 0/1 |

Round 250's `endsAt` is 11:31, not 11:45. It was **clipped** to the assignment end. The actual 14:30–14:45 EAT slot got cut to a 1-minute window (14:30–14:31 EAT). The supervisor was **not warned** about this misalignment, as required by the spec.

### Scan rows (live API)

| scan_id | scannedAt UTC | scannedAt EAT | result | flag | roundCheckpoint link |
|---|---|---|---|---|---|
| `scan-1798368611313` | 10:50:10 | **13:50** | passed | null | → round 247 ✓ |
| `scan-1798369380155` | 11:02:59 | **14:02** | passed | null | → round 248 ✓ |
| `scan-1798370557386` | **11:22:36** | **14:22** | passed | null | → round **248** ✗ (should be 249) |

### Why the 14:22 scan was not linked to the 14:15 slot (round 249)

`findCandidateRounds()` in `scan-matcher.js` searches all rounds where `scanTime >= roundStart && scanTime < graceEnd` and the checkpoint row exists. At 11:22:36 UTC, two rounds qualify:

- Round 248: window 11:00–11:25 (grace) ← scan time 11:22 is **inside** this grace window
- Round 249: window 11:15–11:40 (grace) ← scan time 11:22 is also **inside** this window

The candidates are then sorted by **earliest `endsAt`**. Round 248 ends at 11:15, round 249 ends at 11:30, so **round 248 wins**.

Previously there was an "already filled" guard (`if (roundCheckpoint.scanId !== null) continue`) that would have skipped round 248 and sent the scan to round 249. That guard was deliberately removed in a prior commit ("SCAN-LOGIC-FIXES.md — allow duplicate scans in FREE mode"). The intent was correct for FREE mode (a guard can scan the same checkpoint multiple times), but the removal was applied globally — it also broke SCHEDULED mode, where each slot should only receive one scan per checkpoint, and a scan that falls in a slot's grace window should not displace an already-filled slot.

**Result:** The 14:22 scan overwrote round 248's existing scan record. Round 249 remained at 0/1 → `missed`. The assignment shows `partial` (2 of 4 done) instead of the correct **3 done, 1 missed**.

---

## 4. Are timestamp columns timezone-aware?

Yes. All timestamp columns in `assignments`, `patrol_rounds`, `round_checkpoints`, and `scans` are `timestamp with time zone` (Postgres `timestamptz`), confirmed by `information_schema` query. The DB server `TimeZone = Africa/Nairobi`, but because `timestamptz` stores UTC internally and Sequelize uses no `dialectOptions.timezone`, all Sequelize reads/writes are unambiguous UTC. The app-level Nairobi conversion (hard-coded `+3h` offset or `date-fns-tz`) is consistent. No timezone correctness issues.

---

## 5. Data flow bugs to fix

### Bug 1 — Scan matcher: wrong slot priority in SCHEDULED mode (the 14:22 root cause)

The matcher must prefer the slot that **starts** closest to the scan time, not the slot that **ends** earliest. For SCHEDULED mode: skip already-filled slots so the scan goes to the next unfilled slot it falls in, not to whichever filled slot also technically overlaps.

### Bug 2 — Missed slots depend on cron

`closeExpiredRounds()` uses a hard-coded 60-minute lag instead of each round's actual `graceMinutes`. Missed status must be computable on every read without waiting for cron.

### Bug 3 — Slot clipping not warned

`createRoundsFromSlots` clips the last round's `endsAt` to the assignment end without warning. The spec says: warn the supervisor when shift start/end doesn't align with slots.

### Bug 4 — GET requests mutate status

`getAssignments` and `getMyPatrol` write `upcoming→in_progress` and `in_progress→ended` transitions directly on GET. Status should be computed from facts at read time and stored only once (transitions are fine) — but these lazy-write GET patterns can cause race conditions and double-write.

### Bug 5 — `currentRound` field is active slot index, not completed count

`getAssignmentDisplayFields()` returns `currentRound = currentRoundIndex + 1` (the active slot number). `AssignmentRow.jsx` reads this as completed rounds and shows the wrong "Round X/Y".

### Bug 6 — Frontend recalculates progress

`AssignmentRow.jsx`, `AssignmentCard.jsx`, `GuardDashboard.jsx`, `ScanQR.jsx`, and `ScheduledAssignmentCard.jsx` all compute slot numbers, completion status, and progress from raw data. Per the spec all of this must come from the server.

### Bug 7 — FREE mode shows rounds/progress bar

`AssignmentCard.jsx` renders rounds timeline and progress bar for FREE mode. FREE mode must only show `scansToday: N`.

### Bug 8 — `getAssignments` endpoint uses `progress.total` as slot count

The returned `progress.total` counts checkpoint-slots (checkpoints × rounds), not done slots. The spec requires `doneSlots`, `missedSlots`, `totalSlots`, `currentSlotNumber`, `currentSlot`, `nextSlot` for SCHEDULED; `scansToday` only for FREE.

---

## 6. Existing passed scans that fit a slot but aren't linked

From the live scan data, every passed scan **does** have a `flag: null` (linked) or `flag: duplicate`. The displaced scan (`scan-1798370557386`, 14:22 EAT) shows `flag: null` — it *was* linked, but to the **wrong** slot (round 248 instead of 249). There are no orphaned unlinked scans in the current data set.

**Proposed corrections (pending your approval before any data change):**

| scan_id | Current round_checkpoint link | Proposed link |
|---|---|---|
| `scan-1798370557386` (14:22 EAT) | round_checkpoints(roundId=248) | Move to round_checkpoints(roundId=249); restore round 248 scan_id to `scan-1798369380155` |

After that correction:
- Round 247: completed (scan 10:50)
- Round 248: completed_late (scan 11:02) ← restored
- Round 249: completed_late (scan 11:22) ← corrected
- Round 250: missed (1-min clipped slot, no scan)
- Assignment status: `partial` → should become `partial` still (1 missed), but counts: **3 done, 1 missed**

The assignment `progress.completed` would change from 2 to 3.

> ⚠️ **Awaiting your approval before applying this data correction.**

---

## 7. Summary of what will be built on this branch

All changes go to `fix/assignment-data-accuracy`. Nothing is deployed until you approve.

**Backend changes:**
- `scan-matcher.js` — SCHEDULED mode: skip already-filled slots; prefer the slot that **starts** closest to (and before) the scan time
- `rounds.js` — `computeSlotStatus(round, now)` pure function that returns the correct status from facts + current time, no cron required; `closeExpiredRounds` uses per-round `graceMinutes` not 60-min blanket
- `assignments.controller.js` — `getAssignments` returns `totalSlots`, `doneSlots`, `missedSlots`, `currentSlotNumber`, `currentSlot`, `nextSlot` for SCHEDULED; `scansToday` only for FREE; removes `currentRound` active-index field; `mode` from `assignment.mode` not settings
- `slot-to-round.js` / `createRoundsFromSlots` — emit `slotAlignment` warnings when shift start/end don't land on a slot boundary
- `createAssignment` — include `slotAlignmentWarnings` in the response
- Scan on submit returns `countedForSlot` (which slot it went to) or `notCounted` (why)

**Frontend changes:**
- `AssignmentRow.jsx` — read `doneSlots/totalSlots/missedSlots` from server; remove internal calculation
- `AssignmentCard.jsx` — same; hide rounds bar for FREE mode
- `ScheduledAssignmentCard.jsx` / `FreeAssignmentCard.jsx` — guard home reads `slotNumber` from server
- `GuardDashboard.jsx` / `ScanQR.jsx` — remove `percentage` calculation for FREE; show `scansToday`
- Patrol Logs — add `slotLinkedTo` and `flag` columns
- Slot popup — show each slot's computed status from server

**Tests (real API, local DB):**
Reproduce the John Weru shift scenario and all edge cases listed in the spec.
