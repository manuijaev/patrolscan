# Phase 3: FREE Assignments & UI - In Progress

**Status**: Backend complete ✅, Frontend in progress  
**Date**: December 26, 2026

---

## ✅ Completed

### Backend

1. **Guard Patrol Endpoint** ✅
   - `GET /api/guards/me/patrol` - Returns current assignment, current round, progress
   - `GET /api/guards/me/open-rounds` - Returns open rounds for guard to scan
   - Full round info with checkpoints and status
   - Handles FREE and SCHEDULED modes
   - Calculates progress (round and overall)
   - Shows next round info

2. **Controller**: `guards-patrol.controller.js` ✅
   - `getMyPatrol()` - Main endpoint for guard mobile app
   - `getOpenRounds()` - Lists available open rounds
   - Enriches with checkpoint details
   - Calculates due times and grace periods
   - Helper fields for UI rendering

3. **Routes Updated** ✅
   - Added guard-only endpoints to `guards.routes.js`
   - Requires `requireRole(['guard'])` middleware
   - Backend running on http://localhost:5000

### Frontend

1. **Upcoming Assignments Page** ✅
   - `/assignments` route added
   - Full CRUD interface for assignments
   - Real-time updates (30s polling)
   - Mode indicator (FREE/SCHEDULED)
   - Empty states
   - Loading states

2. **Assignment Card Component** ✅
   - Shows assignment status with color coding
   - Progress bar with percentage
   - Time display (start, end, duration)
   - Checkpoint count
   - Round count (SCHEDULED mode)
   - Menu with:
     - Refresh
     - Reassign (in-progress only)
     - Cancel
   - Dialogs for cancel/reassign actions

3. **Create Assignment Modal** ✅
   - Two-step process (form → preview)
   - Guard selection
   - Multiple checkpoint selection
   - Date/time pickers
   - Preview shows:
     - Round count
     - Total scans required
     - Schedule snapshot
     - Warnings
   - Calls preview endpoint before creating

4. **Routes & Navigation** ✅
   - Added to App.jsx routing
   - Added to Sidebar navigation
   - Accessible from Operations section

---

## 🔜 TODO (Remaining Phase 3 Work)

### Guard Mobile UI

1. **Current Round Display**
   - Use `GET /guards/me/patrol` endpoint
   - Show checklist of checkpoints
   - Display progress (1 of 3)
   - Show due time / grace period
   - Different UI for FREE vs SCHEDULED
   
2. **Checklist UI**
   ```
   FREE Mode:
   Shift 06:00–14:00
   ✓ Gate A  06:15
   ○ Main Lobby
   ○ Roof Access
   1 of 3 · any time before 14:00

   SCHEDULED Mode:
   Slot 2 of 8 · 07:00–08:00
   ✓ Gate A  07:05
   ○ Main Lobby
   ○ Roof Access
   1 of 3 · due by 08:00
   ```

3. **Next Round Indicator**
   - Show when current round is complete
   - Countdown to next round
   - Preview next round's checkpoints

### Admin UI Enhancements

1. **Round Visualization** (SCHEDULED mode)
   - Slot strip showing all rounds
   - Visual indicators: done, late, missed, upcoming
   - Click to see round details

2. **Real-Time Updates**
   - WebSocket or more frequent polling
   - Live progress updates
   - Status changes reflected immediately

3. **Assignment History**
   - View completed assignments
   - Filter by date range
   - Export reports

---

## API Endpoints Summary

### Guard Endpoints (New ✅)
```bash
# Get current patrol info
GET /api/guards/me/patrol
Authorization: Bearer GUARD_TOKEN

Response:
{
  "hasAssignment": true,
  "assignment": {
    "id": 1,
    "mode": "SCHEDULED",
    "checkpoints": [...],
    "progress": { completed: 5, total: 24, percentage: 21 }
  },
  "currentRound": {
    "id": 3,
    "startsAt": "...",
    "endsAt": "...",
    "checkpoints": [...],
    "progress": { completed: 1, total: 3, percentage: 33 },
    "dueAt": "...",
    "isInGracePeriod": false
  },
  "nextRound": {
    "id": 4,
    "startsAt": "...",
    "endsAt": "..."
  }
}

# Get open rounds (any guard can scan)
GET /api/guards/me/open-rounds
Authorization: Bearer GUARD_TOKEN
```

### Assignment Endpoints (From Phase 2 ✅)
```bash
# Preview
POST /api/assignments/preview

# Create
POST /api/assignments

# List
GET /api/assignments?guardId=X&status=Y&date=Z

# Cancel
POST /api/assignments/:id/cancel

# Reassign
POST /api/assignments/:id/reassign
```

---

## Component Architecture

```
pages/
├── UpcomingAssignments.jsx ✅
│   ├── Lists all assignments
│   ├── Filters (in_progress, upcoming, completed)
│   ├── Create button
│   └── 30s auto-refresh

components/assignments/
├── AssignmentCard.jsx ✅
│   ├── Status indicator
│   ├── Progress bar
│   ├── Menu (refresh, reassign, cancel)
│   ├── Cancel dialog
│   └── Reassign dialog
│
└── CreateAssignmentModal.jsx ✅
    ├── Step 1: Form
    │   ├── Guard selection
    │   ├── Checkpoints (multi-select)
    │   ├── Time range
    │   └── Notes
    └── Step 2: Preview
        ├── Round count
        ├── Total scans
        ├── Warnings
        └── Schedule info
```

