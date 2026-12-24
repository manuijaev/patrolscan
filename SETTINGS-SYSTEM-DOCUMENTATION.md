# Settings System Documentation

**PatrolScan Settings & Schedule Management**  
**Date**: December 24, 2026  
**Version**: 1.0

---

## Table of Contents
1. [Overview](#overview)
2. [Patrol Modes](#patrol-modes)
3. [Schedule Configuration](#schedule-configuration)
4. [Database Schema](#database-schema)
5. [API Endpoints](#api-endpoints)
6. [Frontend Components](#frontend-components)
7. [Business Logic](#business-logic)
8. [User Workflows](#user-workflows)
9. [Time Zone Handling](#time-zone-handling)
10. [Validation Rules](#validation-rules)
11. [Common Scenarios](#common-scenarios)

---

## Overview

The Settings system allows administrators to configure **how guards conduct patrols** and **when patrols should happen**. There are two main patrol modes:

1. **Free Mode**: Guards can scan anytime; system logs all scans for review
2. **Scheduled Mode**: Guards must scan within defined time slots; system tracks compliance

### Key Features
- ✓ Switch between Free and Scheduled modes
- ✓ Configure patrol time windows (start time, end time)
- ✓ Set patrol frequency intervals (15 mins to 8 hours)
- ✓ Preview generated schedule slots before activating
- ✓ Support for overnight schedules (e.g., 20:00 - 06:00)
- ✓ Per-admin configuration (each admin has their own settings)

---

## Patrol Modes

### 1. Free Mode (Default)
**Description**: Guards have flexibility to scan checkpoints at any time during their shift.

**Use Cases**:
- Irregular patrol schedules
- Variable security needs
- Training new guards
- Small sites with 1-2 guards

**Behavior**:
- All scans are recorded with timestamps
- No compliance checking against schedule
- Supervisors review scan history manually
- Suitable for 24/7 operations without strict timing

**Database Storage**:
```javascript
Admin {
  patrolMode: 'FREE'  // Stored in admins table
}
```

---

### 2. Scheduled Mode
**Description**: Guards must scan checkpoints within predefined time slots. System enforces compliance.

**Use Cases**:
- High-security sites requiring regular patrols
- Contract requirements specifying patrol frequency
- Large sites with multiple guards and shifts
- Compliance auditing and reporting

**Behavior**:
- Scans must fall within scheduled time slots
- Late/missed scans trigger compliance warnings
- System generates time slots based on configuration
- Supervisors can track on-time vs late scans

**Database Storage**:
```javascript
Admin {
  patrolMode: 'SCHEDULED'  // Stored in admins table
}

ScheduleConfig {
  adminId: 1,
  startTime: '06:00',
  endTime: '18:00',
  frequencyMinutes: 60
}
```

---

## Schedule Configuration

### Configuration Parameters

#### 1. Start Time
- **Format**: `HH:MM` (24-hour format)
- **Example**: `06:00` (6:00 AM)
- **Range**: `00:00` to `23:59`
- **Description**: When patrol schedule begins each day

#### 2. End Time
- **Format**: `HH:MM` (24-hour format)
- **Example**: `18:00` (6:00 PM)
- **Range**: `00:00` to `23:59`
- **Special Case**: `00:00` is treated as midnight (end of day)
- **Description**: When patrol schedule ends

#### 3. Frequency (Interval)
- **Unit**: Minutes
- **Options**: 
  - 15 minutes
  - 30 minutes
  - 60 minutes (1 hour)
  - 90 minutes (1.5 hours)
  - 120 minutes (2 hours)
  - 180 minutes (3 hours)
  - 240 minutes (4 hours)
  - 360 minutes (6 hours)
  - 480 minutes (8 hours)
- **Description**: Time between patrol slots

---

### Schedule Types

#### Same-Day Schedule
Patrols occur within a single calendar day.

**Example**:
```
Start: 06:00
End: 18:00
Frequency: 60 minutes

Generated Slots:
Slot 1: 06:00 - 07:00
Slot 2: 07:00 - 08:00
Slot 3: 08:00 - 09:00
...
Slot 12: 17:00 - 18:00

Total: 12 slots
```

#### Overnight Schedule
Patrols cross midnight (end time is earlier than start time).

**Example**:
```
Start: 20:00
End: 06:00
Frequency: 120 minutes (2 hours)

Generated Slots:
Slot 1: 20:00 - 22:00
Slot 2: 22:00 - 00:00
Slot 3: 00:00 - 02:00
Slot 4: 02:00 - 04:00
Slot 5: 04:00 - 06:00

Total: 5 slots
```

#### Edge Case: Midnight End Time
If end time is `00:00`, it's treated as the next day's midnight.

**Example**:
```
Start: 22:00
End: 00:00
Frequency: 60 minutes

Generated Slots:
Slot 1: 22:00 - 23:00
Slot 2: 23:00 - 00:00

Total: 2 slots
```

---

## Database Schema

### 1. Admins Table (patrol mode)
```sql
CREATE TABLE admins (
  id SERIAL PRIMARY KEY,
  email VARCHAR(255) NOT NULL UNIQUE,
  name VARCHAR(255) NOT NULL,
  role VARCHAR(50) NOT NULL DEFAULT 'admin',
  patrol_mode VARCHAR(20) DEFAULT 'FREE',  -- 'FREE' or 'SCHEDULED'
  ...
);
```

**Fields**:
- `patrol_mode`: Current patrol mode for this admin's organization
  - Values: `'FREE'` | `'SCHEDULED'`
  - Default: `'FREE'`

---

### 2. Schedule Configs Table
```sql
CREATE TABLE schedule_configs (
  id SERIAL PRIMARY KEY,
  admin_id INTEGER NOT NULL REFERENCES admins(id),
  start_time VARCHAR(5) NOT NULL,        -- Format: 'HH:MM'
  end_time VARCHAR(5) NOT NULL,          -- Format: 'HH:MM'
  frequency_minutes INTEGER NOT NULL,    -- 15 to 480
  created_at TIMESTAMP DEFAULT NOW()
);
```

**Fields**:
- `admin_id`: Foreign key to admins table (one config per admin)
- `start_time`: Patrol start time (e.g., `'06:00'`)
- `end_time`: Patrol end time (e.g., `'18:00'`)
- `frequency_minutes`: Interval between patrols (15-480)

**Constraints**:
- One schedule config per admin
- Times must be in `HH:MM` format
- Frequency must be between 15 and 480 minutes

---

## API Endpoints

### Base URL
```
/settings
```

All endpoints require authentication and admin role.

---

### 1. GET /settings/patrol-mode
Get the current patrol mode.

**Headers**:
```
Authorization: Bearer <token>
```

**Response**:
```json
{
  "patrolMode": "FREE"
}
```

**Status Codes**:
- `200`: Success
- `401`: Unauthorized
- `404`: Admin not found

---

### 2. PUT /settings/patrol-mode
Update the patrol mode.

**Headers**:
```
Authorization: Bearer <token>
```

**Request Body**:
```json
{
  "patrolMode": "SCHEDULED"
}
```

**Response**:
```json
{
  "message": "Patrol mode updated successfully",
  "patrolMode": "SCHEDULED"
}
```

**Validation**:
- `patrolMode` must be `'FREE'` or `'SCHEDULED'`

**Status Codes**:
- `200`: Success
- `400`: Invalid patrol mode
- `401`: Unauthorized
- `404`: Admin not found

---

### 3. GET /settings/schedule-config
Get the current schedule configuration.

**Headers**:
```
Authorization: Bearer <token>
```

**Response** (config exists):
```json
{
  "config": {
    "id": 1,
    "startTime": "06:00",
    "endTime": "18:00",
    "frequencyMinutes": 60,
    "createdAt": "2026-12-24T10:00:00.000Z"
  }
}
```

**Response** (no config):
```json
{
  "config": null,
  "message": "No schedule config found"
}
```

**Status Codes**:
- `200`: Success
- `401`: Unauthorized

---

### 4. POST /settings/schedule-config
Save or update schedule configuration.

**Headers**:
```
Authorization: Bearer <token>
```

**Request Body**:
```json
{
  "startTime": "06:00",
  "endTime": "18:00",
  "frequencyMinutes": 60
}
```

**Response** (new config):
```json
{
  "message": "Schedule config created successfully",
  "config": {
    "id": 1,
    "startTime": "06:00",
    "endTime": "18:00",
    "frequencyMinutes": 60
  }
}
```

**Response** (updated config):
```json
{
  "message": "Schedule config updated successfully",
  "config": {
    "id": 1,
    "startTime": "08:00",
    "endTime": "20:00",
    "frequencyMinutes": 120
  }
}
```

**Validation Errors**:
```json
{
  "errors": [
    "startTime must be in HH:MM format",
    "frequencyMinutes must be at least 15 minutes"
  ]
}
```

**Status Codes**:
- `200`: Success
- `400`: Validation error
- `401`: Unauthorized
- `500`: Server error

---

### 5. POST /settings/schedule-preview
Preview generated schedule slots without saving.

**Headers**:
```
Authorization: Bearer <token>
```

**Request Body**:
```json
{
  "startTime": "06:00",
  "endTime": "18:00",
  "frequencyMinutes": 60
}
```

**Response**:
```json
{
  "totalSlots": 12,
  "slots": [
    {
      "start": "2000-01-01T03:00:00.000Z",
      "end": "2000-01-01T04:00:00.000Z",
      "startTime": "06:00",
      "endTime": "07:00"
    },
    {
      "start": "2000-01-01T04:00:00.000Z",
      "end": "2000-01-01T05:00:00.000Z",
      "startTime": "07:00",
      "endTime": "08:00"
    }
    // ... more slots
  ]
}
```

**Error Response** (too many slots):
```json
{
  "error": "Too many slots (150). Please increase the frequency."
}
```

**Validation Errors**:
```json
{
  "errors": [
    "End time must be after start time for same-day schedules"
  ]
}
```

**Status Codes**:
- `200`: Success
- `400`: Validation error or too many slots
- `401`: Unauthorized

**Notes**:
- Maximum 100 slots allowed
- Uses fixed reference date (2000-01-01) for consistency
- Returns slots in Nairobi timezone (EAT / UTC+3)

---

## Frontend Components

### Settings Page Component
**Location**: `src/pages/Settings.jsx`

#### State Management
```javascript
const [patrolMode, setPatrolMode] = useState('FREE')
const [loading, setLoading] = useState(true)
const [saving, setSaving] = useState(false)

// Schedule config
const [startTime, setStartTime] = useState('06:00')
const [endTime, setEndTime] = useState('18:00')
const [frequencyMinutes, setFrequencyMinutes] = useState(60)
const [previewSlots, setPreviewSlots] = useState(null)
const [previewing, setPreviewing] = useState(false)
```

#### Key Functions

**1. loadSettings()**
- Loads current patrol mode and schedule config from backend
- Called on component mount
- Sets loading state to false when complete

**2. handleModeChange(newMode)**
- Switches between FREE and SCHEDULED modes
- Shows toast notification on success
- Called when user clicks mode card

**3. handlePreview()**
- Generates preview of schedule slots
- Validates configuration before preview
- Shows preview results in UI
- Required before activating scheduled mode

**4. handleSaveConfig()**
- Saves schedule configuration without changing mode
- Useful for updating schedule while staying in current mode
- Refreshes preview after save

**5. handleActivateScheduled()**
- Saves config AND switches to scheduled mode
- Requires valid preview first
- Two-step process: save config → switch mode

**6. handleActivateFree()**
- Switches to free mode
- Doesn't modify schedule config (keeps it for later use)

---

### UI Sections

#### 1. Patrol Mode Selection
Two clickable cards showing FREE and SCHEDULED modes:

**Free Mode Card**:
- Shows "Active" badge when selected
- Description: "Guards can scan checkpoints anytime"
- Border highlighted in accent color when active

**Scheduled Mode Card**:
- Shows "Active" badge when selected
- Description: "Guards must scan within defined time slots"
- Border highlighted in accent color when active

#### 2. Schedule Configuration (Free Mode View)
Shown when patrol mode is FREE:

**Inputs**:
- Start Time: Time picker input
- End Time: Time picker input
- Interval: Dropdown selector

**Overnight Indicator**:
Shows when end time < start time:
```
"Overnight schedule: patrols run from 20:00 to 06:00 (next day)"
```

**Actions**:
- **Preview Schedule**: Generate and show slots
- **Activate Scheduled Mode**: Save config + switch mode (disabled until preview)
- **Save without activating**: Link to save config only

**Preview Results**:
Shows after clicking "Preview Schedule":
```
Total Slots: 12

Slot 1    06:00 - 07:00
Slot 2    07:00 - 08:00
...
Slot 12   17:00 - 18:00
```

#### 3. Active Schedule (Scheduled Mode View)
Shown when patrol mode is SCHEDULED:

**Status Badge**:
```
"Scheduled mode is active"
```

**Inputs** (editable):
- Start Time, End Time, Interval (same as Free mode)

**Actions**:
- **Preview Changes**: See new schedule before saving
- **Switch to Free Mode**: Deactivate scheduling
- **Save schedule changes**: Update config without changing mode

---

## Business Logic

### Schedule Slot Generation

**Function**: `generateSlots({ startTime, endTime, frequencyMinutes })`  
**Location**: `patrol-backend/src/utils/schedule.js`

**Algorithm**:
```javascript
1. Parse start and end times from HH:MM format
2. Create Date objects with fixed reference date (2000-01-01)
3. Check if overnight schedule (end < start)
4. If overnight, add 24 hours to end time
5. If end is midnight (00:00), add 24 hours
6. Loop from start to end:
   - Create slot [current, current + frequency]
   - If next slot exceeds end time, stop
   - Add slot to array
7. Return slots array
```

**Output Format**:
```javascript
{
  start: "2000-01-01T03:00:00.000Z",    // ISO string
  end: "2000-01-01T04:00:00.000Z",      // ISO string
  startTime: "06:00",                    // Display format
  endTime: "07:00"                       // Display format
}
```

---

### Time-in-Slot Checking

**Function**: `isTimeInScheduledSlot(scanTime, slots)`  
**Location**: `patrol-backend/src/utils/schedule.js`

**Purpose**: Check if a guard's scan falls within any scheduled slot.

**Algorithm**:
```javascript
1. Convert scan time from UTC to Nairobi time (UTC+3)
2. Extract hours and minutes from scan time
3. Convert to total minutes (hours * 60 + minutes)
4. For each slot:
   - Parse slot start and end times
   - Convert to total minutes
   - Check if scan falls in range
   - Handle overnight slots (crosses midnight)
5. If no match, find closest slot for error message
6. Return { inSlot, slotStart, slotEnd, slotIndex }
```

**Return Values**:
```javascript
// In slot
{
  inSlot: true,
  slotStart: "06:00",
  slotEnd: "07:00",
  slotIndex: 0
}

// Not in slot
{
  inSlot: false,
  slotStart: "07:00",    // Closest slot
  slotEnd: "08:00",
  slotIndex: -1
}
```

**Use Cases**:
- Validating scans in scheduled mode
- Determining if scan is on-time or late
- Generating compliance reports

---

### Schedule Validation

**Function**: `validateScheduleConfig({ startTime, endTime, frequencyMinutes })`  
**Location**: `patrol-backend/src/utils/schedule.js`

**Validation Rules**:

1. **Time Format**:
   - Must match regex: `/^([01]?[0-9]|2[0-3]):[0-5][0-9]$/`
   - Examples: `06:00`, `18:30`, `00:00`

2. **Same-Day Schedule Duration**:
   - If not overnight, duration must be > 0
   - Duration must not exceed 12 hours (720 minutes)

3. **Frequency Range**:
   - Minimum: 15 minutes
   - Maximum: 480 minutes (8 hours)
   - Must be a number

**Error Messages**:
```javascript
[
  "startTime must be in HH:MM format",
  "endTime must be in HH:MM format",
  "End time must be after start time for same-day schedules",
  "Schedule cannot exceed 12 hours",
  "frequencyMinutes is required and must be a number",
  "frequencyMinutes must be at least 15 minutes",
  "frequencyMinutes must not exceed 480 minutes (8 hours)"
]
```

---

## User Workflows

### Workflow 1: Enable Scheduled Mode (First Time)

**Steps**:
1. Admin opens Settings page
2. System loads current mode (FREE) and any saved config
3. Admin configures schedule:
   - Set start time: `06:00`
   - Set end time: `18:00`
   - Set interval: `60 minutes`
4. Admin clicks "Preview Schedule"
5. System validates config and shows 12 slots
6. Admin reviews preview (looks good)
7. Admin clicks "Activate Scheduled Mode"
8. System saves config to database
9. System switches patrol mode to SCHEDULED
10. Toast notification: "Scheduled mode activated"
11. Guards now must scan within time slots

**Time Estimate**: 2-3 minutes

---

### Workflow 2: Update Schedule While in Scheduled Mode

**Steps**:
1. Admin opens Settings page
2. System loads current mode (SCHEDULED) and config
3. Admin modifies schedule:
   - Change interval from 60 to 120 minutes
4. Admin clicks "Preview Changes"
5. System shows new schedule (6 slots instead of 12)
6. Admin clicks "Save schedule changes"
7. System updates config in database
8. Toast notification: "Schedule configuration saved"
9. Mode remains SCHEDULED
10. New schedule takes effect immediately

**Time Estimate**: 1-2 minutes

---

### Workflow 3: Switch from Scheduled to Free Mode

**Steps**:
1. Admin opens Settings page
2. Current mode is SCHEDULED
3. Admin clicks "Switch to Free Mode" button
4. System changes patrol mode to FREE
5. Toast notification: "Free mode activated"
6. Schedule config remains saved in database (can reactivate later)
7. Guards can now scan anytime without slot constraints

**Time Estimate**: 10 seconds

**Note**: Schedule config is NOT deleted, only deactivated.

---

### Workflow 4: Configure Overnight Schedule

**Steps**:
1. Admin opens Settings page (mode is FREE)
2. Admin configures overnight schedule:
   - Start: `20:00` (8 PM)
   - End: `06:00` (6 AM next day)
   - Interval: `120 minutes` (2 hours)
3. System detects overnight schedule and shows indicator:
   - "Overnight schedule: patrols run from 20:00 to 06:00 (next day)"
4. Admin clicks "Preview Schedule"
5. System generates 5 slots:
   - 20:00-22:00, 22:00-00:00, 00:00-02:00, 02:00-04:00, 04:00-06:00
6. Admin clicks "Activate Scheduled Mode"
7. System saves config and switches mode
8. Overnight patrols are now enforced

**Time Estimate**: 2-3 minutes

---

### Workflow 5: Preview Without Saving

**Steps**:
1. Admin opens Settings page
2. Admin experiments with different configurations:
   - Try 30-minute intervals → preview shows 24 slots
   - Try 2-hour intervals → preview shows 6 slots
   - Try different start/end times
3. Admin previews each configuration
4. Admin decides on best schedule
5. Admin saves chosen configuration

**Purpose**: Allows experimentation before committing to a schedule.

**Time Estimate**: 5-10 minutes

---

## Time Zone Handling

### System Time Zone
**PatrolScan operates in East Africa Time (EAT / UTC+3)**

### Time Conversions

#### 1. Schedule Configuration
- Times entered by admin are in **local time** (EAT)
- Example: Admin enters `06:00` → means 6:00 AM Nairobi time
- Stored in database as strings: `"06:00"`, `"18:00"`

#### 2. Slot Generation
- Uses fixed reference date: `2000-01-01T00:00:00.000Z`
- Avoids date-related bugs and DST issues
- Times remain consistent regardless of when generated

#### 3. Scan Time Validation
- Scan time received from guard device in **UTC**
- Backend converts to Nairobi time (UTC+3) for comparison
- Conversion formula: `scanTimeNairobi = scanTimeUTC + 3 hours`
- Comparison done using minutes-of-day (0-1439)

**Example**:
```javascript
// Guard scans at 06:30 Nairobi time
// Device sends: 2026-12-24T03:30:00.000Z (UTC)
// Backend converts: 2026-12-24T06:30:00 EAT (UTC+3)
// Extracts: 06:30 → 390 minutes
// Checks against slots: 06:00-07:00 → IN SLOT ✓
```

#### 4. Frontend Display
- All times shown in 24-hour format
- No AM/PM designations
- Uses browser's `toLocaleTimeString('en-KE')` for consistency

---

## Validation Rules

### Complete Validation Checklist

#### Start Time & End Time
- ✓ Required fields
- ✓ Format: `HH:MM` (24-hour)
- ✓ Hours: 00-23
- ✓ Minutes: 00-59
- ✓ Examples: `06:00`, `18:30`, `23:59`, `00:00`

#### Same-Day Schedule
- ✓ End time must be after start time
- ✓ Duration must not exceed 12 hours (720 minutes)
- ✗ Invalid: Start `06:00`, End `05:00` (unless overnight intended)

#### Overnight Schedule
- ✓ End time earlier than start time is valid
- ✓ Treated as next-day schedule
- ✓ Example: Start `20:00`, End `06:00` = 10-hour overnight

#### Midnight Handling
- ✓ End time `00:00` is valid
- ✓ Treated as midnight of next day
- ✓ Example: Start `22:00`, End `00:00` = 2-hour schedule

#### Frequency (Interval)
- ✓ Required field
- ✓ Must be a number
- ✓ Minimum: 15 minutes
- ✓ Maximum: 480 minutes (8 hours)
- ✓ Recommended: 60, 120, 180, 240 minutes
- ✗ Invalid: 10 minutes (too short)
- ✗ Invalid: 600 minutes (too long)

#### Slot Count Limit
- ✓ Maximum 100 slots allowed
- ✓ Prevents server overload and UI clutter
- ✗ Invalid: 15-minute interval over 24 hours = 96 slots (OK)
- ✗ Invalid: 5-minute interval over 12 hours = 144 slots (TOO MANY)

#### Patrol Mode
- ✓ Must be `'FREE'` or `'SCHEDULED'`
- ✗ Invalid: `'CUSTOM'`, `'MIXED'`, `null`

---

## Common Scenarios

### Scenario 1: 24/7 Operation with 2-Hour Patrols
**Requirement**: Guards patrol entire site every 2 hours, 24 hours a day.

**Configuration**:
```
Start: 00:00
End: 00:00 (next day)
Interval: 120 minutes
```

**Result**: 12 slots covering full 24-hour period
```
00:00-02:00, 02:00-04:00, 04:00-06:00, 06:00-08:00,
08:00-10:00, 10:00-12:00, 12:00-14:00, 14:00-16:00,
16:00-18:00, 18:00-20:00, 20:00-22:00, 22:00-00:00
```

---

### Scenario 2: Business Hours Only
**Requirement**: Office building, patrols only during business hours (8 AM - 6 PM).

**Configuration**:
```
Start: 08:00
End: 18:00
Interval: 60 minutes
```

**Result**: 10 slots
```
08:00-09:00, 09:00-10:00, 10:00-11:00, 11:00-12:00, 12:00-13:00,
13:00-14:00, 14:00-15:00, 15:00-16:00, 16:00-17:00, 17:00-18:00
```

---

### Scenario 3: Night Shift Only
**Requirement**: Factory night shift, patrols from 8 PM to 6 AM.

**Configuration**:
```
Start: 20:00
End: 06:00
Interval: 90 minutes
```

**Result**: 6-7 overnight slots
```
20:00-21:30, 21:30-23:00, 23:00-00:30, 00:30-02:00,
02:00-03:30, 03:30-05:00, 05:00-06:30 (cut off at 06:00)
```

---

### Scenario 4: Flexible Weekend Schedule
**Requirement**: Weekend security needs hourly patrols, but only during daylight (6 AM - 8 PM).

**Configuration**:
```
Start: 06:00
End: 20:00
Interval: 60 minutes
```

**Result**: 14 slots
```
06:00-07:00, 07:00-08:00, ..., 19:00-20:00
```

**Admin Action**: Enable scheduled mode on Friday, disable on Monday.

---

### Scenario 5: High-Security Site
**Requirement**: Bank vault requires very frequent patrols (every 15 minutes) during operating hours.

**Configuration**:
```
Start: 07:00
End: 19:00
Interval: 15 minutes
```

**Result**: 48 slots
```
07:00-07:15, 07:15-07:30, 07:30-07:45, 07:45-08:00, ...
```

**Warning**: Generates many slots. Consider guard workload and feasibility.

---

## Technical Implementation Notes

### 1. Fixed Reference Date
**Why**: The system uses `2000-01-01` as a reference date for slot generation.

**Reason**:
- Avoids date-related bugs (leap years, month boundaries)
- Consistent slot generation regardless of current date
- Simplifies time-of-day comparisons
- No DST (Daylight Saving Time) issues

**Code**:
```javascript
const refDate = new Date('2000-01-01T00:00:00.000Z')
let current = new Date(refDate)
current.setHours(startHour, startMin, 0, 0)
```

### 2. Time Comparison Strategy
**Method**: Convert times to "total minutes of day" (0-1439).

**Example**:
```javascript
// 06:30 → (6 * 60) + 30 = 390 minutes
// 18:45 → (18 * 60) + 45 = 1125 minutes
```

**Benefits**:
- Simple integer comparison
- Handles overnight schedules elegantly
- No date arithmetic needed

### 3. Overnight Logic
**Detection**:
```javascript
const isOvernight = endHour < startHour || 
                   (endHour === startHour && endMin < startMin)
```

**Handling**:
```javascript
if (isOvernight) {
  // If scan is after start OR before end
  if (scanTotalMinutes >= startTotal || scanTotalMinutes < endTotal) {
    return { inSlot: true }
  }
}
```

### 4. Slot Count Protection
**Limit**: Maximum 100 slots per schedule.

**Reason**:
- Prevents UI from rendering thousands of elements
- Protects backend from excessive computation
- Encourages reasonable patrol frequencies

**Error Message**:
```
"Too many slots (150). Please increase the frequency."
```

---

## Security Considerations

### 1. Role-Based Access
- Only admins can access `/settings` endpoints
- Middleware: `requireAuth` + `requireRole(['admin'])`
- Super-admins and regular admins have same settings access

### 2. Input Validation
- All inputs validated on backend
- Time format regex check
- Frequency range check
- Schedule duration limits

### 3. Database Constraints
- Foreign key to admins table
- One config per admin (enforced by query logic)
- No orphaned configs

### 4. Guard Impact
- Guards cannot modify settings
- Guards see schedule (read-only) in their app
- Settings changes apply to all guards under that admin

---

## Future Enhancements

### Potential Features
1. **Multiple Schedules**: Different schedules for weekdays/weekends
2. **Schedule Templates**: Save/load preset configurations
3. **Zone-Based Scheduling**: Different schedules per checkpoint zone
4. **Holiday Exceptions**: Skip patrols on specific dates
5. **Notification Preferences**: Alerts for missed/late patrols
6. **Schedule History**: Track when changes were made
7. **Bulk Operations**: Apply schedule to multiple admins
8. **Advanced Validation**: Prevent overlapping shifts
9. **Mobile Settings**: Configure from guard mobile app
10. **Analytics Dashboard**: Show compliance trends over time

---

## Troubleshooting

### Issue 1: "Too many slots" Error
**Symptom**: Preview fails with "Too many slots (150)" message.

**Cause**: Frequency too low + long schedule duration.

**Solution**:
- Increase frequency (e.g., 15 min → 60 min)
- Reduce schedule duration
- Split into multiple schedules

---

### Issue 2: Overnight Schedule Not Working
**Symptom**: Slots not generated correctly for overnight schedule.

**Diagnosis**:
- Check if end time < start time
- Check if end time is `00:00`

**Solution**:
- Ensure overnight indicator appears in UI
- Verify slots cross midnight correctly
- Test with specific guard scan times

---

### Issue 3: Schedule Changes Not Reflected
**Symptom**: Guards still see old schedule.

**Diagnosis**:
- Check if config was saved (look for success toast)
- Check if mode is SCHEDULED
- Verify admin is logged in correctly

**Solution**:
- Click "Save schedule changes"
- Ensure guards refresh their app
- Check backend logs for save errors

---

### Issue 4: Scans Marked as Late When On-Time
**Symptom**: Guard scans within slot but marked late.

**Diagnosis**:
- Time zone mismatch
- Clock sync issues on guard device
- Slot boundaries miscalculated

**Solution**:
- Verify server time zone (should be EAT/UTC+3)
- Check guard device clock accuracy
- Review `isTimeInScheduledSlot` logic
- Add logging to show actual scan time vs slot times

---

## Testing Checklist

### Manual Testing

#### Test 1: Switch Modes
- [ ] Switch from FREE to SCHEDULED
- [ ] Switch from SCHEDULED to FREE
- [ ] Verify toast notifications appear
- [ ] Refresh page and verify mode persists

#### Test 2: Save Schedule Config
- [ ] Enter valid times and frequency
- [ ] Click "Preview Schedule"
- [ ] Verify slots display correctly
- [ ] Click "Save without activating"
- [ ] Verify success message

#### Test 3: Overnight Schedule
- [ ] Set start > end (e.g., 20:00 to 06:00)
- [ ] Verify overnight indicator appears
- [ ] Preview schedule
- [ ] Verify slots cross midnight
- [ ] Check slot count is reasonable

#### Test 4: Validation Errors
- [ ] Enter invalid time format (e.g., "25:00")
- [ ] Set frequency < 15 minutes
- [ ] Set frequency > 480 minutes
- [ ] Verify error messages display

#### Test 5: Preview Feature
- [ ] Preview multiple configurations
- [ ] Verify slot count matches expected
- [ ] Check slot times are sequential
- [ ] Verify preview clears on new config

#### Test 6: Activate Scheduled Mode
- [ ] Configure schedule in FREE mode
- [ ] Preview schedule (required)
- [ ] Click "Activate Scheduled Mode"
- [ ] Verify mode switches and config saves
- [ ] Check UI updates correctly

#### Test 7: Edge Cases
- [ ] Start: 00:00, End: 00:00
- [ ] Start: 00:00, End: 23:59
- [ ] Start: 23:30, End: 00:30
- [ ] Very short duration (1 hour, 15 min intervals)
- [ ] Very long duration (12 hours, 480 min intervals)

---

## API Usage Examples

### Example 1: Check Current Settings
```bash
curl -X GET http://localhost:5000/settings/patrol-mode \
  -H "Authorization: Bearer <token>"

# Response
{
  "patrolMode": "FREE"
}
```

### Example 2: Activate Scheduled Mode
```bash
# Step 1: Save schedule config
curl -X POST http://localhost:5000/settings/schedule-config \
  -H "Authorization: Bearer <token>" \
  -H "Content-Type: application/json" \
  -d '{
    "startTime": "06:00",
    "endTime": "18:00",
    "frequencyMinutes": 60
  }'

# Step 2: Switch mode
curl -X PUT http://localhost:5000/settings/patrol-mode \
  -H "Authorization: Bearer <token>" \
  -H "Content-Type: application/json" \
  -d '{
    "patrolMode": "SCHEDULED"
  }'
```

### Example 3: Preview Without Saving
```bash
curl -X POST http://localhost:5000/settings/schedule-preview \
  -H "Authorization: Bearer <token>" \
  -H "Content-Type: application/json" \
  -d '{
    "startTime": "08:00",
    "endTime": "17:00",
    "frequencyMinutes": 90
  }'

# Response
{
  "totalSlots": 6,
  "slots": [...]
}
```

---

## Summary

The Settings system provides flexible patrol configuration for administrators:

✓ **Two patrol modes**: Free (anytime) and Scheduled (time slots)  
✓ **Configurable schedules**: Start/end times + frequency intervals  
✓ **Preview feature**: See generated slots before activating  
✓ **Overnight support**: Schedules can cross midnight  
✓ **Per-admin settings**: Each admin controls their organization  
✓ **Time zone handling**: Consistent EAT (UTC+3) time zone  
✓ **Robust validation**: Prevents invalid configurations  
✓ **User-friendly UI**: Clear mode switching and schedule management  

**Key Principle**: Flexibility without complexity. Admins can easily switch between modes and adjust schedules as security needs change.

---

**Last Updated**: December 24, 2026  
**Maintained By**: PatrolScan Development Team  
**Contact**: For questions about settings functionality
