# Assignments Redesign - Implementation Progress

**Branch**: `feature/assignments-redesign`  
**Date**: December 27, 2026  
**Status**: Backend Complete, Frontend In Progress

---

## ✅ Completed

### Backend (100%)

1. **Utilities Created**:
   - ✅ `/patrol-backend/src/utils/assignment-validator.js` - Validation logic
   - ✅ `/patrol-backend/src/utils/round-rebuilder.js` - Round rebuilding logic

2. **API Endpoint**:
   - ✅ PATCH `/api/assignments/:id` - Update assignment
   - ✅ Status-based field validation
   - ✅ Overlap checking
   - ✅ 24-hour duration validation
   - ✅ Round rebuilding on edit
   - ✅ Activity logging

3. **Routes**:
   - ✅ Added PATCH route to assignments.routes.js

### Frontend (40%)

1. **Utilities Created**:
   - ✅ `/src/utils/timezone.js` - Nairobi timezone formatting

2. **Components Created**:
   - ✅ `/src/components/assignments/EditAssignmentPanel.jsx` - Edit panel (desktop + mobile)

---

## 🚧 In Progress

### Frontend List View

Need to create:

1. **Compact List Component** (`/src/components/assignments/AssignmentsList.jsx`):
   - Table-like layout with one row per assignment
   - Columns: Guard, Date/Time Range, Progress, Status, Actions
   - Hover effects
   - Click to expand details

2. **Assignment Row Component** (`/src/components/assignments/AssignmentRow.jsx`):
   - Guard name
   - Date range in Nairobi time (27 Dec 09:38 - 31 Dec 09:37)
   - Progress display:
     - FREE: "X scans today"
     - SCHEDULED: "Round 2/3 • Next: Gate A in 15 min"
   - Status badge
   - Edit button + ⋯ menu

3. **Page Redesign** (`/src/pages/UpcomingAssignments.jsx`):
   - Tab navigation (Active, Upcoming, Ended, Cancelled)
   - Opens on "Active" tab
   - Replace card grid with list
   - Integrate EditAssignmentPanel

---

## 📋 TODO

### Frontend Components

- [ ] Create `AssignmentsList.jsx`
- [ ] Create `AssignmentRow.jsx`
- [ ] Update `UpcomingAssignments.jsx`:
  - [ ] Add tab navigation
  - [ ] Replace grid with list
  - [ ] Add edit panel integration
  - [ ] Update progress display logic
  - [ ] Update date/time formatting
- [ ] Update `AssignmentCard.jsx` (keep for compatibility or remove)

### Progress Display Logic

- [ ] FREE mode: Count scans today only (not all time)
- [ ] SCHEDULED mode: Show current round and next checkpoint
- [ ] Remove percentage and x/y format from FREE mode
- [ ] Calculate time remaining for next checkpoint

### Handover History Display

- [ ] Decide where to show handovers (edit panel? details modal?)
- [ ] Format: "Handover: John → Mary at 27 Dec 14:30"
- [ ] Don't show as "cancelled"

### Testing

- [ ] Manual test: Edit upcoming assignment
- [ ] Manual test: Edit active assignment
- [ ] Manual test: Edit ended assignment
- [ ] Manual test: 24+ hour validation
- [ ] Manual test: Overlap detection
- [ ] Manual test: FREE mode display
- [ ] Manual test: SCHEDULED mode display
- [ ] API test: All PATCH scenarios
- [ ] Mobile responsiveness test

---

## 🔧 Backend Implementation Details

### Validation Rules Implemented

```javascript
// Status-based permissions
{
  upcoming: ['guardId', 'startsAt', 'endsAt', 'checkpointIds', 'notes'],
  in_progress: ['endsAt', 'checkpointIds', 'notes'],
  completed: ['notes'],
  cancelled: ['notes']
}

// Duration validation
- Blocks > 24 hours for new/edited shifts
- Warns if shift spans multiple days

// Overlap detection
- Checks guard's other assignments
- Prevents double-booking
```

