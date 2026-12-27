# Assignments Page Redesign Specification

**Branch**: `feature/assignments-redesign`  
**Date**: December 27, 2026  
**Status**: Implementation Ready

---

## Overview

Complete redesign of the Assignments page with compact list view, inline editing, and proper timezone handling.

---

## UI/UX Changes

### List View

**Current**: Card grid with large cards  
**New**: Compact table-like list with one row per assignment

**Columns**:
1. Guard name
2. Date/time range (full dates + times in Africa/Nairobi)
3. Mode indicator + progress
4. Status badge
5. Actions (Edit button + ⋯ menu)

### Tabs

**Replace**: Current filter buttons  
**With**: Clean tabs showing count badges

```
[Active 1] [Upcoming 0] [Ended 0] [Cancelled 3]
```

- **Active** tab opens by default
- Badge shows count for each status
- Clicking tab filters list instantly

### Progress Display

**FREE Mode**:
- Show: "X scans today" (count only)
- Hide: Progress bar, percentage, x/y format

**SCHEDULED Mode**:
- Show: "Round 2/3 • Next: Gate A in 15 min"
- Progress bar for current round
- Next checkpoint due with time remaining

### Date/Time Display

**Format**: `27 Dec 09:38 - 31 Dec 09:37`  
**Timezone**: Africa/Nairobi (always)  
**When**: Show full start AND end date + time

### Notes Display

**Current**: Shows system-generated messages  
**New**: Only show what user typed in notes field

**Handovers**:
- Don't show as "cancelled"
- Show in history section with guard names and local times
- Format: `Handover: John → Mary at 27 Dec 14:30`

---

## Edit Functionality

### New Backend Endpoint

```
PATCH /api/assignments/:id
```

**Request Body**:
```json
{
  "guardId": 123,         // Only for upcoming
  "startsAt": "...",      // Only for upcoming
  "endsAt": "...",        // For upcoming & active
  "checkpointIds": [...], // For upcoming & active
  "notes": "..."          // For all statuses
}
```

**Response**:
```json
{
  "assignment": { /* updated assignment */ },
  "rebuiltRounds": {
    "deleted": 2,
    "created": 3,
    "kept": 5
  },
  "warnings": [
    "Shift duration is 25 hours (longer than 24 hours)"
  ]
}
```

### Edit Permissions by Status

| Status | Guard | Start | End | Checkpoints | Notes |
|--------|-------|-------|-----|-------------|-------|
| **Upcoming** | ✓ | ✓ | ✓ | ✓ | ✓ |
| **Active** | ✗ | ✗ | ✓ | ✓ | ✓ |
| **Ended** | ✗ | ✗ | ✗ | ✗ | ✓ |
| **Cancelled** | ✗ | ✗ | ✗ | ✗ | ✓ |

**Guard changes**: Must use Reassign (creates new assignment)

### Edit Panel UI

**Desktop**: Side panel slides in from right (400px wide)  
**Mobile**: Full screen overlay with header

**Layout**:
```
┌─────────────────────────────┐
│ Edit Assignment         [×] │
├─────────────────────────────┤
│                             │
│ Jack Willow • started       │
│ 27 Dec, 09:38              │
│                             │
│ Ends                        │
│ [12/31/2026, 09:37 AM]  📅 │
│                             │
│ ⚠ This shift lasts 4 days.  │
│ Check the end date.         │
│                             │
│ Checkpoints                 │
│ ☑ Gate B                    │
│ ☐ Main Lobby                │
│                             │
│ Notes                       │
│ [text area...]              │
│                             │
│ To change the guard, use    │
│ Reassign, so earlier scans  │
│ stay with Jack.             │
│                             │
│ [Discard] [Save changes]    │
└─────────────────────────────┘
```

### Validation Rules

**Shift Duration**:
- Warn if > 24 hours (yellow banner)
- Block if NEW or EDIT creates > 24 hour shift
- Allow existing > 24 hour shifts to continue

