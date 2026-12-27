# Error Handling & Notifications - Summary

**Date**: December 27, 2026  
**Status**: Specification Complete - Ready for Implementation

---

## What Was Done

Created comprehensive specification for:
1. ✅ Clear guard-facing error messages (10 scenarios)
2. ✅ Proper admin notifications with actionable details
3. ✅ Standardized error response format
4. ✅ Visual feedback patterns (vibration, icons, colors)

---

## Key Improvements

### For Guards (Mobile App)

**Before**:
```
❌ "Scan did not meet requirements"
❌ "Unknown Checkpoint"
❌ Generic error messages
❌ No guidance on what to do
```

**After**:
```
✅ Clear error categories with icons
✅ Specific problem description
✅ What to check / how to fix
✅ Checkpoint name always shown
✅ Appropriate vibration feedback
```

**Example**:
```
❌ TOO FAR AWAY
━━━━━━━━━━━━━━━━━━━━━
You are 45m away from Gate A
(allowed: 20m).

Move closer to the checkpoint 
and try again.

GPS Accuracy: ±8m
```

### For Admins (Notifications)

**Before**:
```
❌ Generic "Unauthorized attempt"
❌ Missing context
❌ No suggested action
❌ All same severity
```

**After**:
```
✅ Detailed context (who, what, when, where)
✅ Severity levels (critical, warning, other)
✅ Specific suggested actions
✅ Direct links to relevant pages
✅ Grouped similar notifications
```

**Example**:
```
Type: unauthorized_attempt
Severity: critical
Title: Cross-Branch Scan Attempt

[John Smith] attempted to scan 
checkpoint "Gate A" from Main Office. 
Guard is assigned to Warehouse branch.

Possible security concern.

→ Review guard assignments
```

---

## 10 Error Scenarios Covered

1. **Cross-Branch Checkpoint** - Critical security issue
2. **GPS Out of Range** - Location validation failure
3. **Not Assigned to Guard** - Authorization issue
4. **Checkpoint Deleted** - Invalid QR code
5. **Outside Time Window** - SCHEDULED mode timing
6. **Duplicate Scan (Cooldown)** - FREE mode rate limit
7. **GPS Unavailable** - Device/permission issue
8. **Invalid QR Format** - Wrong QR type
9. **Network Error/Offline** - Connectivity issue
10. **Emergency Alert (SOS)** - Critical incident

---

## Error Response Format (Standardized)

```json
{
  "ok": false,
  "result": "failed",
  "designated": false,
  "failureReason": "Human-readable description",
  "failureCategory": "machine_readable_category",
  "checkpointName": "Gate A",
  "distance": 45.23,
  "allowedRadius": 20.00,
  "accuracy": 8.12,
  "guardAssignedCheckpoints": ["Gate A", "Lobby"],
  "checkpointBranch": "Main Office",
  "guardBranch": "Warehouse"
}
```

**Categories**:
- `wrong_branch` - Cross-branch scan attempt
- `out_of_range` - GPS distance validation failed
- `not_assigned` - Checkpoint not in guard's assignment
- `not_found` - Checkpoint doesn't exist
- `cooldown` - Scanned too soon (duplicate prevention)
- `no_gps` - GPS unavailable
- `outside_window` - SCHEDULED mode timing issue

---

## Visual Feedback Patterns

### Icons
- ❌ Red X - Critical failure (cannot proceed)
- ⚠️ Yellow Warning - Can proceed with caveat
- ⏳ Clock - Wait/cooldown (temporary)
- 📱 Phone - Offline/saved locally
- ✓ Green Check - Success
- 🚨 Red Alert - Emergency

### Vibration Patterns
```javascript
Critical Error:    [200ms]
Success:           [100, 50, 100]
Warning:           []  // No vibration
Emergency:         [200, 100, 200, 100, 200]
```

### Colors
```
Critical:   Red (#ef4444)
Warning:    Amber (#f59e0b)
Success:    Green (#10b981)
Info:       Blue (#3b82f6)
Offline:    Gray (#6b7280)
```

