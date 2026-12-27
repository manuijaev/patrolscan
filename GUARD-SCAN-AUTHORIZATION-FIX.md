# Guard Scan Authorization & Error Handling Fix

## Issues Identified

### 1. **Guard with No Assignment Can Scan**
Guards without active assignments can scan checkpoints and create scan records that don't link to any rounds. This causes:
- Orphaned scan records in database
- Incorrect "successful scan" notifications sent to supervisors
- Confusion for guards receiving generic error messages
- Wasted scan attempts

### 2. **Generic Error Messages**
The red error modal shows "Scan did not meet requirements" without explaining:
- Why the scan failed
- What action the guard should take
- Whether they should retry or contact supervisor

### 3. **Wrong Notifications**
Supervisors receive "John weru successfully scanned GATE B" notifications even when:
- The guard has no active assignment
- The scan didn't link to any round
- The scan failed validation

### 4. **Red Error Modal Close Button Doesn't Work**
The X close button in the top-right of the error modal is non-functional, forcing guards to wait for the cooldown timer.

### 5. **Guard PIN Login Latency**
The digital keyboard (pin pad) causes input latency. Guards expect native mobile keyboard for faster PIN entry.

---

## Root Causes

### Backend Issues

**scan-matcher.js** - The `findCandidateRounds()` function returns empty array when:
- Guard has no active assignment (assignmentIds.length === 0)
- Or scan time doesn't fall in any round's window

**scans.controller.js** - The `recordScan()` function:
1. ❌ Does NOT check if guard has an active assignment before creating scan
2. ❌ Creates scan record even when matchResult.matched === false
3. ❌ Returns `result: 'passed'` when GPS validation passes, even if scan doesn't link to a round
4. ✅ Sets `flag` correctly (duplicate, off_route, outside_window, not_your_assignment)
5. ❌ Notifications are triggered based on `result: 'passed'`, not whether scan linked to a round

### Frontend Issues

**ScanQR.jsx**:
1. ❌ `checkScanAuthorization()` is called but doesn't have a backend endpoint
2. ❌ Falls back to local check: `if (currentHasAssignment)` which might be stale
3. ❌ The error modal close button likely has event handler issues or z-index conflicts
4. ✅ Error messages come from `res.data.failureReason` or generic fallback

**GuardLogin.jsx**:
1. ❌ Uses custom PIN pad instead of native `<input type="number" inputMode="numeric">`
2. ❌ PIN pad buttons have click handlers that add latency
3. ✅ Auto-verification works when 4 digits entered

---

## Solution Design

### Backend Changes

#### 1. Create Scan Authorization Endpoint
**File**: `patrol-backend/src/controllers/guards.controller.js`

Add `GET /guards/me/scan-authorization`:
```javascript
export async function getScanAuthorization(req, res) {
  const guardId = req.user.id
  const now = new Date()
  
  // Check for active assignment
  const assignment = await Assignment.findOne({
    where: {
      guardId,
      status: { [Op.in]: ['in_progress', 'upcoming'] },
      startsAt: { [Op.lte]: now },
      endsAt: { [Op.gte]: now }
    }
  })
  
  if (assignment) {
    return res.json({
      authorized: true,
      reason: 'Active assignment',
      assignment: {
        id: assignment.id,
        mode: assignment.mode,
        startsAt: assignment.startsAt,
        endsAt: assignment.endsAt
      }
    })
  }
  
  // Check for cancelled/ended assignment
  const recentAssignment = await Assignment.findOne({
    where: {
      guardId,
      status: { [Op.in]: ['cancelled', 'completed', 'partial', 'missed'] },
      updatedAt: { [Op.gte]: new Date(now - 60 * 60 * 1000) } // Within last hour
    },
    order: [['updatedAt', 'DESC']]
  })
  
  if (recentAssignment) {
    if (recentAssignment.status === 'cancelled') {
      return res.json({
        authorized: false,
        reason: 'Your assignment was cancelled. Contact your supervisor for a new assignment.'
      })
    }
    if (['completed', 'partial', 'missed'].includes(recentAssignment.status)) {
      return res.json({
        authorized: false,
        reason: 'Your patrol shift has ended. Contact your supervisor for your next assignment.'
      })
    }
  }
  
  // No assignment at all
  return res.json({
    authorized: false,
    reason: 'You are not assigned to any patrol. Contact your supervisor for assignment.'
  })
}
```

#### 2. Reject Scans from Unauthorized Guards
**File**: `patrol-backend/src/controllers/scans.controller.js`

