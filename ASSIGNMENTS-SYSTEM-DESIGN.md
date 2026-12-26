# Assignments System Design & Context

**PatrolScan Assignments & Guard Scheduling**  
**Date**: December 26, 2026  
**Version**: 1.0  
**Status**: Design Proposal

---

## Table of Contents
1. [Executive Summary](#executive-summary)
2. [Current System Analysis](#current-system-analysis)
3. [Proposed Assignments System](#proposed-assignments-system)
4. [Assignment Modes & Behaviors](#assignment-modes--behaviors)
5. [User Workflows](#user-workflows)
6. [Database Schema](#database-schema)
7. [API Endpoints](#api-endpoints)
8. [Frontend Components](#frontend-components)
9. [Business Logic & Rules](#business-logic--rules)
10. [Integration with Schedule Settings](#integration-with-schedule-settings)
11. [Implementation Phases](#implementation-phases)

---

## Executive Summary

### Problem Statement
Currently, PatrolScan operates in two modes (FREE and SCHEDULED), but lacks a system to:
- **Assign specific guards to specific checkpoints**
- **Track which guard is responsible for which patrol route**
- **Manage guard shifts and coverage**
- **Handle guard rotations and backup assignments**

### Proposed Solution
Introduce an **Assignments System** that works seamlessly with existing FREE and SCHEDULED modes, allowing supervisors to:
- Create patrol assignments (guard + checkpoints + time window)
- Manage multiple assignments per guard
- Track assignment completion and compliance
- Handle shift changes and guard replacements

---

## Current System Analysis

### Existing Patrol Modes

#### FREE Mode
- **What it does**: Guards can scan any checkpoint anytime
- **Missing**: No assignment tracking, no accountability per guard
- **Use case**: Flexible patrols, irregular schedules

#### SCHEDULED Mode
- **What it does**: Defines time slots when patrols should occur
- **Missing**: Doesn't specify WHO should patrol WHAT
- **Use case**: Enforces timing compliance

### The Gap
**Current**: "Patrols should happen every hour between 6am-6pm"  
**Missing**: "Guard John should patrol Checkpoints A, B, C from 6am-2pm"

---

## Proposed Assignments System

### Core Concept
**An Assignment** = Guard + Checkpoints + Time Period + Status

### Three-Layer System

```
Layer 1: Schedule Settings (System-wide)
├─ Patrol Mode: FREE or SCHEDULED
├─ Time Slots: When patrols should happen
└─ Frequency: How often

Layer 2: Assignments (Supervisor manages)
├─ Which Guard
├─ Which Checkpoints (patrol route)
├─ When (Shift: start time, end time)
└─ Status: Active, Completed, Cancelled

Layer 3: Execution (Guard performs)
├─ Guard scans checkpoints
├─ System validates against assignment
└─ Tracks completion progress
```

---

## Assignment Modes & Behaviors

### Mode 1: FREE Mode + No Assignments
**Behavior**: Classic free-form patrol
- Any guard can scan any checkpoint anytime
- System logs all scans for review
- No compliance checking

**UI**: 
- "Upcoming Patrols" tab shows: "Free patrol mode - guards can scan anytime"
- No assignment cards displayed

---

### Mode 2: FREE Mode + Assignments
**Behavior**: Assigned routes, flexible timing
- Guards have assigned checkpoints but can scan anytime
- System tracks which guard completed which assignment
- Useful for zone coverage ("John handles Building A, Mary handles Building B")

**Example**:
```
Assignment:
- Guard: John Smith
- Checkpoints: Gate A, Lobby, Roof
- Shift: Dec 26, 6am - 2pm
- Mode: FREE (can scan anytime within shift)
```

**UI**:
- "Upcoming Patrols" shows assignment cards
- Each card shows: Guard name, checkpoints, shift time, status
- Status: "Not Started" → "In Progress" → "Completed"

---

### Mode 3: SCHEDULED Mode + No Assignments
**Behavior**: Timed slots, any guard
- System generates time slots (e.g., hourly 6am-6pm)
- Any available guard can fulfill slots
- Useful for: Small teams, flexible staffing

**Example**:
```
Time Slots:
Slot 1: 06:00-07:00 ← Any guard can scan
Slot 2: 07:00-08:00 ← Any guard can scan
Slot 3: 08:00-09:00 ← Any guard can scan
```

**UI**:
- "Upcoming Patrols" shows time slot cards
- Status: "Upcoming" → "On Time" / "Late" / "Missed"

---

### Mode 4: SCHEDULED Mode + Assignments (RECOMMENDED)
**Behavior**: Specific guard, specific route, specific time
- Most structured approach
- Clear accountability and compliance tracking
- Ideal for high-security sites

**Example**:
```
Assignment:
- Guard: John Smith
- Checkpoints: Gate A, Lobby, Roof
- Time Slots: 06:00-07:00, 08:00-09:00, 10:00-11:00
- Must scan ALL checkpoints within EACH slot
```

**Validation Logic**:
1. Check if scan is within assigned time slot ✓
2. Check if guard is correct (John) ✓
3. Check if checkpoint is in route (Gate A, Lobby, Roof) ✓
4. Mark slot as completed when all checkpoints scanned ✓

---

## User Workflows

### Workflow 1: Supervisor Creates Assignment (FREE Mode)

**Steps**:
1. Navigate to "Upcoming Patrols" tab
2. Click "+ New Assignment"
3. Fill form:
   - Select Guard: [Dropdown: John, Mary, etc.]
   - Select Checkpoints: [Multi-select: Gate A, Lobby, etc.]
   - Shift Start: [Date + Time picker]
   - Shift End: [Date + Time picker]
4. Click "Create Assignment"

**System Actions**:
- Validates: Shift times, checkpoint selection, guard availability
- Creates assignment record
- Guard sees assignment in their mobile app
- Assignment appears in "Upcoming Patrols" tab

**Time**: ~2 minutes

---

### Workflow 2: Supervisor Creates Assignment (SCHEDULED Mode)

**Steps**:
1. Navigate to "Upcoming Patrols" tab
2. Click "+ New Assignment"
3. Fill form:
   - Select Guard: [Dropdown]
   - Select Checkpoints: [Multi-select]
   - Shift Date: [Date picker]
   - Shift Start: [Time picker]
   - Shift End: [Time picker]
4. System auto-calculates time slots based on schedule settings
5. Preview shows: "3 patrol slots will be generated (6am-7am, 8am-9am, 10am-11am)"
6. Click "Create Assignment"

**System Actions**:
- Generates time slots for assignment period
- Links slots to specific guard and checkpoints
- Validates no overlapping assignments for same guard
- Sends notification to guard

**Time**: ~3 minutes

---

### Workflow 3: Guard Views Assigned Patrol (Mobile)

**Steps**:
1. Guard opens mobile app
2. Sees "Active Assignment" card:
   ```
   Your Patrol Assignment
   Shift: 6:00 AM - 2:00 PM
   Checkpoints: 3
   - ✓ Gate A (scanned 6:15 AM)
   - ⏳ Main Lobby (not scanned)
   - ⏳ Roof Access (not scanned)
   
   [Start Patrol] button
   ```
3. Taps "Start Patrol"
4. Opens QR scanner

**Time**: ~30 seconds

---

### Workflow 4: Supervisor Monitors Live Assignments

**Location**: "Upcoming Patrols" tab

**View Options**:
- **List View**: Table of all assignments
- **Calendar View**: Assignments on calendar grid
- **Guard View**: Group by guard (see all John's assignments)

**Live Updates**:
- Assignment cards update in real-time as guards scan
- Status badges: 🟢 On Time, 🟡 In Progress, 🔴 Late, ⚪ Upcoming

**Filters**:
- By Guard
- By Date Range
- By Status (Active, Completed, Missed)
- By Checkpoint

**Time**: Continuous monitoring

---

### Workflow 5: Reassign or Cancel Assignment

**Scenario**: Guard John calls in sick

**Steps**:
1. Find John's assignments for today
2. Click assignment card → "⋮" menu
3. Options:
   - **Reassign** → Select replacement guard (Mary)
   - **Cancel** → Mark as cancelled with reason
   - **Split** → Divide into multiple smaller assignments
4. System notifies new guard (Mary)

**Time**: ~1 minute per assignment

---

## Database Schema

### New Table: `assignments`

```sql
CREATE TABLE assignments (
  id SERIAL PRIMARY KEY,
  admin_id INTEGER NOT NULL REFERENCES admins(id),
  guard_id INTEGER NOT NULL REFERENCES guards(id),
  
  -- Time period
  shift_date DATE NOT NULL,
  shift_start_time TIME NOT NULL,
  shift_end_time TIME NOT NULL,
  
  -- Assignment details
  checkpoint_ids INTEGER[] NOT NULL, -- Array of checkpoint IDs
  
  -- Status tracking
  status VARCHAR(20) NOT NULL DEFAULT 'upcoming',
    -- 'upcoming' | 'in_progress' | 'completed' | 'partial' | 'cancelled'
  
  -- Completion tracking
  scans_required INTEGER NOT NULL, -- Total checkpoints to scan
  scans_completed INTEGER DEFAULT 0,
  completion_percentage INTEGER DEFAULT 0,
  
  -- Timestamps
  started_at TIMESTAMP,
  completed_at TIMESTAMP,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW(),
  
  -- Metadata
  notes TEXT,
  cancelled_reason TEXT
);

CREATE INDEX idx_assignments_guard ON assignments(guard_id);
CREATE INDEX idx_assignments_date ON assignments(shift_date);
CREATE INDEX idx_assignments_status ON assignments(status);
```

---

### New Table: `assignment_scans` (links scans to assignments)

```sql
CREATE TABLE assignment_scans (
  id SERIAL PRIMARY KEY,
  assignment_id INTEGER NOT NULL REFERENCES assignments(id),
  scan_id INTEGER NOT NULL REFERENCES scans(id),
  checkpoint_id INTEGER NOT NULL REFERENCES checkpoints(id),
  
  -- Validation
  is_on_time BOOLEAN,
  is_correct_guard BOOLEAN,
  is_in_route BOOLEAN,
  
  created_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX idx_assignment_scans_assignment ON assignment_scans(assignment_id);
```

---

### Modified Table: `scans`

Add `assignment_id` column to link scans to assignments:

```sql
ALTER TABLE scans ADD COLUMN assignment_id INTEGER REFERENCES assignments(id);
CREATE INDEX idx_scans_assignment ON scans(assignment_id);
```

---

## API Endpoints

### Assignment Management

#### Create Assignment
```http
POST /api/assignments
Authorization: Bearer {admin_token}

Request Body:
{
  "guardId": 5,
  "checkpointIds": [1, 3, 7],
  "shiftDate": "2026-12-26",
  "shiftStartTime": "06:00",
  "shiftEndTime": "14:00",
  "notes": "Morning shift coverage"
}

Response: 201 Created
{
  "id": 42,
  "guardId": 5,
  "guardName": "John Smith",
  "checkpointIds": [1, 3, 7],
  "checkpoints": [
    { "id": 1, "name": "Gate A" },
    { "id": 3, "name": "Main Lobby" },
    { "id": 7, "name": "Roof Access" }
  ],
  "shiftDate": "2026-12-26",
  "shiftStartTime": "06:00",
  "shiftEndTime": "14:00",
  "status": "upcoming",
  "scansRequired": 3,
  "scansCompleted": 0,
  "completionPercentage": 0
}
```

---

#### List Assignments
```http
GET /api/assignments?date=2026-12-26&guardId=5&status=upcoming
Authorization: Bearer {admin_token}

Response: 200 OK
{
  "assignments": [
    {
      "id": 42,
      "guard": { "id": 5, "name": "John Smith" },
      "checkpoints": [...],
      "shiftDate": "2026-12-26",
      "shiftStartTime": "06:00",
      "shiftEndTime": "14:00",
      "status": "upcoming",
      "progress": {
        "scansRequired": 3,
        "scansCompleted": 0,
        "percentage": 0
      }
    }
  ],
  "total": 1
}
```

---

#### Get Guard's Active Assignment (Mobile)
```http
GET /api/guards/me/active-assignment
Authorization: Bearer {guard_token}

Response: 200 OK
{
  "assignment": {
    "id": 42,
    "checkpoints": [
      { "id": 1, "name": "Gate A", "scanned": true, "scannedAt": "2026-12-26T06:15:00Z" },
      { "id": 3, "name": "Main Lobby", "scanned": false },
      { "id": 7, "name": "Roof Access", "scanned": false }
    ],
    "shiftStartTime": "06:00",
    "shiftEndTime": "14:00",
    "progress": {
      "completed": 1,
      "total": 3,
      "percentage": 33
    },
    "status": "in_progress"
  }
}
```

---

#### Update Assignment
```http
PUT /api/assignments/42
Authorization: Bearer {admin_token}

Request Body:
{
  "guardId": 6, // Reassign to different guard
  "status": "cancelled",
  "cancelledReason": "Guard called in sick"
}

Response: 200 OK
```

---

#### Delete Assignment
```http
DELETE /api/assignments/42
Authorization: Bearer {admin_token}

Response: 204 No Content
```

---

## Frontend Components

### 1. UpcomingPatrols Page (Redesigned)

**Location**: `/upcoming-patrols`

**Layout**:
```
┌─────────────────────────────────────────────────────┐
│ [Upcoming Patrols]                    [+ New]  [⚙]  │
├─────────────────────────────────────────────────────┤
│                                                       │
│ [Filters]                                             │
│ Date: [Today ▾]  Guard: [All ▾]  Status: [All ▾]    │
│                                                       │
│ [View: List | Calendar | Guards]                     │
│                                                       │
├─────────────────────────────────────────────────────┤
│                                                       │
│ ┌───────────────────────────────────────────────┐  │
│ │ 🟢 Active Assignment                           │  │
│ │ John Smith • 6:00 AM - 2:00 PM                │  │
│ │                                                │  │
│ │ Route Progress: 1/3 checkpoints (33%)         │  │
│ │ ✓ Gate A (6:15 AM)                            │  │
│ │ ⏳ Main Lobby                                  │  │
│ │ ⏳ Roof Access                                 │  │
│ │                                                │  │
│ │ [View Details] [Reassign] [Cancel]            │  │
│ └───────────────────────────────────────────────┘  │
│                                                       │
│ ┌───────────────────────────────────────────────┐  │
│ │ ⚪ Upcoming Assignment                         │  │
│ │ Mary Johnson • 2:00 PM - 10:00 PM             │  │
│ │                                                │  │
│ │ Route: 4 checkpoints                          │  │
│ │ Gate B, Parking Lot, Loading Dock, Office     │  │
│ │                                                │  │
│ │ Starts in 6 hours                             │  │
│ │                                                │  │
│ │ [Edit] [Cancel]                               │  │
│ └───────────────────────────────────────────────┘  │
│                                                       │
└─────────────────────────────────────────────────────┘
```

---

### 2. Create Assignment Modal

**Trigger**: Click "+ New Assignment" button

**Form Fields**:
```
Create New Assignment
─────────────────────────

Guard *
[Select guard ▾]
  John Smith (Available)
  Mary Johnson (On assignment until 10pm)

Patrol Route *
[Select checkpoints ▾] (Multi-select)
  ☑ Gate A
  ☐ Main Lobby
  ☑ Roof Access
  ☐ Parking Lot
  Selected: 2 checkpoints

Shift Date *
[Dec 26, 2026 📅]

Shift Time *
Start: [06:00] End: [14:00]
Duration: 8 hours

──────────────────────────────────────────
⚙️ Schedule Mode: SCHEDULED
Expected patrol slots: 8 (hourly from 6am-2pm)

Notes (optional)
[Text area...]

[Cancel]  [Create Assignment]
```

---

### 3. Assignment Detail Modal

**View**: Click assignment card

**Content**:
```
Assignment Details
──────────────────────────────────────────

Status: 🟢 In Progress
Created: Dec 26, 2026 at 5:30 AM

GUARD INFORMATION
Name: John Smith
Contact: john.smith@company.com
PIN: 1234

SHIFT INFORMATION
Date: December 26, 2026
Time: 6:00 AM - 2:00 PM (8 hours)
Started: 6:15 AM (15 min late)

PATROL ROUTE (3 checkpoints)
✓ Gate A
  Scanned: 6:15 AM (On time)
  GPS: Verified within 5m

⏳ Main Lobby
  Status: Pending
  Expected by: 7:00 AM

⏳ Roof Access
  Status: Pending
  Expected by: 8:00 AM

PROGRESS
Completion: 33% (1 of 3)
Time Elapsed: 2 hours
Avg. scan interval: N/A

ACTIONS
[Reassign to Another Guard]
[Cancel Assignment]
[Send Reminder to Guard]
[View Full Scan History]
```

---

### 4. Guard Mobile View

**Component**: Active Assignment Card (ScanQR page)

**Before Patrol Starts**:
```
┌────────────────────────────────────┐
│ Your Upcoming Assignment            │
│                                     │
│ 🕐 6:00 AM - 2:00 PM               │
│ 📍 3 Checkpoints                   │
│                                     │
│ Patrol Route:                       │
│ • Gate A                            │
│ • Main Lobby                        │
│ • Roof Access                       │
│                                     │
│ Shift starts in 45 minutes          │
│                                     │
│ [View Details]                      │
└────────────────────────────────────┘
```

**During Patrol**:
```
┌────────────────────────────────────┐
│ Active Assignment                   │
│                                     │
│ Progress: 1/3 ━━━━━━░░░░░░ 33%     │
│                                     │
│ ✓ Gate A (6:15 AM)                 │
│ ⏳ Main Lobby                       │
│ ⏳ Roof Access                      │
│                                     │
│ Next: Scan Main Lobby               │
│                                     │
│ [Start Scanning]                    │
└────────────────────────────────────┘
```

**After Completion**:
```
┌────────────────────────────────────┐
│ ✓ Assignment Completed              │
│                                     │
│ All checkpoints scanned!            │
│ Completed at 10:45 AM               │
│                                     │
│ ✓ Gate A (6:15 AM)                 │
│ ✓ Main Lobby (8:30 AM)             │
│ ✓ Roof Access (10:45 AM)           │
│                                     │
│ Great work! 🎉                      │
└────────────────────────────────────┘
```

---

## Business Logic & Rules

### Assignment Creation Rules

1. **Guard Availability**: Cannot create overlapping assignments for same guard
2. **Checkpoint Availability**: Checkpoints must exist and be active
3. **Time Validation**: 
   - Shift end must be after shift start
   - Maximum shift duration: 24 hours
   - Minimum shift duration: 1 hour
4. **Date Validation**: Cannot create assignments in the past

---

### Assignment Status State Machine

```
upcoming → in_progress → completed
   ↓            ↓
cancelled   cancelled
```

**Status Definitions**:
- `upcoming`: Assignment not yet started (before shift start time)
- `in_progress`: Guard has started scanning (first scan received)
- `completed`: All checkpoints scanned
- `partial`: Shift ended but not all checkpoints scanned
- `cancelled`: Manually cancelled by supervisor

---

### Auto-Status Updates

**System checks every 5 minutes**:

1. **Mark as `in_progress`**: 
   - When first scan received for assignment

2. **Mark as `partial`**:
   - When shift end time passed
   - AND scans_completed < scans_required

3. **Mark as `completed`**:
   - When scans_completed == scans_required

---

### Scan Validation Logic (SCHEDULED Mode + Assignment)

When guard scans checkpoint:

```javascript
function validateScan(scan, assignment) {
  const checks = {
    correctGuard: scan.guardId === assignment.guardId,
    correctCheckpoint: assignment.checkpointIds.includes(scan.checkpointId),
    withinShift: isWithinShift(scan.timestamp, assignment),
    withinTimeSlot: isWithinTimeSlot(scan.timestamp, assignment),
    notDuplicate: !isDuplicateScan(scan, assignment)
  }
  
  const isValid = Object.values(checks).every(check => check === true)
  
  return { isValid, checks }
}
```

**Actions on Valid Scan**:
- Link scan to assignment (`scan.assignment_id = assignment.id`)
- Increment `scans_completed`
- Update `completion_percentage`
- If all scanned → mark assignment as `completed`

**Actions on Invalid Scan**:
- Still record scan (for audit)
- Flag as "out of assignment" in reports
- Send notification to supervisor

---

## Integration with Schedule Settings

### Scenario Matrix

| Schedule Mode | Assignments | Behavior |
|--------------|------------|----------|
| FREE | None | Classic free patrol |
| FREE | Yes | Assigned routes, flexible timing |
| SCHEDULED | None | Time slots, any guard |
| SCHEDULED | Yes | Full accountability (recommended) |

---

### How They Work Together

#### Settings Page (System-wide config)
```
Patrol Mode: [SCHEDULED ▾]
├─ Start Time: 06:00
├─ End Time: 18:00
└─ Frequency: 60 minutes

Result: System generates 12 hourly slots
```

#### Upcoming Patrols Page (Guard-specific assignments)
```
Assignment:
├─ Guard: John Smith
├─ Checkpoints: [Gate A, Lobby, Roof]
├─ Shift: 6am - 2pm
└─ Uses schedule slots: 06:00, 07:00, 08:00, ... 13:00
```

**Integration Logic**:
- Assignment inherits time slots from schedule config
- If schedule changes (e.g., frequency 60min → 30min), existing assignments recalculate slots
- Guards see unified view: "Your next patrol slot: 7:00-8:00 AM"

---

## Implementation Phases

### Phase 1: Foundation (2-3 days)
- [ ] Create database tables (`assignments`, `assignment_scans`)
- [ ] Add `assignment_id` column to `scans` table
- [ ] Create API endpoints (CRUD operations)
- [ ] Basic validation logic

**Deliverable**: Backend API functional, testable via Postman

---

### Phase 2: Admin UI (3-4 days)
- [ ] Redesign "Upcoming Patrols" page
- [ ] Create Assignment modal (form)
- [ ] Assignment list/cards view
- [ ] Filters (date, guard, status)
- [ ] Real-time status updates

**Deliverable**: Supervisors can create and manage assignments

---

### Phase 3: Guard Mobile UI (2-3 days)
- [ ] Active assignment card on ScanQR page
- [ ] Assignment detail view
- [ ] Progress tracking UI
- [ ] Completion celebration screen

**Deliverable**: Guards see and complete assignments

---

### Phase 4: Advanced Features (3-4 days)
- [ ] Calendar view
- [ ] Guard view (group by guard)
- [ ] Assignment templates (save common routes)
- [ ] Bulk assignment creation
- [ ] Assignment reminders/notifications

**Deliverable**: Full-featured assignment management

---

### Phase 5: Analytics & Reporting (2-3 days)
- [ ] Assignment completion rates
- [ ] Guard performance metrics
- [ ] Late/missed assignment reports
- [ ] Export assignment data

**Deliverable**: Comprehensive assignment analytics

---

## Decision Points for User

Before implementation, please confirm:

1. **Assignment Scope**: 
   - Should we support recurring assignments (daily, weekly)?
   - Or only one-time assignments?

2. **Guard Replacement**:
   - Can guards see ALL assignments or only their own?
   - Can guards trade assignments?

3. **Checkpoint Ordering**:
   - Should checkpoints be scanned in specific order?
   - Or any order within the route?

4. **Notification Preferences**:
   - Email/SMS notifications for assignment creation?
   - Reminders before shift starts?

5. **Conflicts**:
   - Block overlapping assignments automatically?
   - Or warn and allow override?

---

## Next Steps

After reviewing this design document:

1. **Provide Feedback**: Any changes to the proposed flow?
2. **Prioritize Features**: Which phase should we implement first?
3. **Choose Workflow**: Start with Requirements or Design documentation?

This document serves as the foundation for creating detailed specification files.

---

**End of Document**