---

## Admin Notification Enhancements

### Severity Levels

**Critical** (Red):
- Emergency alerts (SOS)
- Cross-branch scan attempts
- Repeated GPS failures (3+ in 30 min)
- Security concerns

**Warning** (Amber):
- Unassigned checkpoint scans
- Deleted checkpoint scans
- Device issues (GPS failures)
- Compliance issues (off-schedule)

**Other** (Blue):
- Successful scans
- Offline syncs
- Routine information

### Notification Actions

```javascript
{
  action: {
    path: '/guards',
    params: { guardId: 123 }
  }
}

// Becomes:
navigate('/guards?highlightGuard=123')
```

**Action Types**:
- Review guard → Guards page (with highlight)
- Review checkpoint → Checkpoints page (with highlight)
- Review assignment → Assignments page
- Review reports → Reports page
- Respond immediately → Incidents page (emergency)

---

## Implementation Files

### Frontend
**File**: `src/pages/ScanQR.jsx`
- **Lines to change**: 254-280 (error handling)
- **New code**: ~100 lines
- **Time**: 2-3 hours

**Changes**:
```javascript
// OLD
toast.error(reason)

// NEW
switch (failureCategory) {
  case 'wrong_branch':
    setExtractMessage(`❌ WRONG LOCATION\n\n${detailedMessage}`)
    break
  case 'out_of_range':
    setExtractMessage(`❌ TOO FAR AWAY\n\n${detailedMessage}`)
    break
  // ... etc
}
```

### Backend
**File**: `patrol-backend/src/controllers/scans.controller.js`
- **Lines to change**: Multiple return statements in `validateAndPersistScan`
- **New code**: ~50 lines
- **Time**: 1-2 hours

**Changes**:
```javascript
// OLD
return {
  ok: false,
  status: 403,
  body: { message: 'Not authorized' }
}

// NEW
return {
  ok: false,
  status: 403,
  body: {
    result: 'failed',
    failureReason: 'This checkpoint belongs to a different branch...',
    failureCategory: 'wrong_branch',
    checkpointName: checkpoint.name,
    checkpointBranch: checkpoint.adminId,
    guardBranch: guard.adminId
  }
}
```

**File**: `patrol-backend/src/controllers/dashboard.controller.js`
- **Lines to change**: 450-500 (notification creation)
- **New code**: ~80 lines
- **Time**: 2-3 hours

**Changes**:
- Add cross-branch scan detection
- Enhance GPS failure notifications
- Include more context in all notifications

---

## Testing Checklist

### Guard Mobile Testing

- [ ] Cross-branch scan shows "WRONG LOCATION" error
- [ ] GPS out of range shows distance and allowed radius
- [ ] Unassigned checkpoint shows guard's actual checkpoint list
- [ ] Deleted checkpoint shows "INVALID QR CODE"
- [ ] Cooldown shows countdown timer
- [ ] GPS unavailable shows helpful troubleshooting steps
- [ ] All errors have appropriate vibration
- [ ] Checkpoint name is always displayed correctly
- [ ] Success messages show checkpoint name from API

### Admin Notification Testing

- [ ] Cross-branch scan creates critical notification
- [ ] Repeated GPS failures (3+) create critical notification
- [ ] Unassigned scans create warning notifications
- [ ] Emergency alerts create critical notification with alarm
- [ ] Notifications have correct severity (red/amber/blue indicator)
- [ ] Clicking notification navigates to correct page
- [ ] Grouped notifications show aggregate count
- [ ] Critical notifications play alarm sound
- [ ] Browser notifications work (if permission granted)

### API Response Testing

- [ ] All errors include `failureCategory`
- [ ] All errors include `checkpointName`
- [ ] GPS errors include `distance`, `allowedRadius`, `accuracy`
- [ ] Branch errors include `checkpointBranch`, `guardBranch`
- [ ] Assignment errors include `guardAssignedCheckpoints`
- [ ] Response format is consistent across all error types

