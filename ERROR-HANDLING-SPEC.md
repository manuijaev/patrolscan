# Error Handling & Notification Specification

**Date**: December 27, 2026  
**Purpose**: Define clear error messages for guards and proper admin notifications for all scan failure scenarios

---

## Error Scenarios & Handling

### 1. Cross-Branch Checkpoint Scan

**Scenario**: Guard from Branch A scans checkpoint from Branch B

**Current Behavior**: ❌ Scan succeeds, but guard sees "Unknown Checkpoint"

**New Behavior**:

**Guard Sees** (Mobile App):
```
❌ SCAN FAILED
━━━━━━━━━━━━━━━━━━━━━
Wrong Location

This checkpoint belongs to a 
different branch. 

Please scan only checkpoints 
at your assigned location.

Contact your supervisor if you 
think this is a mistake.
```

**Visual Feedback**:
- Red ❌ icon
- Vibration: short buzz (200ms)
- Error persists for 5 seconds
- No cooldown (can retry immediately)

**Admin Notification**:
```
Type: unauthorized_attempt
Severity: critical
Title: Cross-Branch Scan Attempt
Detail: [Guard Name] attempted to scan checkpoint "[Checkpoint Name]" 
        from [Branch Name]. Guard is assigned to [Guard's Branch].
Action: Review guard assignments → Guards page
Timestamp: [Time]
```

**Backend Response**:
```json
{
  "ok": false,
  "result": "failed",
  "designated": false,
  "failureReason": "This checkpoint belongs to a different branch. Please scan only checkpoints assigned to your location.",
  "failureCategory": "wrong_branch",
  "checkpointName": "Gate A",
  "checkpointBranch": "Main Office",
  "guardBranch": "Warehouse"
}
```

---

### 2. GPS Out of Range

**Scenario**: Guard scans checkpoint but is too far away (GPS distance > allowed radius)

**Guard Sees**:
```
❌ SCAN FAILED
━━━━━━━━━━━━━━━━━━━━━
Too Far Away

You are 45m away from the 
checkpoint (allowed: 20m).

Move closer to the checkpoint 
and try again.

GPS Accuracy: ±8m
```

**Visual Feedback**:
- Red ❌ icon  
- Vibration: short buzz (200ms)
- Shows distance and accuracy
- Retry after 10 seconds cooldown

**Admin Notification** (after 3 failures at same checkpoint in 30 minutes):
```
Type: repeated_location_failures
Severity: critical
Title: Repeated GPS Failures
Detail: [Guard Name] failed location validation 3 times at [Checkpoint Name] 
        in the last 30 minutes. 
        
        Last attempt: 45m away (allowed: 20m)
        GPS Accuracy: ±8m
        
        Possible issues:
        - Guard is at wrong location
        - Checkpoint GPS coordinates are incorrect
        - Poor GPS signal
Action: Review checkpoint location → Checkpoints page
Timestamp: [Time]
```

**Backend Response**:
```json
{
  "ok": false,
  "result": "failed",
  "designated": true,
  "failureReason": "Out of range. Distance 45.23m (± 8.12m accuracy), allowed 20.00m.",
  "failureCategory": "out_of_range",
  "checkpointName": "Gate A",
  "distance": 45.23,
  "allowedRadius": 20.00,
  "accuracy": 8.12
}
```

---

### 3. Checkpoint Not Assigned to Guard

**Scenario**: Guard scans a valid checkpoint, but it's not in their assignment

**Guard Sees**:
```
❌ SCAN FAILED
━━━━━━━━━━━━━━━━━━━━━
Not Your Checkpoint

[Checkpoint Name] is not assigned 
to you.

Your checkpoints:
• Gate A
• Lobby  
• Roof Access

Contact supervisor if you need 
this checkpoint added.
```

**Visual Feedback**:
- Red ❌ icon
- Vibration: short buzz (200ms)
- Shows guard's actual checkpoint list
- No cooldown

**Admin Notification**:
```
Type: unauthorized_attempt
Severity: warning
Title: Unassigned Checkpoint Scan
Detail: [Guard Name] attempted to scan "[Checkpoint Name]" which is not 
        in their assignment.
        
        Guard is currently assigned to:
        • Gate A
        • Lobby
        • Roof Access
Action: Update assignment → Assignments page
Timestamp: [Time]
```