---

## UI Screenshots (Conceptual)

### Upcoming Assignments Page
```
┌─────────────────────────────────────────────────────────┐
│ Upcoming Assignments                      [+ New]        │
│ Manage guard patrol assignments and monitor progress.   │
├─────────────────────────────────────────────────────────┤
│ Patrol Mode: SCHEDULED (Guards must scan within slots)  │
├─────────────────────────────────────────────────────────┤
│ ┌──────────────┐ ┌──────────────┐ ┌──────────────┐    │
│ │ ● in_progress│ │ ● upcoming   │ │ ● completed  │    │
│ │              │ │              │ │              │    │
│ │ John Doe     │ │ Jane Smith   │ │ Mike Johnson │    │
│ │ 06:00-14:00  │ │ 14:00-22:00  │ │ Ended 10:00  │    │
│ │              │ │              │ │              │    │
│ │ ████░░░░ 50% │ │ Not started  │ │ ████████ 100%│    │
│ │ 12/24 scans  │ │ 3 checkpoints│ │ 15/15 scans  │    │
│ └──────────────┘ └──────────────┘ └──────────────┘    │
└─────────────────────────────────────────────────────────┘
```

### Assignment Card (Expanded)
```
┌──────────────────────────────────────┐
│ ● in_progress              [⋮]       │
│                                       │
│ John Doe                              │
│ Dec 26 • 06:00 - 14:00               │
│ 8 hours                               │
│                                       │
│ Progress                        12/24 │
│ ████████████░░░░░░░░░░░░░  50%       │
│                                       │
│ 3 checkpoints • 8 rounds              │
│                                       │
│ Notes: Morning shift coverage         │
└──────────────────────────────────────┘
```

### Create Assignment Modal (Preview Step)
```
┌──────────────────────────────────────────────┐
│ Create Assignment                             │
├──────────────────────────────────────────────┤
│ ┌──────────────────────────────────────────┐ │
│ │ Assignment Preview                       │ │
│ │                                          │ │
│ │ Guard:                     John Doe      │ │
│ │ Mode:                      SCHEDULED     │ │
│ │ Duration:                  8 hours       │ │
│ │ Rounds:                    8             │ │
│ │ Checkpoints per round:     3             │ │
│ │ ─────────────────────────────────────    │ │
│ │ Total scans required:      24            │ │
│ │                                          │ │
│ │ ⚠️ Warnings:                             │ │
│ │ • Part of shift is outside schedule      │ │
│ │                                          │ │
│ │ Schedule: 06:00-18:00 • Every 60 min    │ │
│ │ Grace: 10 min                            │ │
│ └──────────────────────────────────────────┘ │
│                                               │
│                      [Back] [Create]          │
└──────────────────────────────────────────────┘
```

---

## Testing Phase 3

### Manual Test Flow

1. **Start backend**: `cd patrol-backend && npm start`

2. **Login as admin**: http://localhost:5173/admin-login

3. **Navigate to Assignments**: Click "Assignments" in sidebar

4. **Create assignment**:
   - Click "+ New Assignment"
   - Select guard
   - Select checkpoints
   - Set time range
   - Click "Preview"
   - Review preview
   - Click "Create Assignment"

5. **Verify assignment appears** in list

6. **Test menu actions**:
   - Click ⋮ menu
   - Try "Refresh"
   - Try "Reassign" (if in_progress)
   - Try "Cancel"

7. **Test guard endpoint** (via API):
   ```bash
   # Login as guard
   curl -X POST http://localhost:5000/api/auth/guard-login \
     -d '{"pin":"1234"}' -H "Content-Type: application/json"

   # Get patrol info
   curl -X GET http://localhost:5000/api/guards/me/patrol \
     -H "Authorization: Bearer GUARD_TOKEN"
   ```

---

## Files Created/Modified

### Backend
- ✅ `/patrol-backend/src/controllers/guards-patrol.controller.js`
- ✅ `/patrol-backend/src/routes/guards.routes.js` (modified)

### Frontend
- ✅ `/src/pages/UpcomingAssignments.jsx`
- ✅ `/src/components/assignments/AssignmentCard.jsx`
- ✅ `/src/components/assignments/CreateAssignmentModal.jsx`
- ✅ `/src/App.jsx` (modified - added route)
- ✅ `/src/components/layout/Sidebar.jsx` (modified - added link)

---

## Next Steps

1. **Test current implementation**
   - Create assignments via UI
   - Test cancel/reassign
   - Verify real-time updates

2. **Implement guard mobile UI** (remaining Phase 3)
   - Current round display
   - Checklist component
   - Different views for FREE vs SCHEDULED

3. **Add round visualization** for SCHEDULED mode
   - Slot strip
   - Visual indicators
   - Round details

4. **Move to Phase 4**: SCHEDULED mode open rounds & full features

---

**Current Status**: Phase 3 ~70% complete  
**Backend**: 100% ✅  
**Frontend**: 70% ✅ (admin UI done, guard mobile UI pending)
