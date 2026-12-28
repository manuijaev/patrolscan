# "Scan Did Not Meet Requirements" - Error Explanation

## When This Error Is Thrown

This error appears when a guard scans a checkpoint QR code but the scan **fails backend validation**. The error message shown is either:
1. A specific failure reason from the backend
2. The generic fallback: "Scan did not meet requirements"

## Why It Happens - Validation Checklist

The backend (`scans.controller.js` → `validateAndPersistScan()`) performs these checks **in order**:

### ✅ 1. Authorization Check (Line 330)
**Check**: Guard must have an active assignment
**Fails if**:
- Guard has no assignment at all → "You are not assigned to any patrol. Contact your supervisor for assignment."
- Assignment was cancelled → "Your assignment was cancelled. Contact your supervisor for a new assignment."
- Assignment ended → "Your patrol shift has ended. Contact your supervisor for your next assignment."
- Assignment is upcoming (not started yet) → "Your patrol starts at [time]. Please wait."

**Status Code**: 403 Forbidden  
**Frontend behavior**: Shows error message, auto-closes scanner after 4s, **no cooldown**

---

### ✅ 2. Checkpoint ID Validation (Line 74)
**Check**: `checkpointId` exists in request body
**Fails if**: Missing checkpointId

**Error**: "checkpointId is required"  
**Status Code**: 400  
**Cooldown**: 10 seconds

---

### ✅ 3. Checkpoint Exists (Line 86)
**Check**: Checkpoint exists in database
**Fails if**: Checkpoint was deleted or ID is invalid

**Error**: "Checkpoint not found"  
**Status Code**: 404  
**Cooldown**: 10 seconds

---

### ✅ 4. Checkpoint GPS Data Complete (Line 106)
**Check**: Checkpoint has valid GPS coordinates and allowed radius
**Fails if**:
- `checkpoint.latitude` is null/invalid
- `checkpoint.longitude` is null/invalid  
- `checkpoint.allowed_radius` is null/invalid or ≤ 0

**Error**: "Checkpoint GPS data is incomplete. Please re-create this checkpoint with GPS coordinates."  
**Status Code**: 400  
**Cooldown**: 10 seconds

**Common Cause**: Old checkpoints created before GPS was required, or manual database edits that cleared GPS data

---

### ✅ 5. Scan GPS Data Valid (Line 124)
**Check**: Guard's device provided valid GPS coordinates with accuracy
**Fails if**:
- `latitude` is null/invalid/NaN
- `longitude` is null/invalid/NaN
- `accuracy` is null/invalid/NaN or negative

**Error**: "Live GPS data is required for scan validation."  
**Status Code**: 400  
**Cooldown**: 10 seconds

**Common Causes**:
- GPS/location services disabled on guard's phone
- Poor GPS signal (indoors, underground, dense urban areas)
- Browser denied location permission
- Device GPS hardware malfunction

---

### ✅ 6. Distance Validation (Line 141) ⭐ **MOST COMMON**
**Check**: Guard is within allowed radius of checkpoint
**Algorithm**:
```javascript
// Calculate distance using Haversine formula
distanceMeters = haversineDistance(scanLat, scanLon, checkpointLat, checkpointLon)

// Account for GPS accuracy uncertainty
minPossibleDistance = max(0, distanceMeters - accuracy)

// Check if within radius
withinRadius = minPossibleDistance <= allowedRadius
```

**Fails if**: `minPossibleDistance > allowedRadius`

**Error Example**: 
```
"Out of range. Distance 45.23m (+/- 8.50m accuracy), allowed 30.00m."
```

**Status Code**: 201 Created (scan is saved but marked as `result: 'failed'`)  
**Cooldown**: 10 seconds

**Common Causes**:
- Guard scanned from too far away (outside building, different floor, etc.)
- Checkpoint GPS coordinates are wrong (set during creation, never updated)
- Allowed radius is too small (default 30m may be too strict)
- Poor GPS accuracy inflates the distance calculation
- Guard scanned wrong checkpoint by mistake

---

## Frontend Behavior Flow