### Round Rebuilding Logic

```javascript
// What gets kept:
- Past rounds (ended before now)
- Current round if has scans

// What gets deleted:
- Future rounds with no scans
- Obsolete rounds after time/checkpoint changes

// What gets created:
- New future rounds based on updated schedule
- Rounds for newly added time periods
```

### Activity Logging

Every edit is logged with:
- Actor ID and role
- Changes made (from/to values)
- Rounds rebuilt (deleted/created/kept counts)
- Timestamp

---

## 🧪 Testing Instructions

### Test Backend API

**Setup**:
1. Start backend: `cd patrol-backend && npm run dev`
2. Use Postman/Bruno to test endpoints

**Test 1: Update Upcoming Assignment**
```http
PATCH http://localhost:5000/api/assignments/42
Authorization: Bearer {{token}}
Content-Type: application/json

{
  "endsAt": "2026-12-28T20:00:00+03:00",
  "checkpointIds": [1, 2, 3],
  "notes": "Extended shift"
}
```

**Expected**: 200 OK with updated assignment and rebuild stats

**Test 2: 24+ Hour Validation**
```http
PATCH http://localhost:5000/api/assignments/42

{
  "endsAt": "2026-12-29T12:00:00+03:00"
}
```

**Expected**: 400 Bad Request with duration error

**Test 3: Status Permission**
```http
PATCH http://localhost:5000/api/assignments/43
# Active assignment

{
  "guardId": 6
}
```

**Expected**: 400 Bad Request ("Cannot change guard for active assignments")

### Test Frontend (When Complete)

1. Start frontend: `npm run dev`
2. Login as admin
3. Navigate to Assignments page
4. Test edit panel opens/closes
5. Test field validation
6. Test save functionality
7. Verify list updates after save

---

## 📝 Notes

### Design Decisions Made

1. **24-Hour Limit**: Hard block on backend, enforced during edit
2. **Guard Changes**: Must use Reassign (not edit) for active assignments
3. **Round Preservation**: Never delete rounds with scans
4. **Timezone**: All displays in Africa/Nairobi, stored as UTC
5. **Mobile Edit**: Full screen (not bottom sheet) for more space

### Open Questions

1. **Handover Display**: Where should handover history show?
   - Recommendation: In edit panel as read-only history section

2. **Round Rebuild Notification**: Show toast with rebuild stats?
   - Recommendation: Yes, brief success message with counts

3. **Optimistic Updates**: Update UI immediately or wait?
   - Recommendation: Wait for server (data integrity over speed)

---

## 🚀 Next Steps

1. Create `AssignmentRow.jsx` with compact layout
2. Create `AssignmentsList.jsx` wrapper
3. Update `UpcomingAssignments.jsx` with tabs and list
4. Test all scenarios
5. Create comprehensive test report
6. Request review before merging

---

## 📦 Files Created/Modified

### New Files
- `/patrol-backend/src/utils/assignment-validator.js`
- `/patrol-backend/src/utils/round-rebuilder.js`
- `/src/utils/timezone.js`
- `/src/components/assignments/EditAssignmentPanel.jsx`
- `ASSIGNMENTS-REDESIGN-SPEC.md`
- `ASSIGNMENTS-REDESIGN-PROGRESS.md` (this file)

### Modified Files
- `/patrol-backend/src/controllers/assignments.controller.js` (added updateAssignment)
- `/patrol-backend/src/routes/assignments.routes.js` (added PATCH route)

### Not Yet Modified
- `/src/pages/UpcomingAssignments.jsx` (pending redesign)
- `/src/components/assignments/AssignmentCard.jsx` (may be replaced)

---

**Current Branch**: `feature/assignments-redesign` (NOT MERGED TO MASTER)  
**Safe to test**: Yes (separate branch, no production impact)  
**Ready for review**: Not yet (frontend incomplete)