In `recordScan()`, add check BEFORE creating scan:
```javascript
export async function recordScan(req, res) {
  const transaction = await sequelize.transaction()
  
  try {
    const guardId = req.user.id
    
    // ✅ CHECK AUTHORIZATION FIRST
    const now = new Date()
    const assignment = await Assignment.findOne({
      where: {
        guardId,
        status: { [Op.in]: ['in_progress', 'upcoming'] },
        startsAt: { [Op.lte]: now },
        endsAt: { [Op.gte]: now }
      },
      transaction
    })
    
    if (!assignment) {
      await transaction.rollback()
      
      // Check if recently cancelled or ended
      const recentAssignment = await Assignment.findOne({
        where: {
          guardId,
          status: { [Op.in]: ['cancelled', 'completed', 'partial', 'missed'] },
          updatedAt: { [Op.gte]: new Date(now - 60 * 60 * 1000) }
        },
        order: [['updatedAt', 'DESC']]
      })
      
      if (recentAssignment) {
        if (recentAssignment.status === 'cancelled') {
          return res.status(403).json({
            authorized: false,
            message: 'Your assignment was cancelled. Contact your supervisor for a new assignment.'
          })
        }
        return res.status(403).json({
          authorized: false,
          message: 'Your patrol shift has ended. Contact your supervisor for your next assignment.'
        })
      }
      
      return res.status(403).json({
        authorized: false,
        message: 'You are not assigned to any patrol. Contact your supervisor for assignment.'
      })
    }
    
    // ... rest of scan validation and creation
  }
}
```

#### 3. Fix Notification Logic
**File**: `patrol-backend/src/utils/notifications.js` (or wherever notifications are triggered)

Change notification trigger condition from:
```javascript
if (scan.result === 'passed') {
  sendNotification('Successful Scan', ...)
}
```

To:
```javascript
if (scan.result === 'passed' && roundInfo && roundInfo.roundId) {
  sendNotification('Successful Scan', ...)
}
```

### Frontend Changes

#### 1. Fix Error Modal Close Button
**File**: `src/pages/ScanQR.jsx`

The red error modal appears when `extractResult === 'failed'`. Need to check if close button handler exists and is properly wired.

Looking at line 587-589 (truncated area), the modal likely needs:
```jsx
<button
  onClick={closeScanner}  // ✅ Make sure this is wired
  className="absolute top-4 right-4 text-white/80 hover:text-white z-50"  // ✅ Increase z-index
  disabled={scanState === 'checking' || scanState === 'extracting'}  // ❌ Remove these blocks
>
  <IconX size={24} />
</button>
```

#### 2. Remove Digital Keyboard from Guard Login
**File**: `src/auth/GuardLogin.jsx`

Replace custom PIN pad with native input:
```jsx
<input
  type="text"
  inputMode="numeric"
  pattern="[0-9]*"
  maxLength={4}
  value={pin}
  onChange={(e) => {
    const value = e.target.value.replace(/\D/g, '').slice(0, 4)
    setPin(value)
    setError('')
    setGuardProfile(null)
  }}
  className="text-center text-4xl tracking-widest font-mono"
  placeholder="••••"
  autoFocus
  autoComplete="off"
/>
```

#### 3. Improve Error Messages
**File**: `src/pages/ScanQR.jsx`

In `handleScan()` error handling:
```javascript
} else {
  const reason = res.data.failureReason || 
                res.data.message || 
                'Scan validation failed. Please try again.'
  setExtractResult('failed')
  setExtractMessage(reason)
  toast.error(reason, { duration: 5000 })  // ✅ Longer duration for reading
  await new Promise(resolve => setTimeout(resolve, 3200))
  startCooldown(FAIL_COOLDOWN_MS, 'failed')
}
```

Add specific handling for 403 (unauthorized):
```javascript
} catch (err) {
  if (err.response?.status === 403) {
    // Guard not authorized
    const msg = err.response.data.message || 'Not authorized to scan'
    setExtractResult('failed')
    setExtractMessage(msg)
    toast.error(msg, { duration: 6000 })
    
    // Don't start cooldown - guard needs to contact supervisor
    await new Promise(resolve => setTimeout(resolve, 4000))
    await closeScanner()
    navigate('/guard-dashboard')
    return
  }
  
  // ... rest of error handling
}
```

---

## Implementation Checklist

### Backend
- [ ] Add `getScanAuthorization` to guards.controller.js
- [ ] Add route `GET /guards/me/scan-authorization` to guards.routes.js
- [ ] Add authorization check in `recordScan()` before creating scan
- [ ] Update notification logic to only trigger on successful round linking
- [ ] Add `authorized` field to scan response

### Frontend
- [ ] Fix error modal close button z-index and handler
- [ ] Remove disabled state from close button during error display
- [ ] Replace PIN pad with native `<input inputMode="numeric">`
- [ ] Update error handling to show specific messages
- [ ] Handle 403 responses by closing scanner and returning to dashboard
- [ ] Update `checkScanAuthorization()` to use real endpoint

### Testing
- [ ] Test scanning with no assignment → should block at scanner open
- [ ] Test scanning with cancelled assignment → specific error message
- [ ] Test scanning with ended assignment → specific error message
- [ ] Test scanning with active assignment → should work normally
- [ ] Test error modal close button → should work immediately
- [ ] Test guard PIN login → native keyboard should appear
- [ ] Test notifications → should only fire for successful linked scans

---

## Expected Behavior After Fix

1. **Guard Dashboard**: Scan button is greyed out or shows warning if no active assignment
2. **Scanner Authorization**: Opening scanner checks with backend, blocks if unauthorized
3. **Scan Submission**: Backend rejects unauthorized scans with 403 and clear message
4. **Error Modal**: Guard can immediately close error and return to dashboard
5. **Guard Login**: Native numeric keyboard appears instantly
6. **Notifications**: Supervisors only get notified for scans that successfully link to rounds
7. **Assignment Changes**: If assignment is cancelled or reassigned mid-shift, next scan attempt fails with clear message