**Backend Response**:
```json
{
  "ok": false,
  "result": "failed",
  "designated": false,
  "failureReason": "Not assigned to this checkpoint. Contact your supervisor for assignment.",
  "failureCategory": "not_assigned",
  "checkpointName": "Parking Lot",
  "guardAssignedCheckpoints": ["Gate A", "Lobby", "Roof Access"]
}
```

---

### 4. Checkpoint Not Found / Deleted

**Scenario**: QR code contains ID that doesn't exist in database

**Guard Sees**:
```
❌ SCAN FAILED
━━━━━━━━━━━━━━━━━━━━━
Invalid QR Code

This checkpoint no longer exists 
in the system.

The QR code may be outdated or 
damaged.

Please report this to your 
supervisor.

Checkpoint ID: #123
```

**Visual Feedback**:
- Red ❌ icon
- Vibration: short buzz (200ms)
- Shows checkpoint ID for reference
- No cooldown

**Admin Notification**:
```
Type: system_issue
Severity: warning
Title: Deleted Checkpoint Scanned
Detail: [Guard Name] attempted to scan checkpoint ID #123 which no longer 
        exists in the system. 
        
        This may indicate:
        - Old QR codes still in use
        - Guard needs updated materials
Action: Check guard equipment → Guards page
Timestamp: [Time]
```

**Backend Response**:
```json
{
  "ok": false,
  "result": "failed",
  "designated": false,
  "failureReason": "Checkpoint not found. This QR code may be outdated.",
  "failureCategory": "not_found",
  "attemptedCheckpointId": "123"
}
```

---

### 5. Outside Time Window (SCHEDULED Mode Only)

**Scenario**: Guard scans checkpoint outside their scheduled round time

**Guard Sees**:
```
⚠️ SCANNED TOO EARLY/LATE
━━━━━━━━━━━━━━━━━━━━━
Outside Time Window

Your next patrol round for 
[Checkpoint Name] is:

📅 Today at 2:00 PM - 3:00 PM

It's currently 1:45 PM.

You can wait or scan now 
(will count as early/late).

[Wait] [Scan Anyway]
```

**Visual Feedback**:
- Yellow ⚠️ icon
- No vibration
- Shows next scheduled time
- Option to proceed or wait

**If Guard Proceeds**:
```
✓ SCANNED (LATE)
━━━━━━━━━━━━━━━━━━━━━
[Checkpoint Name]

Recorded at 1:45 PM
(15 minutes early)

This scan will be marked as 
early in your patrol report.
```

**Admin Notification** (if pattern detected):
```
Type: compliance_issue
Severity: warning  
Title: Frequent Off-Schedule Scans
Detail: [Guard Name] has scanned checkpoints outside scheduled times 
        5 times in the past 3 days.
        
        Latest: [Checkpoint Name] at 1:45 PM (scheduled for 2:00 PM)
Action: Review assignment schedule → Assignments page
Timestamp: [Time]
```

**Backend Response**:
```json
{
  "ok": true,
  "result": "passed",
  "designated": true,
  "checkpointName": "Gate A",
  "roundInfo": {
    "roundId": 42,
    "assignmentId": 10,
    "countedAs": "late",
    "scheduledTime": "2024-12-27T14:00:00Z",
    "actualTime": "2024-12-27T13:45:00Z",
    "minutesEarly": 15
  }
}
```

---

### 6. Duplicate Scan (Too Soon - FREE Mode)

**Scenario**: Guard scans same checkpoint within 30-second cooldown (FREE mode)

**Guard Sees**:
```
⏳ PLEASE WAIT
━━━━━━━━━━━━━━━━━━━━━
Already Scanned

You scanned [Checkpoint Name] 
15 seconds ago.

Please wait 15 more seconds 
before scanning again.

This prevents accidental duplicates.
```

**Visual Feedback**:
- Yellow ⏳ icon
- No vibration
- Countdown timer
- Automatically allows retry after cooldown

**Admin Notification**: None (this is normal behavior)

**Backend Response**:
```json
{
  "ok": false,
  "result": "failed",
  "designated": true,
  "failureReason": "Please wait 30 seconds before scanning the same checkpoint again.",
  "failureCategory": "cooldown",
  "checkpointName": "Gate A",
  "lastScanTime": "2024-12-27T14:30:15Z",
  "cooldownRemaining": 15
}
```