**Overlap Check**:
- Same guard can't have overlapping assignments
- Server validates on save
- Returns error: "Guard already assigned 27 Dec 10:00-18:00"

**Checkpoint Validation**:
- At least 1 checkpoint required
- All checkpoints must exist and be active
- Must belong to same branch as guard

**Date Validation**:
- End must be after start
- Can't edit start time for active assignments
- Can extend end time for active assignments

### Round Rebuilding Logic

When editing assignment:

1. **Keep unchanged**:
   - All past rounds (before now)
   - Current round if active and scans exist
   - All scans and their round associations

2. **Delete**:
   - Future rounds (after now) with no scans
   - Open rounds in future time slots

3. **Rebuild**:
   - Future rounds based on new schedule
   - Open rounds for new time slots
   - Adjust checkpoint list in future rounds

**Example**:
```
Assignment edited at 10:00 AM:
- Extend end time from 6 PM to 8 PM
- Add checkpoint "Roof Access"

Result:
✓ Keep: Rounds 1-3 (6 AM, 8 AM, 10 AM) - already scanned
✓ Update: Round 4 (12 PM) - add "Roof Access" if no scans yet
✓ Create: Round 5 (2 PM), 6 (4 PM), 7 (6 PM), 8 (8 PM)
✗ Delete: Old rounds 5-6 that only went to 6 PM
```

### Activity Logging

**Log every edit**:
```javascript
{
  action: 'assignment.edit',
  actorId: req.user.id,
  actorRole: req.user.role,
  targetType: 'assignment',
  targetId: assignmentId,
  details: {
    changes: {
      endsAt: { from: '...', to: '...' },
      checkpointIds: { from: [1,2], to: [1,2,3] },
      notes: { from: 'old', to: 'new' }
    },
    rebuiltRounds: {
      deleted: 2,
      created: 4,
      kept: 3
    }
  }
}
```

---

## Menu Actions

**⋯ Menu** (three dots):
- **Edit** (opens edit panel)
- **Reassign** (existing functionality)
- **Cancel** (existing functionality with confirmation)

**Confirmation Dialogs**:
```
Cancel Assignment?

This will end Jack Willow's patrol immediately.
Any incomplete rounds will be marked as missed.

Reason (optional):
[text field]

[No, keep it] [Yes, cancel]
```

---

## Backend Implementation

### New Files

**1. `/patrol-backend/src/controllers/assignments.controller.js`**
- Add `updateAssignment` function
- Validation logic
- Round rebuilding logic
- Activity logging

**2. `/patrol-backend/src/utils/assignment-validator.js`**
- Overlap detection
- Duration validation
- Checkpoint validation
- Permission checks

**3. `/patrol-backend/src/utils/round-rebuilder.js`**
- Identify rounds to keep/delete/create
- Rebuild future rounds
- Update open rounds
- Preserve scans

### Updated Files

**1. `/patrol-backend/src/routes/assignments.routes.js`**
```javascript
router.patch('/:id', requireAuth(), requireRole(['admin', 'supervisor']), updateAssignment)
```

**2. `/patrol-backend/src/db/models/Assignment.js`**
- Already has necessary fields
- May need index on `startsAt`, `endsAt` for overlap queries

---

## Frontend Implementation

### New Files

**1. `/src/components/assignments/AssignmentsList.jsx`**
- Compact list view component
- Row component with all columns
- Hover effects and selection

**2. `/src/components/assignments/EditAssignmentPanel.jsx`**
- Slide-in panel (desktop)
- Full screen (mobile)
- Form with status-based field disabling
- Validation and warnings

**3. `/src/hooks/useAssignmentEdit.js`**
- Form state management
- Validation logic
- API calls
- Optimistic updates

### Updated Files

**1. `/src/pages/UpcomingAssignments.jsx`**
- Replace card grid with list view
- Add tab navigation
- Add edit panel integration
- Timezone formatting utilities

