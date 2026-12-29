# PatrolScan System - Deployment Guide
## Complete Implementation & Operations Manual

**Document Version:** 1.0  
**Prepared For:** Company Deployment  
**Deployment Date:** December 29, 2026  
**System Status:** Production Ready  

---

## Table of Contents

1. [System Overview](#system-overview)
2. [User Roles & Access Levels](#user-roles--access-levels)
3. [Getting Started Guide](#getting-started-guide)
4. [Patrol Operations](#patrol-operations)
5. [Assignment Management](#assignment-management)
6. [Checkpoint Management](#checkpoint-management)
7. [Incident Reporting](#incident-reporting)
8. [System Settings](#system-settings)
9. [Mobile App Usage (Guards)](#mobile-app-usage-guards)
10. [Reports & Analytics](#reports--analytics)
11. [Troubleshooting](#troubleshooting)
12. [Best Practices](#best-practices)

---

## System Overview

### What is PatrolScan?

PatrolScan is a comprehensive security patrol management system that enables organizations to:

- **Track security patrols** in real-time using QR code scanning
- **Manage guard assignments** and schedules
- **Monitor checkpoint compliance** across your facilities
- **Generate reports** for audit and compliance purposes
- **Respond to incidents** with photo documentation
- **Analyze patterns** to optimize security operations

### System Architecture

**Components:**
- **Admin Dashboard** - Web-based management interface (desktop/tablet)
- **Mobile PWA** - Guard-facing mobile application (smartphones)
- **Backend API** - Secure data processing and storage
- **Database** - PostgreSQL for reliable data persistence

**Access URLs:**
- Admin Dashboard: `https://your-company.vercel.app`
- Guard Mobile App: `https://your-company.vercel.app/guard-login`

---

## User Roles & Access Levels

### 1. Admin Role

**Who:** Site managers, security directors, operations managers

**Capabilities:**
- ✓ View organization-wide dashboard and analytics
- ✓ Create, edit, and delete checkpoints
- ✓ Invite and manage supervisors
- ✓ Create and manage guards
- ✓ Create patrol assignments for any guard
- ✓ Configure system-wide settings (patrol modes, schedules)
- ✓ View all incidents and patrol logs
- ✓ Generate comprehensive reports
- ✓ Access full audit trails

**Access:** Web dashboard on desktop or tablet

---

### 2. Supervisor Role

**Who:** Shift supervisors, team leads, regional managers

**Capabilities:**
- ✓ View assigned guards' performance on dashboard
- ✓ Create and manage guards under their supervision
- ✓ Create patrol assignments for their team
- ✓ View incidents from their guards only
- ✓ Monitor real-time patrol progress
- ✓ Respond to SOS alerts from their guards
- ✓ Access checkpoint management
- ✓ View patrol logs for their team
- ✓ Generate team-specific reports

**Limitations:**
- ✗ Cannot modify system-wide settings
- ✗ Cannot view other supervisors' guards or data
- ✗ Cannot manage admin accounts

**Access:** Web dashboard on desktop or tablet

---

### 3. Guard Role

**Who:** Security personnel performing physical patrols

**Capabilities:**
- ✓ Scan checkpoint QR codes via mobile camera
- ✓ View assigned patrol routes and schedules
- ✓ Report incidents with photos and descriptions
- ✓ Send SOS/assistance alerts to supervisors
- ✓ View personal scan history
- ✓ Access assigned checkpoints list

**Limitations:**
- ✗ No access to admin dashboard
- ✗ Cannot view other guards' data
- ✗ Cannot modify assignments or settings

**Access:** Mobile app via smartphone browser

---

## Getting Started Guide

### For Administrators

#### Initial Setup (First Time Only)

1. **Access the System**
   - Navigate to: `https://your-company.vercel.app/admin-login`
   - Enter your admin credentials (provided during setup)

2. **Review Dashboard**
   - Familiarize yourself with the Command Center
   - Check active alerts and notifications
   - Review today's patrol statistics

3. **Set Up Checkpoints**
   - Go to: Setup → Checkpoints
   - Click "+ New Checkpoint"
   - For each checkpoint:
     - Enter name (e.g., "Main Gate", "Building A Lobby")
     - Add location description
     - Upload/generate QR code
     - Save checkpoint
   - Print and mount QR codes at physical locations

4. **Invite Supervisors** (if applicable)
   - Go to: Setup → Staff
   - Click "Invite Supervisor"
   - Enter: Name, Email, Phone
   - System sends invitation email
   - Supervisor sets their password via email link

5. **Create Guards**
   - Go to: Setup → Guards (or Staff if admin)
   - Click "+ New Guard"
   - Enter: Full Name, 4-digit PIN
   - Assign to supervisor (if applicable)
   - Share credentials with guard

6. **Configure Patrol Settings**
   - Go to: Setup → Settings
   - Choose patrol mode:
     - **Free Mode:** Guards patrol anytime (flexible)
     - **Scheduled Mode:** Guards must patrol within time slots (structured)
   - If Scheduled Mode:
     - Set start time (e.g., 06:00)
     - Set end time (e.g., 18:00)
     - Set frequency (e.g., every 60 minutes)
     - Set grace period (e.g., 10 minutes late allowed)
     - Preview schedule before activating

#### Daily Operations

**Morning Routine:**
1. Log in to dashboard
2. Check overnight patrol completion
3. Review any incidents or alerts
4. Create today's assignments
5. Verify all guards have active assignments

**During Shift:**
- Monitor real-time patrol progress
- Respond to SOS alerts immediately
- Check for missed patrols
- Review incident reports

**End of Shift:**
- Verify all assignments completed
- Review patrol logs
- Address any compliance issues
- Export reports if needed

---

### For Supervisors

#### Initial Access

1. **Accept Invitation**
   - Check email for invitation from PatrolScan
   - Click "Accept Invitation" link
   - Set your password (minimum 8 characters)

2. **First Login**
   - Navigate to: `https://your-company.vercel.app/admin-login`
   - Enter: Your email and password
   - You'll see the Supervisor Dashboard

3. **Set Up Your Team**
   - Go to: Guards
   - Create guard accounts for your team
   - Share login credentials (name + PIN) securely

#### Daily Operations

**Start of Shift:**
1. Log in and check dashboard
2. Create assignments for your guards:
   - Click "Upcoming Patrols" → "+ New Assignment"
   - Select guard from your team
   - Select checkpoints for patrol route
   - Set shift times
   - Preview rounds (if Scheduled mode)
   - Create assignment
3. Brief guards on their routes

**During Shift:**
- Monitor patrol progress on dashboard
- Watch for late/missed patrols
- Respond to guard SOS alerts
- Review incident photos and descriptions

**End of Shift:**
- Verify all assignments completed
- Review guard performance
- Note any issues for reporting

---

### For Guards

#### First Time Setup

1. **Receive Credentials**
   - Your supervisor will give you:
     - Your full name (username)
     - 4-digit PIN

2. **Access Mobile App**
   - Open browser on your smartphone
   - Go to: `https://your-company.vercel.app/guard-login`
   - Bookmark this page for easy access

3. **Install as PWA** (Recommended)
   - **iPhone:**
     - Tap Share button
     - Tap "Add to Home Screen"
     - Name it "PatrolScan"
     - Tap "Add"
   - **Android:**
     - Tap menu (⋮)
     - Tap "Install app" or "Add to Home Screen"
     - Confirm

4. **First Login**
   - Enter your full name
   - Enter your 4-digit PIN using on-screen keypad
   - Grant camera permission when prompted

#### Starting Your Patrol

1. **Open App**
   - Tap PatrolScan icon on home screen

2. **View Assignment**
   - See your active assignment card
   - Shows:
     - Shift times
     - Checkpoints to scan
     - Current progress
     - Next checkpoint

3. **Begin Scanning**
   - Tap "Start Patrol" or camera icon
   - Point camera at checkpoint QR code
   - Hold steady until scan completes
   - See confirmation message
   - Move to next checkpoint

4. **Report Incidents** (if needed)
   - Tap "Report Incident" button
   - Take photo of issue
   - Add description
   - Submit report

5. **SOS Alert** (emergencies only)
   - Tap SOS button
   - Supervisor receives immediate alert
   - Wait for assistance

---

## Patrol Operations

### Understanding Patrol Modes

#### Free Mode (Flexible Patrols)

**When to Use:**
- Small sites with 1-2 guards
- Irregular patrol needs
- Variable security requirements
- 24/7 operations without strict timing

**How it Works:**
- Guards can scan checkpoints anytime during their shift
- System logs all scans with timestamps
- No time slot restrictions
- Supervisors review completion manually

**Example:**
```
Assignment: John Smith
Shift: 6:00 AM - 2:00 PM
Checkpoints: Gate A, Lobby, Roof (3 checkpoints)
Requirement: Scan all 3 checkpoints sometime during shift
```

---

#### Scheduled Mode (Time-Based Patrols)

**When to Use:**
- High-security facilities
- Contract requirements (e.g., "hourly patrols")
- Large sites with multiple guards
- Compliance audits required

**How it Works:**
- System generates time slots based on frequency
- Guards must scan within each time slot (+ grace period)
- System tracks on-time vs late scans
- Automatic compliance reporting

**Example:**
```
Assignment: John Smith
Shift: 6:00 AM - 2:00 PM
Frequency: Every hour
Checkpoints: Gate A, Lobby, Roof (3 checkpoints)

Generated Rounds:
- Round 1: 06:00-07:00 (scan all 3 checkpoints)
- Round 2: 07:00-08:00 (scan all 3 checkpoints)
- Round 3: 08:00-09:00 (scan all 3 checkpoints)
...
- Round 8: 13:00-14:00 (scan all 3 checkpoints)

Total: 8 rounds × 3 checkpoints = 24 required scans
Grace Period: 10 minutes after each round ends
```

---

### Creating Patrol Assignments

#### Step-by-Step Process

1. **Navigate to Assignments**
   - Click "Operations" → "Upcoming Patrols"

2. **Click "+ New Assignment"**

3. **Fill Assignment Form:**

   **Guard Selection:**
   - Select guard from dropdown
   - Shows only your assigned guards (supervisors)
   - Shows all guards (admins)

   **Checkpoint Selection:**
   - Multi-select checkpoints from list
   - Choose patrol route (minimum 1 checkpoint)
   - Order doesn't matter (guards can scan in any sequence)

   **Shift Times:**
   - **Date:** Select patrol date
   - **Start Time:** When shift begins (e.g., 06:00)
   - **End Time:** When shift ends (e.g., 14:00)
   - **Note:** Times are in your local timezone (Nairobi EAT)

   **Additional Notes** (optional):
   - Add special instructions
   - Note any hazards or concerns
   - Provide contact information

4. **Preview** (Scheduled Mode Only)
   - System shows generated rounds
   - Review time slots and checkpoint requirements
   - Verify total scans required

5. **Create Assignment**
   - Click "Create Assignment"
   - Guard receives assignment immediately
   - Assignment appears in Upcoming Patrols list

#### Assignment Examples

**Example 1: Morning Shift (Scheduled Mode)**
```
Guard: John Smith
Checkpoints: Main Gate, Lobby, Parking Lot (3 checkpoints)
Date: December 29, 2026
Time: 06:00 - 14:00 (8 hours)
Frequency: 60 minutes
Grace: 10 minutes

Result: 8 rounds, 24 total scans required
```

**Example 2: Night Security (Free Mode)**
```
Guard: Mary Johnson
Checkpoints: All perimeter checkpoints (8 checkpoints)
Date: December 29, 2026
Time: 20:00 - 06:00 (10 hours overnight)
Mode: FREE

Result: Scan all 8 checkpoints at least once during shift
```

**Example 3: High-Frequency Patrol (Scheduled Mode)**
```
Guard: David Lee
Checkpoints: Vault, Server Room (2 checkpoints)
Date: December 29, 2026
Time: 08:00 - 17:00 (9 hours)
Frequency: 15 minutes
Grace: 5 minutes

Result: 36 rounds, 72 total scans required
```

---

### Managing Active Assignments

#### Viewing Assignment Status

**Assignment Card Shows:**
- Guard name and photo
- Shift time (start/end)
- Status badge:
  - 🔵 **Upcoming** - Not started yet
  - 🟢 **In Progress** - Guard actively patrolling
  - 🟡 **Partial** - Shift ended, incomplete scans
  - 🔴 **Missed** - No scans recorded
  - ⚫ **Cancelled** - Manually cancelled
  - ✅ **Completed** - All scans done

**Progress Indicators:**
- **Free Mode:** "X scans completed"
- **Scheduled Mode:** "Round X/Y (Z scans)"

#### Reassigning Patrols Mid-Shift

**When to Reassign:**
- Guard calls in sick
- Guard needs assistance
- Coverage gap identified
- Guard completing early

**How to Reassign:**
1. Find assignment in Upcoming Patrols
2. Click assignment card → "⋮" menu
3. Select "Reassign"
4. Choose replacement guard
5. Add reassignment reason
6. Confirm

**What Happens:**
- Original assignment marked "reassigned"
- New assignment created for replacement guard
- Original guard can no longer scan
- New guard sees assignment immediately
- Progress resets for new guard

#### Cancelling Assignments

**When to Cancel:**
- Site closure
- Emergency situation
- Staffing changes
- Assignment created in error

**How to Cancel:**
1. Find assignment
2. Click "⋮" menu → "Cancel"
3. Select cancellation reason:
   - Guard unavailable
   - Site closed
   - Emergency
   - Other (specify)
4. Confirm cancellation

**Result:**
- Assignment status → "cancelled"
- Guard no longer sees assignment
- Scans already completed are preserved
- Assignment remains in history for audits

---

## Assignment Management

### Upcoming Patrols Dashboard

**What You'll See:**
- List of all assignments (today and future)
- Status badges for each assignment
- Filter options:
  - By date range
  - By guard
  - By status
  - By checkpoint

**Real-Time Updates:**
- Dashboard refreshes every 30 seconds
- Status changes reflect immediately
- Scan counts update automatically

### Assignment Details Modal

**Click any assignment to view:**
- Complete shift information
- Checkpoint list with scan status
- Round breakdown (Scheduled mode)
- Timeline of scans
- Incident reports from guard
- Guard contact information

**Available Actions:**
- Edit assignment (before it starts)
- Reassign to another guard
- Cancel assignment
- Send reminder to guard
- View full scan history
- Export assignment report

### Round Management (Scheduled Mode)

**Viewing Rounds:**
1. Click assignment card
2. Click "View Rounds" button
3. See list of all time slots:
   - Slot 1: 06:00-07:00 ✓ Completed (3/3 scans)
   - Slot 2: 07:00-08:00 ✓ Completed (3/3 scans)
   - Slot 3: 08:00-09:00 ⚠ Partial (2/3 scans)
   - Slot 4: 09:00-10:00 ⏳ In Progress (1/3 scans)
   - Slot 5: 10:00-11:00 📅 Upcoming

**Round Status Indicators:**
- ✓ **Completed** - All checkpoints scanned on time
- 🕐 **Completed Late** - All scanned, some after grace period
- ⚠ **Partial** - Some checkpoints scanned, slot expired
- ✗ **Missed** - No checkpoints scanned, slot expired
- ⏳ **In Progress** - Within slot time + grace period
- 📅 **Upcoming** - Slot not started yet

**Grace Period Explained:**
- Guards can scan up to X minutes after slot ends
- Scans within grace count as "late" but accepted
- Example: Slot 06:00-07:00, Grace 10 min
  - Scan at 06:45 → ✓ On time
  - Scan at 07:05 → 🕐 Late (but counted)
  - Scan at 07:15 → ✗ Missed (outside grace)

---

## Checkpoint Management

### Understanding Checkpoints

**What is a Checkpoint?**
- Physical location requiring guard verification
- Identified by unique QR code
- Can be indoor or outdoor
- Part of patrol routes

**Common Checkpoint Types:**
- Entry/exit gates
- Building lobbies
- Stairwells
- Parking areas
- Perimeter fences
- Equipment rooms
- Loading docks
- Roof access

### Creating Checkpoints

**Step-by-Step:**

1. **Navigate to Checkpoints**
   - Go to: Setup → Checkpoints

2. **Click "+ New Checkpoint"**

3. **Fill Checkpoint Information:**

   **Name** (Required):
   - Short, descriptive name
   - Examples: "Main Gate", "Building A - Lobby", "North Fence Line"

   **Location** (Recommended):
   - Detailed description
   - Examples: "Front entrance facing Main Street"
   - Helps guards locate checkpoint

   **Notes** (Optional):
   - Special instructions
   - Hazards or concerns
   - Access requirements
   - Examples: "Keycard required", "Watch for loose railing"

4. **Generate QR Code:**
   - System auto-generates unique QR code
   - Or upload custom QR code if preferred

5. **Save Checkpoint**

6. **Print QR Code:**
   - Click "Download QR Code"
   - Print on durable, weather-resistant material
   - Recommended: Laminate or use plastic enclosure

7. **Mount QR Code:**
   - Place at eye level (5-6 feet high)
   - Ensure good lighting
   - Protect from weather if outdoor
   - Use tamper-evident mounting

### Editing Checkpoints

**What You Can Change:**
- Checkpoint name
- Location description
- Notes
- Status (active/inactive)

**What You Cannot Change:**
- QR code content (would break existing assignments)
- Historical scan data

**How to Edit:**
1. Go to Checkpoints page
2. Click checkpoint row
3. Update information
4. Click "Save Changes"

### Deactivating Checkpoints

**When to Deactivate:**
- Checkpoint removed or relocated
- Area no longer accessible
- Checkpoint damaged/destroyed
- Site changes

**How to Deactivate:**
1. Go to Checkpoints page
2. Click checkpoint → "⋮" menu
3. Select "Deactivate"
4. Confirm

**Result:**
- Checkpoint hidden from new assignments
- Existing assignments unaffected
- Historical data preserved
- Can reactivate later if needed

---

## Incident Reporting

### Understanding Incidents

**What Qualifies as an Incident?**
- Safety hazards (broken glass, spills, etc.)
- Security concerns (open door, broken lock)
- Equipment issues (broken light, damaged fence)
- Suspicious activity
- Medical emergencies
- Any situation requiring attention

### Guard Incident Reporting (Mobile)

**How Guards Report:**

1. **Tap "Report Incident" Button**
   - Available on scan confirmation screen
   - Or via main menu

2. **Take Photo**
   - Camera opens automatically
   - Take clear photo of issue
   - Can retake if needed

3. **Add Description**
   - Briefly describe what happened
   - Include relevant details:
     - What you saw
     - When it occurred
     - Any immediate actions taken

4. **Mark Severity** (if available)
   - Low: Minor issues
   - Medium: Requires attention soon
   - High: Urgent, immediate action needed
   - Emergency: Call authorities

5. **Submit Report**
   - Report sent to supervisor immediately
   - Guard receives confirmation
   - Can continue patrol

### Supervisor Incident Management

**Viewing Incidents:**
1. Go to: Operations → Incidents
2. See list of all incidents from your guards
3. Filter by:
   - Date
   - Guard
   - Severity
   - Status (open/closed)

**Incident Card Shows:**
- Guard name
- Timestamp
- Location (checkpoint)
- Photo
- Description
- Severity level
- Status (open/acknowledged/resolved)

**Responding to Incidents:**

1. **Acknowledge Incident**
   - Click incident card
   - Click "Acknowledge"
   - Adds your name and timestamp

2. **Add Follow-Up Notes**
   - Document actions taken
   - Assign to maintenance/other teams
   - Set follow-up reminders

3. **Resolve Incident**
   - After issue addressed:
   - Click "Mark as Resolved"
   - Add resolution notes
   - Incident archived

**SOS Alerts:**
- Guards can send emergency alerts
- SOS button on mobile app
- You receive immediate notification
- Shows guard location (if GPS enabled)
- **Action:** Contact guard immediately, dispatch help

---

## System Settings

### Patrol Mode Configuration

**Location:** Setup → Settings

#### Switching Between Modes

**Current Mode Display:**
- Shows active mode (FREE or SCHEDULED)
- Color-coded indicator

**To Change Mode:**

**Option 1: Enable FREE Mode**
1. Click "Free Mode" card
2. Confirm switch
3. Mode changes immediately
4. Existing assignments unaffected

**Option 2: Enable SCHEDULED Mode**
1. Configure schedule first (see below)
2. Click "Preview Schedule"
3. Review generated time slots
4. Click "Activate Scheduled Mode"
5. Mode changes immediately

#### Configuring Scheduled Mode

**Schedule Parameters:**

**Start Time:**
- When patrol schedule begins each day
- Format: HH:MM (24-hour)
- Example: 06:00 (6:00 AM)

**End Time:**
- When patrol schedule ends
- Format: HH:MM (24-hour)
- Example: 18:00 (6:00 PM)
- **Note:** Can be earlier than start time for overnight (e.g., 20:00 to 06:00)

**Frequency:**
- Time between patrol rounds
- Options:
  - 15 minutes (very frequent)
  - 30 minutes
  - 60 minutes (hourly - recommended)
  - 90 minutes
  - 2 hours
  - 3 hours
  - 4 hours
  - 6 hours
  - 8 hours

**Grace Period:**
- Extra time allowed after slot ends
- Options:
  - 0 minutes (no grace - strict)
  - 5 minutes
  - 10 minutes (recommended)
  - 15 minutes
  - 20 minutes
  - 30 minutes

**Example Configuration:**
```
Start Time: 06:00
End Time: 18:00
Frequency: 60 minutes
Grace Period: 10 minutes

Result: 12 hourly slots from 6am-6pm
Guards can scan up to 10 minutes late per slot
```

#### Preview Feature

**Before Activating:**
1. Enter schedule parameters
2. Click "Preview Schedule"
3. System shows:
   - Total number of slots
   - Each slot's start/end time
   - Total duration
   - Estimated scans per assignment

**Review Checklist:**
- Slot count reasonable?
- Times align with shift schedules?
- Frequency matches security needs?
- Grace period adequate?

**If Satisfied:**
- Click "Activate Scheduled Mode"

**If Not:**
- Adjust parameters
- Preview again
- Repeat until satisfied

---

## Mobile App Usage (Guards)

### Accessing the App

**First Time:**
1. Open phone browser (Chrome/Safari)
2. Go to: `https://your-company.vercel.app/guard-login`
3. Bookmark or install as PWA (see Getting Started)

**Daily Use:**
- Tap PatrolScan icon on home screen
- Opens instantly like native app

### Login Process

**Visual PIN Pad:**
1. Enter your full name in text field
2. Tap numbers on keypad to enter PIN
3. See dots (••••) as you type
4. After 4 digits, auto-submits

**Keyboard Shortcuts:**
- C: Clear PIN
- ← (Backspace): Delete last digit

**Forgot PIN?**
1. Tap "Forgot PIN?" link
2. Contact your supervisor
3. Supervisor generates reset token
4. Use token + new PIN to reset

### Main Screen Overview

**Active Assignment Card:**
- Shows when you have active patrol
- Displays:
  - Shift times
  - Checkpoints list
  - Current progress
  - Next checkpoint to scan

**No Assignment:**
- Shows "No active assignment" message
- Contact supervisor if you should have one

**Quick Actions:**
- 📸 **Scan** - Open camera to scan checkpoint
- 🚨 **SOS** - Send emergency alert (use responsibly)
- 📋 **History** - View your past scans
- ⚙️ **Settings** - Change PIN, logout

### Scanning Checkpoints

**Scanning Process:**

1. **Tap "Start Patrol" or Camera Icon**
   - Camera opens
   - Shows QR code targeting frame

2. **Position Camera:**
   - Point at checkpoint QR code
   - Hold steady
   - Ensure good lighting
   - Distance: 6-12 inches from code

3. **Wait for Scan:**
   - Camera auto-detects QR code
   - Processes scan (1-2 seconds)
   - Shows confirmation message

4. **Scan Result:**
   - ✓ **Success:** "Checkpoint scanned successfully"
   - Shows checkpoint name
   - Shows progress update
   - Can scan next checkpoint

**Scan Status Indicators:**
- ✓ **On Time** - Scanned within slot time
- 🕐 **Late** - Scanned in grace period
- ⚠ **Outside Window** - Scanned too late (still recorded)
- 🔄 **Duplicate** - Already scanned this checkpoint in this round

**If Scan Fails:**
- Check QR code not damaged
- Improve lighting
- Clean camera lens
- Try scanning again
- If persistent, report to supervisor

### Understanding Your Progress

**Free Mode Progress:**
- Shows: "3 of 5 checkpoints scanned"
- Can scan in any order
- Can scan multiple times
- Just complete all before shift ends

**Scheduled Mode Progress:**
- Shows: "Round 2 of 8"
- Must complete all checkpoints in current round
- Then wait for next round time slot
- Progress resets each round

**Current Round (Scheduled):**
- Shows time remaining in slot
- Lists checkpoints:
  - ✓ Completed
  - ⏳ Pending
- Shows next checkpoint to scan

**Next Round:**
- Shows when it starts
- Shows countdown timer
- Get ready to begin next patrol

### Offline Mode

**How it Works:**
- App caches your assignment data
- Scans recorded locally on phone
- When internet returns, scans upload automatically

**What Works Offline:**
- Viewing current assignment
- Scanning checkpoints
- Taking incident photos

**What Needs Internet:**
- Initial login
- Receiving new assignments
- Submitting incident reports
- Viewing scan history

**Best Practice:**
- Connect to WiFi when available
- Keep mobile data enabled
- App syncs automatically when online

### Reporting Incidents from Mobile

(See Incident Reporting section above)

### End of Shift

**Completing Your Patrol:**
1. Scan all assigned checkpoints
2. See "Assignment Completed" message
3. Can logout or stay logged in
4. Next assignment will appear when scheduled

**If Unable to Complete:**
- Document reason (incident report)
- Notify supervisor
- Assignment marked "partial" after shift ends

---

## Reports & Analytics

### Available Reports

#### 1. Patrol Completion Report

**What it Shows:**
- Assignment completion rates
- On-time vs late scans
- Missed patrols
- Guard performance metrics

**Filters:**
- Date range
- Specific guard(s)
- Checkpoint(s)
- Shift times

**Use Cases:**
- Performance reviews
- Compliance audits
- Contract verification
- Identifying training needs

#### 2. Incident Report Log

**What it Shows:**
- All reported incidents
- Photos and descriptions
- Response times
- Resolution status

**Filters:**
- Date range
- Severity level
- Guard
- Status (open/closed)

**Use Cases:**
- Safety audits
- Maintenance tracking
- Insurance claims
- Security assessments

#### 3. Checkpoint Activity Report

**What it Shows:**
- Scan frequency per checkpoint
- Most/least visited locations
- Time patterns
- Coverage gaps

**Filters:**
- Date range
- Specific checkpoint(s)
- Time of day

**Use Cases:**
- Route optimization
- Resource allocation
- Risk assessment
- Site planning

#### 4. Guard Performance Report

**What it Shows:**
- Total scans per guard
- Completion rates
- Average response time
- Incident reports filed

**Filters:**
- Date range
- Specific guard(s)
- Comparison mode

**Use Cases:**
- Performance evaluations
- Scheduling decisions
- Recognition/awards
- Training identification

### Exporting Reports

**Formats Available:**
- PDF (for printing/sharing)
- CSV (for Excel analysis)
- JSON (for system integration)

**How to Export:**
1. Generate report with desired filters
2. Click "Export" button
3. Select format
4. Download file
5. Open in appropriate application

---

## Troubleshooting

### Common Issues & Solutions

#### Issue: Guard Cannot Login

**Symptoms:**
- "Invalid username or PIN" error
- Login page keeps reloading
- Keyboard not working

**Solutions:**

1. **Verify Credentials:**
   - Confirm exact name (case-sensitive initially)
   - Confirm 4-digit PIN
   - Try lowercase/uppercase variations

2. **Clear Browser Cache:**
   - **iPhone:** Settings → Safari → Clear History
   - **Android:** Chrome → Settings → Privacy → Clear Browsing Data

3. **Check Account Status:**
   - Supervisor: Verify guard account is active
   - Check guard not accidentally deleted

4. **Reset PIN:**
   - Supervisor generates reset token
   - Guard uses token to set new PIN

---

#### Issue: QR Code Not Scanning

**Symptoms:**
- Camera opens but doesn't detect code
- "Invalid QR code" error
- Camera freezes

**Solutions:**

1. **Camera Permission:**
   - **iPhone:** Settings → Safari → Camera → Allow
   - **Android:** Settings → Apps → Chrome → Permissions → Camera → Allow

2. **Improve Conditions:**
   - Add more light
   - Avoid glare/reflections
   - Clean camera lens
   - Clean QR code
   - Hold phone steady

3. **Distance & Angle:**
   - 6-12 inches from code
   - Straight-on (not tilted)
   - Code fills most of camera frame

4. **QR Code Issues:**
   - Check code not damaged/faded
   - Replace worn codes
   - Verify code is from PatrolScan system

---

#### Issue: Scans Not Recording

**Symptoms:**
- Scan appears successful but doesn't show in dashboard
- Progress not updating
- "Network error" message

**Solutions:**

1. **Check Internet Connection:**
   - Verify phone has signal
   - Try connecting to WiFi
   - Scans upload when connection restored

2. **Check Assignment:**
   - Verify guard has active assignment
   - Verify checkpoint is in assignment
   - Verify scanning within shift time

3. **Server Status:**
   - Admin: Check backend server is running
   - Contact technical support if widespread

4. **Force Sync:**
   - Guard: Logout and login again
   - Should trigger upload of cached scans

---

#### Issue: Assignment Not Showing

**Symptoms:**
- Guard has no active assignment in app
- Supervisor created assignment but guard doesn't see it

**Solutions:**

1. **Verify Assignment Created:**
   - Supervisor: Check Upcoming Patrols page
   - Verify assignment status is "upcoming" or "in_progress"

2. **Check Times:**
   - Verify assignment start time has passed
   - Verify assignment not in future
   - Verify timezone settings correct

3. **Refresh App:**
   - Guard: Pull down to refresh
   - Or logout and login again

4. **Check Guard Selection:**
   - Supervisor: Verify correct guard selected
   - Check guard not reassigned

---

#### Issue: Scheduled Mode Slots Incorrect

**Symptoms:**
- Too many/too few rounds generated
- Round times don't match expectations
- Gaps in schedule

**Solutions:**

1. **Review Schedule Configuration:**
   - Admin: Go to Settings
   - Verify start/end times correct
   - Verify frequency setting
   - Check for overnight schedule (end < start)

2. **Preview Before Creating:**
   - Always preview assignments
   - Verify round count and times
   - Adjust assignment duration if needed

3. **Consider Assignment Duration:**
   - Rounds only generated within assignment times
   - Short assignments = fewer rounds
   - Example: 2-hour assignment with 60-min frequency = 2 rounds (not 12)

---

#### Issue: Dashboard Not Updating

**Symptoms:**
- Scan counts frozen
- Status not changing
- Old data displayed

**Solutions:**

1. **Refresh Page:**
   - Click refresh button
   - Or press F5 / Cmd+R
   - Auto-refresh every 30 seconds

2. **Check Backend:**
   - Admin: Verify server running
   - Check server logs for errors

3. **Clear Browser Cache:**
   - Hard refresh: Ctrl+Shift+R / Cmd+Shift+R
   - Or clear cache via browser settings

---

## Best Practices

### For Administrators

#### System Configuration

**Do:**
- ✓ Test patrol modes with one assignment before rolling out
- ✓ Set grace periods to allow for realistic delays
- ✓ Use Scheduled mode for high-security areas
- ✓ Use Free mode for small sites or flexible patrols
- ✓ Preview schedules before activating

**Don't:**
- ✗ Change modes mid-shift (wait for shift change)
- ✗ Set frequency too high (guard fatigue)
- ✗ Set zero grace period (too strict)
- ✗ Create overlapping assignments for same guard

#### Checkpoint Management

**Do:**
- ✓ Use clear, descriptive checkpoint names
- ✓ Add location details to help guards
- ✓ Replace faded/damaged QR codes promptly
- ✓ Test checkpoints before deployment
- ✓ Group checkpoints into logical routes

**Don't:**
- ✗ Create duplicate checkpoints
- ✗ Use generic names like "Checkpoint 1"
- ✗ Place codes in hard-to-reach locations
- ✗ Delete checkpoints with historical data

#### Assignment Planning

**Do:**
- ✓ Create assignments at least 1 day in advance
- ✓ Assign guards to familiar routes
- ✓ Consider guard capabilities and site knowledge
- ✓ Build in buffer time between shifts
- ✓ Have backup assignments ready

**Don't:**
- ✗ Overload guards with too many checkpoints
- ✗ Create assignments during guard breaks
- ✗ Assign guards to hazardous areas without training
- ✗ Forget to communicate assignment changes

---

### For Supervisors

#### Team Management

**Do:**
- ✓ Brief guards on new assignments daily
- ✓ Monitor progress throughout shift
- ✓ Respond to incidents promptly
- ✓ Acknowledge guard concerns
- ✓ Provide positive feedback for good performance

**Don't:**
- ✗ Ignore missed patrols without follow-up
- ✗ Create assignments without informing guards
- ✗ Delay incident responses
- ✗ Reassign without explanation

#### Communication

**Do:**
- ✓ Share credentials securely (in person)
- ✓ Document changes in assignment notes
- ✓ Keep contact information updated
- ✓ Acknowledge all incident reports
- ✓ Provide clear instructions for special situations

**Don't:**
- ✗ Share credentials via insecure channels (email/SMS)
- ✗ Assume guards know about last-minute changes
- ✗ Ignore guard questions or concerns

---

### For Guards

#### Scanning Best Practices

**Do:**
- ✓ Start patrol at beginning of shift
- ✓ Scan checkpoints in logical order
- ✓ Hold camera steady for clear scan
- ✓ Report damaged QR codes immediately
- ✓ Complete all checkpoints before shift ends

**Don't:**
- ✗ Rush through patrols
- ✗ Skip checkpoints
- ✗ Scan from photos/screenshots (detected and flagged)
- ✗ Share credentials with other guards

#### Incident Reporting

**Do:**
- ✓ Report all safety hazards immediately
- ✓ Take clear photos showing full context
- ✓ Write brief but complete descriptions
- ✓ Mark severity appropriately
- ✓ Follow up on critical incidents

**Don't:**
- ✗ Delay reporting serious incidents
- ✗ Take photos of people without consent
- ✗ Over-report minor issues
- ✗ Use SOS button for non-emergencies

#### Mobile App Usage

**Do:**
- ✓ Keep phone charged during shift
- ✓ Enable mobile data for offline sync
- ✓ Install app as PWA for better performance
- ✓ Logout when shift ends
- ✓ Keep app updated

**Don't:**
- ✗ Share phone with other guards during shift
- ✗ Use phone for personal browsing during patrol
- ✗ Ignore low battery warnings
- ✗ Delete app cache (loses offline data)

---

### Security Best Practices

#### Account Security

**Do:**
- ✓ Use strong passwords (admins/supervisors)
- ✓ Change default credentials immediately
- ✓ Keep PINs confidential
- ✓ Logout when leaving computer unattended
- ✓ Report lost/stolen devices immediately

**Don't:**
- ✗ Share login credentials
- ✗ Write passwords/PINs on paper
- ✗ Use same password across multiple systems
- ✗ Login on public/shared computers

#### Data Protection

**Do:**
- ✓ Review access permissions regularly
- ✓ Deactivate departed staff accounts immediately
- ✓ Backup data regularly (automated)
- ✓ Restrict sensitive reports to authorized users
- ✓ Monitor for suspicious activity

**Don't:**
- ✗ Leave dashboard open and unattended
- ✗ Share reports publicly
- ✗ Export data to unsecured locations
- ✗ Ignore security alerts

---

## Support & Contact

### Technical Support

**For System Issues:**
- Check this guide first
- Try troubleshooting steps above
- Contact your system administrator

**For Urgent Issues:**
- Backend server down
- Cannot create assignments
- Multiple guards cannot login
- Contact: [IT Support Contact]

### Training & Onboarding

**New Staff Training:**
- Administrators: 2-hour session recommended
- Supervisors: 1-hour session recommended
- Guards: 30-minute session recommended

**Training Materials:**
- This guide (print or digital)
- Video tutorials (if available)
- Practice accounts for testing

### Feedback & Improvements

**We Want to Hear From You:**
- Feature requests
- Usability concerns
- Bug reports
- Success stories

**How to Provide Feedback:**
- Email: [Feedback Email]
- In-app feedback form
- Monthly user surveys

---

## Glossary

**Assignment:** A patrol duty assigned to a specific guard for a specific shift

**Checkpoint:** A physical location with a QR code that guards scan during patrol

**Free Mode:** Patrol mode where guards can scan anytime without time restrictions

**Grace Period:** Extra time after a scheduled round ends where late scans are still accepted

**Guard:** Security personnel who perform physical patrols

**Incident:** Any situation requiring attention (safety hazard, security concern, etc.)

**Patrol Round:** In Scheduled mode, one time slot when guards must complete all checkpoints

**PWA (Progressive Web App):** Web application that works like a native mobile app

**QR Code:** Quick Response code that guards scan at checkpoints

**Scheduled Mode:** Patrol mode with specific time slots and strict compliance tracking

**SOS Alert:** Emergency signal sent by guard to supervisor

**Supervisor:** Team lead who manages guards and monitors patrols

---

## Document Version History

**Version 1.0** - December 28, 2026
- Initial deployment guide created
- Comprehensive coverage of all system features
- Prepared for company deployment on December 29, 2026

---

## Quick Reference Cards

### Admin Quick Reference

**Daily Checklist:**
- [ ] Review overnight patrols
- [ ] Check pending incidents
- [ ] Create today's assignments
- [ ] Monitor progress throughout day
- [ ] Review completion reports
- [ ] Address compliance issues

**Key URLs:**
- Dashboard: `/dashboard`
- Assignments: `/upcoming-patrols`
- Settings: `/settings`

---

### Supervisor Quick Reference

**Daily Checklist:**
- [ ] Login and check dashboard
- [ ] Create assignments for team
- [ ] Brief guards on routes
- [ ] Monitor patrol progress
- [ ] Respond to incidents
- [ ] Review completion status

**Emergency Contacts:**
- Admin: [Admin Contact]
- Technical Support: [Support Contact]

---

### Guard Quick Reference

**Before Shift:**
- [ ] Login to mobile app
- [ ] Check active assignment
- [ ] Note checkpoint locations
- [ ] Charge phone

**During Shift:**
- [ ] Scan all checkpoints
- [ ] Report any incidents
- [ ] Send SOS if emergency
- [ ] Complete before shift ends

**App URL:** `https://your-company.vercel.app/guard-login`

---

**END OF DOCUMENT**

---

**Deployment Ready:** ✅  
**Last Updated:** December 28, 2026  
**Next Review:** March 2027

For questions or clarifications, contact your system administrator.