---

## Deployment Plan

### Phase 1: Backend Changes (2-3 hours)
1. Update error responses in `scans.controller.js`
2. Add `failureCategory` to all error returns
3. Always include `checkpointName` from database
4. Add context fields (distance, branch, etc.)
5. Test API responses with Postman

### Phase 2: Frontend Changes (2-3 hours)
1. Update error handling in `ScanQR.jsx`
2. Create detailed error messages for each category
3. Add appropriate icons and formatting
4. Implement vibration patterns
5. Test on mobile devices

### Phase 3: Notification Enhancements (2-3 hours)
1. Update notification creation in `dashboard.controller.js`
2. Add cross-branch scan detection
3. Enhance GPS failure notifications
4. Test notification display
5. Test notification sounds and popup

### Phase 4: Testing & Refinement (2-3 hours)
1. Test all 10 error scenarios
2. Verify admin notifications
3. Check mobile UI on different screen sizes
4. Adjust text if needed
5. Final approval

**Total Time**: 8-12 hours (1-1.5 days)

---

## Example Scenarios (Before & After)

### Scenario 1: Guard Scans Wrong Branch Checkpoint

**Before**:
```
Guard sees: "Unknown Checkpoint"
Admin sees: Nothing (scan succeeded!)
Result: Confused guard, security risk
```

**After**:
```
Guard sees: "❌ WRONG LOCATION
             This checkpoint belongs to a different branch.
             Please scan only checkpoints assigned to your location."
             
Admin sees: "🔴 Critical: Cross-Branch Scan Attempt
             John Smith attempted to scan Gate A from Main Office.
             Guard is assigned to Warehouse branch."
             
Result: Clear feedback, security issue flagged
```

### Scenario 2: Guard Too Far from Checkpoint

**Before**:
```
Guard sees: "Out of range. Distance 45.23m (+/- 8.12m accuracy), allowed 20.00m."
Admin sees: Nothing (unless 3+ failures)
Result: Technical jargon, unclear what to do
```

**After**:
```
Guard sees: "❌ TOO FAR AWAY
             You are 45m away from Gate A (allowed: 20m).
             Move closer to the checkpoint and try again.
             GPS Accuracy: ±8m"
             
Admin sees: (after 3 failures)
            "🔴 Critical: Repeated GPS Failures
             John Smith failed location validation 3 times at Gate A.
             Last attempt: 45m away (allowed: 20m)
             GPS Accuracy: ±8m
             → Check if checkpoint location is correct"
             
Result: Clear action for guard, admin alerted to potential issue
```

### Scenario 3: Emergency Alert

**Before**:
```
Guard presses SOS
Admin sees: Notification in bell (might be missed)
Result: Delayed response
```

**After**:
```
Guard sees: "🚨 ALERT SENT
             Your supervisors have been notified immediately.
             Help is on the way."
             [Strong vibration pattern]
             
Admin sees: [FULL SCREEN POPUP - CANNOT DISMISS]
            [LOUD ALARM SOUND - REPEATING]
            "🚨 EMERGENCY ALERT
             John Smith triggered an emergency alert!
             Location: Gate A (GPS: lat, long)
             Time: 2:30 PM
             📞 Contact: [phone number]
             → RESPOND IMMEDIATELY"
             [Auto-opens Incidents page]
             
Result: Immediate attention, rapid response
```

---

## Documentation Created

1. **ERROR-HANDLING-SPEC.md** (Full specification - 25 pages)
   - All 10 error scenarios in detail
   - Guard UI mockups
   - Admin notification examples
   - Implementation code examples
   - Testing procedures

2. **ERROR-NOTIFICATION-SUMMARY.md** (This document - Quick reference)
   - Executive overview
   - Key improvements
   - Implementation checklist
   - Before/after comparisons

---

## Ready to Implement?

All specifications are complete and ready for coding. No additional design decisions needed.

**Next step**: Approve approach and begin Phase 1 (Backend Changes)

---

**Questions? All scenarios covered?**