**2. `/src/components/assignments/AssignmentCard.jsx`**
- May be deprecated or simplified
- Keep for mobile compatibility if needed

---

## Timezone Handling

**Server**:
- Store all times in UTC in database
- Accept times in Africa/Nairobi from client
- Return times in Africa/Nairobi to client

**Client**:
- Format all displays in Africa/Nairobi
- Use `date-fns-tz` for timezone conversion
- DateTimePicker shows Africa/Nairobi times

**Utilities**:
```javascript
import { formatInTimeZone, utcToZonedTime, zonedTimeToUtc } from 'date-fns-tz'

const NAIROBI_TZ = 'Africa/Nairobi'

function formatNairobiDateTime(utcDate) {
  return formatInTimeZone(utcDate, NAIROBI_TZ, 'dd MMM HH:mm')
}

function formatNairobiDateTimeRange(start, end) {
  const startStr = formatNairobiDateTime(start)
  const endStr = formatNairobiDateTime(end)
  return `${startStr} - ${endStr}`
}
```

---

## Testing Plan

### Manual Tests

**1. Edit Upcoming Assignment**
```
Given: Assignment for Guard John, 28 Dec 10:00-18:00, [Gate A, Lobby]
When: Edit to end at 20:00, add Roof Access
Then:
  - End time updates to 20:00
  - Roof Access added to checkpoints
  - Future rounds rebuilt (2 new rounds created for 18:00, 20:00)
  - Activity log created
```

**2. Edit Active Assignment**
```
Given: Assignment for Guard Mary, started 27 Dec 09:00, ends 17:00
       Current time: 27 Dec 12:00
       Scans: Gate A (09:30), Lobby (10:30)
When: Edit to extend end time to 19:00, add Parking Lot
Then:
  - End time updates to 19:00
  - Parking Lot added to future rounds only
  - Past rounds (09:00, 10:00, 11:00) unchanged
  - New rounds created (13:00-19:00) with Parking Lot
  - Guard field disabled (shows "Use Reassign")
```

**3. Edit Ended Assignment**
```
Given: Assignment for Guard Bob, ended 25 Dec
When: Try to edit checkpoints or times
Then:
  - All fields disabled except Notes
  - Save button only saves notes
```

**4. 24+ Hour Shift Warning**
```
Given: New assignment form
When: Set start: 28 Dec 00:00, end: 29 Dec 06:00 (30 hours)
Then:
  - Warning banner: "⚠ This shift lasts 30 hours. Check the end date."
  - Save button blocked
  - Must reduce duration to < 24 hours
```

**5. Overlap Validation**
```
Given: Guard John has assignment 28 Dec 10:00-18:00
When: Edit another assignment to John, 28 Dec 16:00-20:00
Then:
  - Server returns 400 error
  - Error message: "Guard John already assigned 28 Dec 10:00-18:00"
  - Form shows error banner
```

**6. FREE Mode Display**
```
Given: Assignment in FREE mode, 5 scans today
When: View in list
Then:
  - Shows "5 scans today"
  - No progress bar
  - No percentage
  - No "2/3" format
```

**7. SCHEDULED Mode Display**
```
Given: Assignment in SCHEDULED mode, Round 2/5, next checkpoint: Lobby in 15 min
When: View in list
Then:
  - Shows "Round 2/5"
  - Shows "Next: Lobby in 15 min"
  - Progress bar at 40%
```

**8. Handover History**
```
Given: Assignment originally for John, reassigned to Mary at 27 Dec 14:30
When: View assignment details
Then:
  - History shows: "Handover: John → Mary at 27 Dec 14:30"
  - Not shown as "cancelled"
  - Both guards' scans visible in history
```

### API Tests (Postman/Bruno)

**Test Collection**: `Assignments Edit API`