```javascript
// In ScanQR.jsx handleScan()

try {
  const res = await api.post('/scans/record', scanPayload)
  
  // Check if scan passed
  const scanPassed = res.data.result === 'passed' || res.data.result !== 'failed'
  
  if (scanPassed) {
    // ✅ Success
    setExtractResult('success')
    setExtractMessage(`Checked in at ${checkpointName}`)
    toast.success(...)
    // Auto-close and return to dashboard
  } else {
    // ❌ Failed validation
    const reason = res.data.failureReason || res.data.message || 'Scan did not meet requirements'
    setExtractResult('failed')
    setExtractMessage(reason)  // ← This shows in the red modal
    toast.error(reason, { duration: 5000 })
    startCooldown(10000, 'failed')  // 10 second cooldown
  }
  
} catch (err) {
  // Network error or 403/404/500 responses
  if (err.response?.status === 403) {
    // Authorization failed - no cooldown, just close
  } else if (err.response?.data?.designated === false) {
    // Not assigned to this checkpoint
  } else {
    // Network error - save offline
    await saveOfflineScan(scanPayload)
  }
}
```

---

## Most Common Scenario (Based on Screenshot)

Your screenshot shows: **"Scan did not meet requirements"** with **9 second cooldown remaining**

This is likely **Distance Validation Failure (#6)** because:
1. The backend returned 201 status (scan was saved)
2. The result was `'failed'` 
3. Generic message suggests `failureReason` was null or generic
4. 10 second cooldown was triggered (9s remaining in screenshot)

**What probably happened**:
- Guard scanned from outside the allowed radius (30m default)
- Backend calculated distance > allowed radius
- Scan saved to database but marked as failed
- Error message shown to guard
- 10 second cooldown prevents immediate retry

---

## How to Debug This Specific Case

### 1. Check Backend Logs
Look for the exact error message:
```bash
grep "Error recording scan" /var/log/patrol-backend.log
```

The log should show the actual `failureReason` before it was sent to frontend.

### 2. Check Database
Query the most recent failed scan:
```sql
SELECT 
  id,
  "checkpointId",
  "guardId",
  result,
  "failureReason",
  "scannedAt",
  location
FROM scans
WHERE result = 'failed'
ORDER BY "scannedAt" DESC
LIMIT 1;
```

The `failureReason` field will have the exact validation error.

### 3. Check Checkpoint GPS Settings
```sql
SELECT 
  id,
  name,
  latitude,
  longitude,
  allowed_radius
FROM checkpoints
WHERE id = '<checkpoint-id-from-scan>';
```

Verify:
- ✅ Latitude/longitude are not null
- ✅ Allowed radius is reasonable (30-100m typical)
- ✅ Coordinates match the actual physical location

### 4. Test GPS Accuracy
Have the guard scan while checking their GPS coordinates:
- Open Google Maps on the phone
- Note the accuracy circle size
- If accuracy > 20m, GPS signal is poor
- Move outdoors or to open area for better signal

---

## Solutions by Validation Type

| Validation Failure | Solution |
|-------------------|----------|
| **No assignment** | Supervisor creates/assigns patrol in Assignments page |
| **Assignment cancelled/ended** | Supervisor creates new assignment |
| **Checkpoint not found** | Re-create checkpoint or update QR code |
| **Checkpoint GPS incomplete** | Edit checkpoint, add GPS coordinates, regenerate QR |
| **Scan GPS invalid** | Guard enables location services, moves to better signal area |
| **Out of range** | 1) Guard moves closer to checkpoint<br>2) OR increase `allowed_radius` for checkpoint<br>3) OR verify checkpoint GPS coordinates are correct |

---

## Configuration Recommendations

### Adjust Allowed Radius
If guards frequently get "Out of range" errors:

```sql
-- Increase allowed radius to 50m for all checkpoints
UPDATE checkpoints 
SET allowed_radius = 50 
WHERE allowed_radius < 50;

-- Or for specific checkpoint
UPDATE checkpoints 
SET allowed_radius = 100 
WHERE id = '<checkpoint-id>';
```

### Adjust Cooldown Times
In `src/pages/ScanQR.jsx`:
```javascript
const FAIL_COOLDOWN_MS = 10000 // 10 seconds - adjust as needed
```

Shorter cooldown = guards can retry faster  
Longer cooldown = prevents spam scanning

---

## Summary

**"Scan did not meet requirements"** = Catch-all error when backend validation fails

**Most common cause**: Guard scanned from outside the allowed radius

**How to fix**:
1. Check backend logs for exact error
2. Query failed scan from database
3. Verify checkpoint GPS settings
4. Increase allowed radius if needed
5. Ensure guards have good GPS signal when scanning

The error is **working as designed** to prevent fraudulent scans from wrong locations. Adjust radius settings based on your site's physical layout and typical GPS accuracy.
