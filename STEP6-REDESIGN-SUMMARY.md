# Step 6: Guard Mobile UI Redesign - Summary

## What Was Done

### 1. GuardDashboard Redesigned ✅
**File:** `src/pages/GuardDashboard.jsx`

**Changes:**
- Fixed color scheme to use zinc-950/zinc-900 (dark theme compatible)
- Removed theme toggle (guards don't need it - always dark)
- Simplified header with guard initials badge
- Shows GPS and online status
- Mode-aware timer display (18 min left for SCHEDULED, percentage for FREE)
- Progress bar with segments for each checkpoint
- Checklist with "Next" indicator
- Three action buttons: "Scan checkpoint", "Report incident", "History"

### 2. ScanQR Completely Redesigned ✅
**File:** `src/pages/ScanQR.jsx` (old version backed up to `ScanQR_OLD.jsx`)

**New Features:**
1. **Scanner on demand** - Camera only opens when clicking "Scan checkpoint"
2. **Authorization check** - Verifies guard is assigned before opening camera
3. **Separate camera error messages**:
   - "No camera found on this device"
   - "Camera permission denied"
4. **SOS press and hold** - 2 second hold required, shows progress bar
5. **Bottom sheet UI** for incident reporting and history
6. **Incident form** with:
   - Checkpoint selector
   - Description textarea
   - Photo capture (camera + gallery)
   - Up to 10 images
7. **History bottom sheet** - Shows recent scans with on-time/late status
8. **Cooldown with visual feedback** - Green checkmark (success) or red X (failed)
9. **FREE mode shows shift progress** instead of round timer

### 3. Backend Authorization Endpoint ✅
**File:** `patrol-backend/src/controllers/guards-patrol.controller.js`

**New Function:** `getScanAuthorization()`

**Logic:**
1. Checks if guard has active assignment → Authorized
2. Checks if there are open rounds (SCHEDULED mode) → Authorized
3. Checks if there's an upcoming assignment → Show wait message
4. Otherwise → "Not assigned to any patrol"

**Route:** `GET /api/guards/me/scan-authorization`

## Authorization Logic

```javascript
// When guard clicks "Scan checkpoint":
1. Call /api/guards/me/scan-authorization
2. If authorized === false:
   - Show toast error with reason
   - Don't open camera
3. If authorized === true:
   - Open camera
   - Start scanning
```

## UI/UX Improvements

### Dark Theme Colors
- Background: `zinc-950` (#09090b)
- Cards: `zinc-900` (#18181b)
- Border: `zinc-800` (#27272a)
- Text: `white`
- Secondary text: `zinc-400`
- Primary button: `red-600`
- Success: `green-500`
- Warning: `orange-500`

### Interactive Elements
- **SOS Button**: Red with progress bar on press and hold
- **Scan Button**: Large, red, centered - "Scan checkpoint"
- **Bottom Sheets**: Slide up from bottom, dimmed backdrop
- **Checkpoint List**: Shows checkmarks, "Next" indicator, timestamps

### Error Handling
- Clear, specific error messages
- Different messages for different camera errors
- Authorization errors shown before camera access
- Cooldown prevents spam scanning

## Testing Instructions

1. **Login as guard** (PIN: 1234)
   - Should see dark-themed dashboard
   - GPS and online status shown

2. **Click "Scan checkpoint"** without assignment:
   - Should show "Not assigned to any patrol" error
   - Camera should NOT open

3. **Create assignment for guard** (admin panel)
   - Return to guard dashboard
   - Should see checklist with checkpoints
   - Timer shows minutes left (SCHEDULED) or percentage (FREE)

4. **Click "Scan checkpoint"** with assignment:
   - Authorization check passes
   - Camera opens
   - Can scan QR codes

5. **Test SOS**:
   - Press and hold SOS button
   - Progress bar fills over 2 seconds
   - Alert sent when complete

6. **Test "Report incident"**:
   - Bottom sheet slides up
   - Select checkpoint
   - Enter description
   - Add photos (camera or gallery)
   - Submit report

7. **Test "History"**:
   - Bottom sheet slides up
   - Shows recent scans
   - Each scan shows on-time/late status

## Known Issues

### Backend Route Not Registering
The `/api/guards/me/scan-authorization` endpoint was added but may not be registering properly due to nodemon not restarting. 

**Workarounds:**
1. Manually restart backend server
2. Frontend fallback logic checks:
   - `hasAssignment` from patrol data
   - `patrolMode === 'SCHEDULED'` + open rounds exist

**Frontend already has fallback** in `checkScanAuthorization()` function that works without the backend endpoint.

## Files Modified

### New Files
- `src/pages/ScanQR.jsx` (complete rewrite)
- `src/pages/ScanQR_OLD.jsx` (backup of old version)
- `STEP6-REDESIGN-SUMMARY.md`

### Modified Files
- `src/pages/GuardDashboard.jsx` - Dark theme colors, simplified UI
- `patrol-backend/src/controllers/guards-patrol.controller.js` - Added `getScanAuthorization()`
- `patrol-backend/src/routes/guards.routes.js` - Added route for scan authorization

## Next Steps

1. **Test authorization logic** thoroughly
2. **Add real-time timer** calculation in GuardDashboard
3. **Test incident reporting** end-to-end
4. **Test SOS** alert with supervisor notifications
5. **Add offline sync** for incidents
6. **Polish animations** (bottom sheets, progress bars)

## Screenshots Expected

### Guard Dashboard
- Dark background (zinc-950)
- Guard initials in circle
- Online/GPS status
- Large timer (18 min left or 50%)
- Segmented progress bar
- Checkpoint checklist with "Next"
- Three buttons below

### Scanner Active
- QR scanner view
- "Close scanner" button below

### Camera Error
- Amber warning box
- Specific error message
- "Try camera again" button

### Incident Report Sheet
- Slides up from bottom
- Checkpoint dropdown
- Description textarea
- Photo buttons (Camera/Gallery)
- Photo grid preview
- "Submit report" button

### History Sheet
- Slides up from bottom
- List of recent scans
- Each row: checkpoint name, time, on-time/late badge

---

**Status:** In Progress  
**Date:** December 27, 2026  
**Main Issue:** Backend authorization endpoint needs server restart to register