---

### 7. GPS/Location Unavailable

**Scenario**: Device can't get GPS location (GPS disabled, no signal, etc.)

**Guard Sees**:
```
❌ SCAN FAILED
━━━━━━━━━━━━━━━━━━━━━
GPS Required

Unable to get your location.

Please check:
✓ Location services are enabled
✓ App has location permission
✓ You're outdoors or near windows

GPS is required to verify 
checkpoint location.

[Retry] [Check Settings]
```

**Visual Feedback**:
- Red ❌ icon
- Vibration: short buzz (200ms)
- Actionable steps
- Link to device settings

**Admin Notification** (after 5 failures):
```
Type: device_issue
Severity: warning
Title: Repeated GPS Failures
Detail: [Guard Name]'s device failed to obtain GPS location 5 times 
        in the last hour.
        
        Possible issues:
        - Location services disabled
        - App permission denied
        - Device GPS malfunction
        - Indoor location with poor signal
Action: Contact guard → Guards page
Timestamp: [Time]
```

**Backend Response**:
```json
{
  "ok": false,
  "result": "failed",
  "designated": true,
  "failureReason": "Live GPS data is required for scan validation.",
  "failureCategory": "no_gps",
  "checkpointName": "Gate A"
}
```

---

### 8. Invalid QR Code Format

**Scenario**: QR code is not a PatrolScan checkpoint QR (wrong format)

**Guard Sees**:
```
❌ INVALID QR CODE
━━━━━━━━━━━━━━━━━━━━━
Wrong Type

This is not a PatrolScan 
checkpoint QR code.

Please scan only official 
checkpoint QR codes.

QR Content: [First 50 chars...]
```

**Visual Feedback**:
- Red ❌ icon
- Vibration: short buzz (200ms)
- Shows partial QR content for debugging
- No cooldown

**Admin Notification**: None (unless repeated)

**Backend Response**: Not sent (rejected on mobile before API call)

---

### 9. Network Error / Offline Mode

**Scenario**: Device has no internet connection

**Guard Sees**:
```
📱 SAVED OFFLINE
━━━━━━━━━━━━━━━━━━━━━
[Checkpoint Name]

Your scan was saved on this 
device and will sync when 
internet is available.

Scans offline today: 3

[View Pending Scans]
```

**Visual Feedback**:
- Blue 📱 icon
- Gentle vibration (100ms)
- Shows offline count
- Syncs automatically when online

**Admin Notification**: None until sync

**After Sync Success**:
```
Type: offline_sync
Severity: other
Title: Offline Scans Synced
Detail: [Guard Name] synced 3 offline scans:
        • Gate A (10:30 AM)
        • Lobby (10:45 AM)
        • Roof (11:00 AM)
Action: None required
Timestamp: [Sync Time]
```

---

### 10. Emergency Alert (SOS)

**Scenario**: Guard presses and holds SOS button

**Guard Sees**:
```
🚨 ALERT SENT
━━━━━━━━━━━━━━━━━━━━━
Emergency Alert

Your supervisors have been 
notified immediately.

Help is on the way.

Stay safe. Stay calm.

Alert sent at: 2:30 PM
Your location: Shared
```

**Visual Feedback**:
- Red 🚨 icon
- Strong vibration pattern (200ms, 100ms, 200ms, 100ms, 200ms)
- Full screen takeover
- Cannot be dismissed for 3 seconds

**Admin Notification**:
```
Type: emergency_alert
Severity: critical
Title: 🚨 EMERGENCY ALERT
Detail: [Guard Name] triggered an emergency alert!

        Location: [Checkpoint Name / Last Known Location]
        GPS: [Latitude, Longitude]
        Time: 2:30 PM
        
        Currently patrolling:
        • Gate A
        • Lobby
        • Roof Access
        
        📞 Contact: [Guard Phone]
Action: RESPOND IMMEDIATELY → Incidents page
Timestamp: [Time]
```

**Admin Visual**:
- Full screen popup (cannot be dismissed)
- Critical alarm sound (loud, repeating)
- Red flashing banner across top of screen
- Auto-opens Incidents page

---

## Implementation Changes Needed

### Frontend Changes (`src/pages/ScanQR.jsx`)