**Test 1: Update Upcoming Assignment**
```http
PATCH /api/assignments/42
Authorization: Bearer {{token}}
Content-Type: application/json

{
  "endsAt": "2026-12-28T20:00:00+03:00",
  "checkpointIds": [1, 2, 3],
  "notes": "Extended shift, added roof"
}

Expected: 200 OK
{
  "assignment": { /* updated */ },
  "rebuiltRounds": {
    "deleted": 0,
    "created": 2,
    "kept": 6
  }
}
```

**Test 2: 24+ Hour Validation**
```http
PATCH /api/assignments/42

{
  "endsAt": "2026-12-29T12:00:00+03:00"  // 30+ hours
}

Expected: 400 Bad Request
{
  "error": "Shift duration cannot exceed 24 hours (current: 30 hours)"
}
```

**Test 3: Overlap Validation**
```http
PATCH /api/assignments/42

{
  "guardId": 5,  // Guard with conflicting assignment
  "startsAt": "2026-12-28T10:00:00+03:00"
}

Expected: 409 Conflict
{
  "error": "Guard already has assignment during this time",
  "conflictingAssignment": {
    "id": 50,
    "startsAt": "...",
    "endsAt": "..."
  }
}
```

**Test 4: Permission Check (Active Assignment)**
```http
PATCH /api/assignments/43  // Active assignment

{
  "guardId": 6,  // Try to change guard
  "startsAt": "2026-12-28T09:00:00+03:00"  // Try to change start
}

Expected: 400 Bad Request
{
  "error": "Cannot change guard or start time for active assignments. Use reassign instead."
}
```

---

## Implementation Checklist

### Backend

- [ ] Create `assignment-validator.js` utility
- [ ] Create `round-rebuilder.js` utility  
- [ ] Add `updateAssignment` to assignments controller
- [ ] Add PATCH route to assignments.routes.js
- [ ] Add activity logging for edits
- [ ] Write unit tests for validation
- [ ] Write unit tests for round rebuilding
- [ ] Test API endpoints with Postman

### Frontend

- [ ] Create `AssignmentsList.jsx` component
- [ ] Create `AssignmentRow.jsx` component
- [ ] Create `EditAssignmentPanel.jsx` component
- [ ] Create `useAssignmentEdit.js` hook
- [ ] Add timezone utilities for Africa/Nairobi
- [ ] Update `UpcomingAssignments.jsx` with new UI
- [ ] Add tab navigation
- [ ] Test edit panel on desktop
- [ ] Test edit panel on mobile (full screen)
- [ ] Test all status-based field disabling

### Testing

- [ ] Manual test: Edit upcoming assignment
- [ ] Manual test: Edit active assignment
- [ ] Manual test: Edit ended assignment
- [ ] Manual test: 24+ hour validation
- [ ] Manual test: Overlap detection
- [ ] Manual test: FREE mode display
- [ ] Manual test: SCHEDULED mode display
- [ ] Manual test: Handover history display
- [ ] API test: All PATCH scenarios
- [ ] API test: Validation errors
- [ ] API test: Permission checks

---

## Migration Notes

**No data migration needed** - all required fields exist in current schema.

**Deployment Steps**:
1. Merge feature branch to master
2. Deploy backend first
3. Deploy frontend
4. Monitor activity logs for edit actions
5. Collect user feedback

---

## Open Questions

1. **Handover display**: Where should handover history be shown?
   - In edit panel?
   - In assignment details modal?
   - As a separate "History" button?

2. **Round rebuilding notifications**: Should we show a toast/banner when rounds are rebuilt?
   - "✓ Assignment updated. 3 future rounds created, 1 deleted."

3. **Optimistic updates**: Should we update UI immediately or wait for server response?
   - Recommend: Wait for server response (avoid showing incorrect data)

4. **Mobile edit UX**: Full screen or bottom sheet?
   - Recommend: Full screen (more space for form fields)

---

**Status**: Ready for implementation  
**Estimated Time**: 2-3 days (backend 1 day, frontend 1-2 days)  
**Review Required**: Yes (before merge to master)