**Current error handling** (line 254-280):
```javascript
if (res.data.result === 'passed' && res.data.designated === true) {
  setExtractResult('success')
  setExtractMessage(`Checked in at ${checkpointName}`)
  toast.success(`Checked in at ${checkpointName}`)
} else {
  const reason = res.data.failureReason || 'Scan did not meet requirements'
  setExtractResult('failed')
  setExtractMessage(reason)
  toast.error(reason)
}
```

**New error handling**:
```javascript
if (res.data.result === 'passed') {
  // Success handling
  const name = res.data.checkpointName || checkpointName
  
  if (res.data.roundInfo?.countedAs === 'late') {
    setExtractResult('warning')
    setExtractMessage(`⚠️ LATE SCAN\n\n${name}\n\nRecorded ${res.data.roundInfo.minutesLate} minutes late`)
    toast.warning(`${name} - Scanned late`)
  } else {
    setExtractResult('success')
    setExtractMessage(`✓ CHECKED IN\n\n${name}`)
    toast.success(`Checked in at ${name}`)
  }
  
  if ('vibrate' in navigator) navigator.vibrate([100, 50, 100])
  
} else {
  // Failure handling - detailed messages based on category
  const category = res.data.failureCategory
  const reason = res.data.failureReason
  const name = res.data.checkpointName || 'Checkpoint'
  
  let errorTitle = '❌ SCAN FAILED'
  let errorDetail = reason
  let vibratePattern = [200]
  
  switch (category) {
    case 'wrong_branch':
      errorTitle = '❌ WRONG LOCATION'
      errorDetail = `This checkpoint belongs to a different branch.\n\nPlease scan only checkpoints assigned to your location.\n\nContact your supervisor if you think this is a mistake.`
      break
      
    case 'out_of_range':
      errorTitle = '❌ TOO FAR AWAY'
      const distance = res.data.distance?.toFixed(0) || '?'
      const allowed = res.data.allowedRadius?.toFixed(0) || '?'
      const accuracy = res.data.accuracy?.toFixed(0) || '?'
      errorDetail = `You are ${distance}m away from the checkpoint (allowed: ${allowed}m).\n\nMove closer and try again.\n\nGPS Accuracy: ±${accuracy}m`
      break
      
    case 'not_assigned':
      errorTitle = '❌ NOT YOUR CHECKPOINT'
      const assigned = res.data.guardAssignedCheckpoints || []
      errorDetail = `${name} is not assigned to you.\n\nYour checkpoints:\n${assigned.map(cp => `• ${cp}`).join('\n')}\n\nContact supervisor if needed.`
      break
      
    case 'not_found':
      errorTitle = '❌ INVALID QR CODE'
      errorDetail = `This checkpoint no longer exists in the system.\n\nThe QR code may be outdated.\n\nPlease report this to your supervisor.\n\nCheckpoint ID: #${res.data.attemptedCheckpointId}`
      break
      
    case 'cooldown':
      errorTitle = '⏳ PLEASE WAIT'
      const remaining = res.data.cooldownRemaining || 30
      errorDetail = `You scanned ${name} recently.\n\nPlease wait ${remaining} more seconds before scanning again.\n\nThis prevents accidental duplicates.`
      vibratePattern = []  // No vibration for cooldown
      break
      
    case 'no_gps':
      errorTitle = '❌ GPS REQUIRED'
      errorDetail = `Unable to get your location.\n\nPlease check:\n✓ Location services enabled\n✓ App has location permission\n✓ You're outdoors or near windows\n\nGPS is required to verify checkpoint location.`
      break
      
    default:
      errorTitle = '❌ SCAN FAILED'
      errorDetail = reason
  }
  
  setExtractResult('failed')
  setExtractMessage(`${errorTitle}\n━━━━━━━━━━━━\n\n${errorDetail}`)
  toast.error(errorDetail.split('\n\n')[0])  // Show first line in toast
  
  if ('vibrate' in navigator && vibratePattern.length > 0) {
    navigator.vibrate(vibratePattern)
  }
}
```

### Backend Changes

**File**: `patrol-backend/src/controllers/scans.controller.js`

**Update all error responses to include**:
1. `failureCategory` - machine-readable category
2. `checkpointName` - actual name from DB
3. Additional context fields (distance, accuracy, etc.)

**Example**:
```javascript
// Branch validation failure
if (guardAdminId !== checkpointAdminId) {
  return {
    ok: false,
    status: 403,
    body: {
      result: 'failed',
      designated: false,
      failureReason: 'This checkpoint belongs to a different branch. Please scan only checkpoints assigned to your location.',
      failureCategory: 'wrong_branch',
      checkpointName: checkpoint.name,
      checkpointBranch: checkpointAdminId,
      guardBranch: guardAdminId
    }
  }
}

// GPS out of range
if (!withinRadius) {
  return {
    ok: false,
    status: 400,
    body: {
      result: 'failed',
      designated: isDesignated,
      failureReason: `Out of range. Distance ${distanceMeters.toFixed(2)}m (+/- ${scanAccuracy.toFixed(2)}m accuracy), allowed ${allowedRadius.toFixed(2)}m.`,
      failureCategory: 'out_of_range',
      checkpointName: checkpoint.name,
      distance: Number(distanceMeters.toFixed(2)),
      allowedRadius: Number(allowedRadius.toFixed(2)),
      accuracy: Number(scanAccuracy.toFixed(2))
    }
  }
}
```

### Notification System Changes

**File**: `patrol-backend/src/controllers/dashboard.controller.js`

**Add new notification types**:

```javascript
// Cross-branch scans
const crossBranchScans = regularScans.filter(s => {
  const reason = (s.failureReason || '').toLowerCase()
  return (
    new Date(s.scannedAt) >= oneDayAgo &&
    s.result === 'failed' &&
    reason.includes('different branch')
  )
})

for (const scan of crossBranchScans.slice(0, 10)) {
  const guardId = Number(scan.guardId)
  const guard = guards.find(g => g.id === guardId)
  const checkpoint = checkpoints.find(c => String(c.id) === String(scan.checkpointId))
  
  notifications.push({
    id: `cross-branch-${scan.id}`,
    type: 'unauthorized_attempt',
    severity: 'critical',
    title: 'Cross-Branch Scan Attempt',
    detail: `${guard?.name || 'Unknown Guard'} attempted to scan checkpoint "${checkpoint?.name || 'Unknown'}" from a different branch.`,
    time: scan.scannedAt,
    unread: true,
    action: {
      path: '/guards',
      params: { guardId: guardId }
    }
  })
}

// GPS failures with better detail
for (const scan of repeatedLocationFailures) {
  // Parse distance from failure reason
  const distanceMatch = scan.failureReason?.match(/Distance ([0-9.]+)m/)
  const allowedMatch = scan.failureReason?.match(/allowed ([0-9.]+)m/)
  const distance = distanceMatch ? distanceMatch[1] : '?'
  const allowed = allowedMatch ? allowedMatch[1] : '?'
  
  notifications.push({
    id: `gps-fail-${scan.id}`,
    type: 'repeated_location_failures',
    severity: 'critical',
    title: 'GPS Validation Failed',
    detail: `${guardName} was ${distance}m away from ${checkpointName} (allowed: ${allowed}m). Check if checkpoint location is correct.`,
    time: scan.scannedAt,
    unread: true,
    action: {
      path: '/checkpoints',
      params: { checkpointId: scan.checkpointId }
    }
  })
}
```

---

## Summary

### Guard Mobile App Improvements
1. ✅ Clear, friendly error messages
2. ✅ Visual hierarchy (title + detail)
3. ✅ Actionable guidance (what to do next)
4. ✅ Appropriate vibration patterns
5. ✅ Category-specific icons and colors
6. ✅ No technical jargon

### Admin Notifications Improvements
1. ✅ Clear severity levels (critical, warning, other)
2. ✅ Detailed context (who, what, when, where)
3. ✅ Suggested actions
4. ✅ Direct links to relevant pages
5. ✅ Grouped similar notifications
6. ✅ Different sounds for different severities

### Backend API Improvements
1. ✅ Standardized error response format
2. ✅ Machine-readable failure categories
3. ✅ Always return checkpoint name
4. ✅ Include context fields (distance, accuracy, etc.)
5. ✅ Consistent status codes

---

## Next Steps

1. **Implement frontend changes** to ScanQR.jsx
2. **Update backend error responses** in scans.controller.js
3. **Enhance notification creation** in dashboard.controller.js
4. **Test all scenarios** with real devices
5. **Update user documentation** with new error messages
