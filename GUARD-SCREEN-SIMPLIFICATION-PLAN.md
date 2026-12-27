# Guard Screen Simplification - Implementation Plan

**Date**: December 27, 2026  
**Branch**: Will create `feature/guard-simplification`  
**Status**: PLAN ONLY - Awaiting Approval

---

## 🎯 Goal

Simplify the guard's experience to a single home page with one-tap scanning, eliminating the separate /scan page and intermediate screens.

---

## 📋 Current State Analysis

### Current Pages
1. **GuardDashboard** (`/guard-dashboard`) - Shows assignment info, buttons to scanner
2. **ScanQR** (`/scan`) - Full scanner page with QR detection, animations, location capture

### Current Flow
```
Login → Dashboard → "Open Scanner" button → ScanQR page → "Open Scanner" button → Camera opens
                                                                              ↓
Guard has to click "Open Scanner" TWICE (once on Dashboard, once on ScanQR)
```

### Issues Identified
- **Two-step scanner opening**: Dashboard → ScanQR → Camera
- **Separate pages**: Guard bounces between dashboard and scan pages
- **Complex UI**: Shows "rounds", "compliance", technical terms
- **FREE mode confusion**: Shows progress bars and percentages
- **SCHEDULED mode complexity**: Missed slots visible, confusing labels

---

## 🎨 Proposed New Design

### Single Unified Page: `/guard` (GuardHome.jsx)

```
┌─────────────────────────────────────┐
│ [JD]  John Doe                 [⋮]  │  ← Header
│       Online · GPS ready            │
├─────────────────────────────────────┤
│                                     │
│ FREE MODE Assignment Card           │  ← Assignment Card
│ ┌─────────────────────────────────┐ │
│ │ Main Office Patrol              │ │
│ │                                 │ │
│ │ 06:00 - 18:00  (12 hours)      │ │
│ │                                 │ │
│ │ Scan these any time during     │ │
│ │ your shift, in any order.      │ │
│ │                                 │ │
│ │ Scans today: 7                 │ │
│ │                                 │ │
│ │ ☑ Gate A        07:15          │ │
│ │ ☑ Lobby         08:30          │ │
│ │ ☐ Roof Access                  │ │
│ │ ☐ Parking Lot                  │ │
│ └─────────────────────────────────┘ │
│                                     │
│ ┌─────────────────────────────────┐ │
│ │   📷 Scan checkpoint            │ │  ← One Big Button
│ └─────────────────────────────────┘ │
│                                     │
│ ┌──────────────┐ ┌──────────────┐  │
│ │ 📝 Report    │ │ 🕒 History   │  │  ← Side by side
│ │   incident   │ │              │  │
│ └──────────────┘ └──────────────┘  │
│                                     │
└─────────────────────────────────────┘

SCHEDULED MODE would show:
│ ┌─────────────────────────────────┐ │
│ │ Slot 3 of 48                    │ │
│ │                                 │ │
│ │ ⏰ Current slot: 07:00-08:00   │ │
│ │                                 │ │
│ │ 🔵 Scan now                     │ │
│ │                                 │ │
│ │ ☑ Gate A        ✓              │ │
│ │ 🔴 Lobby         Next           │ │
│ │ ☐ Parking       Not yet        │ │
│ │                                 │ │
│ │ Next slot: 08:00                │ │
│ └─────────────────────────────────┘ │
```

---

## 🔧 Implementation Details

### 1. New Page Component: `GuardHome.jsx`

**Location**: `/src/pages/GuardHome.jsx`

**Structure**:
```jsx
function GuardHome() {
  // State
  - patrolData (assignment, current slot, checkpoints)
  - scannerOpen (boolean)
  - incidentSheetOpen (boolean)
  - historySheetOpen (boolean)
  
  // Header Section
  - Guard name, initials avatar
  - Online/Offline status
  - GPS status indicator
  - Menu (⋮) with SOS and Logout
  
  // Assignment Card
  - FREE mode: Simple list with "Scan any time"
  - SCHEDULED mode: Current slot with "Scan now"
  - No assignment: "No assignment right now. You can still scan."
  
  // Large Scan Button
  - Opens camera DIRECTLY (no intermediate screen)
  - Shows camera view in modal/overlay
  
  // Actions Row
  - Report incident button
  - History button (side by side)
  
  return (
    <>
      <Header />
      <AssignmentCard />
      <ScanButton onClick={openCameraDirectly} />
      <ActionsRow />
      
      {scannerOpen && <ScannerOverlay />}
      {incidentSheetOpen && <IncidentSheet />}
      {historySheetOpen && <HistorySheet />}
    </>
  )
}
```

### 2. Direct Camera Opening

**Current**: Button → Navigate → Button → Camera  
**New**: Button → Camera opens immediately

```jsx
async function handleScanClick() {
  // Check authorization first
  const auth = await checkScanAuthorization()
  if (!auth.authorized) {
    toast.error(auth.reason)
    return
  }
  
  // Open camera IMMEDIATELY
  setScannerOpen(true)
  
  // Camera component auto-starts on mount
  // No intermediate screen, no second button
}
```

### 3. Scanner as Overlay Component

**New Component**: `ScannerOverlay.jsx`

- Full-screen overlay (not a separate page)
- Auto-starts camera on mount
- Shows QR scanning canvas
- Runs all animations in-place
- On scan complete/cancel: closes overlay, returns to home
- Home page refreshes to show updated data

```jsx
function ScannerOverlay({ onClose, onScanComplete }) {
  useEffect(() => {
    // Auto-start camera when component mounts
    startCamera()
  }, [])
  
  return (
    <div className="fixed inset-0 z-50 bg-black">
      <QRScannerCanvas />
      <QRExtractCard />
      <LocationRadar />
      <CloseButton onClick={onClose} />
    </div>
  )
}
```

### 4. FREE Mode Display

**Changes**:
- Show checkpoints as simple list
- Message: "Scan these any time during your shift, in any order."
- Display: "Scans today: 7"
- Each checkpoint shows last scan time (if scanned)
- **Remove**: Progress bar, percentages, "1/4", due times, late/missed labels

```jsx
function FreeAssignmentCard({ assignment, checkpoints }) {
  return (
    <div className="card">
      <h3>{assignment.name}</h3>
      <p className="time-range">
        {formatTime(assignment.startsAt)} - {formatTime(assignment.endsAt)}
      </p>
      
      <p className="instruction">
        Scan these any time during your shift, in any order.
      </p>
      
      <p className="scans-count">Scans today: {assignment.scansToday}</p>
      
      <ul className="checkpoint-list">
        {checkpoints.map(cp => (
          <li key={cp.id}>
            {cp.scannedToday ? '☑' : '☐'} {cp.name}
            {cp.lastScanTime && <span>{formatTime(cp.lastScanTime)}</span>}
          </li>
        ))}
      </ul>
    </div>
  )
}
```

### 5. SCHEDULED Mode Display

**Changes**:
- Show "Slot 3 of 48" (current slot position in entire shift)
- Current slot shown first with time window
- Status: "Scan now" (green) or "Late: finish by 07:10" (yellow in grace period)
- List checkpoints for current slot with next one highlighted
- Show upcoming slots below (collapsed, "See all" to expand)
- When slot finished: "Done. Next scan at 08:00"
- **Remove**: Missed slots from this screen (keep in History only)
- Missed slots don't get removed from count - "Slot 3 of 48" follows the clock

```jsx
function ScheduledAssignmentCard({ assignment, currentSlot, upcomingSlots }) {
  const slotNumber = calculateSlotNumber(currentSlot, assignment)
  const totalSlots = assignment.totalSlots || 48
  
  return (
    <div className="card">
      <h3>Slot {slotNumber} of {totalSlots}</h3>
      
      {currentSlot && (
        <div className="current-slot">
          <p className="time">⏰ {formatTime(currentSlot.startsAt)} - {formatTime(currentSlot.endsAt)}</p>
          
          {currentSlot.isInGracePeriod ? (
            <p className="status late">⚠️ Late: finish by {formatTime(currentSlot.graceEndsAt)}</p>
          ) : (
            <p className="status active">🔵 Scan now</p>
          )}
          
          <ul className="checkpoint-list">
            {currentSlot.checkpoints.map((cp, idx) => (
              <li key={cp.id} className={cp.isNext ? 'next' : ''}>
                {cp.completed ? '☑' : '☐'} {cp.name}
                {cp.isNext && <span className="badge">Next</span>}
              </li>
            ))}
          </ul>
        </div>
      )}
      
      {currentSlot?.isComplete && (
        <p className="done">✓ Done. Next scan at {formatTime(upcomingSlots[0]?.startsAt)}</p>
      )}
      
      {upcomingSlots.length > 0 && (
        <details>
          <summary>See all upcoming slots</summary>
          <ul>
            {upcomingSlots.slice(0, 5).map(slot => (
              <li key={slot.id}>{formatTime(slot.startsAt)}</li>
            ))}
          </ul>
        </details>
      )}
    </div>
  )
}
```

### 6. No Assignment State

```jsx
function NoAssignmentCard() {
  return (
    <div className="card empty">
      <p>No assignment right now.</p>
      <p>You can still scan.</p>
    </div>
  )
}
```

### 7. Language Changes

**Replace technical terms with plain language**:

| Old | New |
|-----|-----|
| "Round 1 of 5" | "Slot 1 of 48" |
| "FREE mode" | (not shown to guard) |
| "SCHEDULED mode" | (not shown to guard) |
| "Compliance" | (not shown) |
| "Partial completion" | "X scans today" |
| "Missed round" | (removed from home, only in history) |
| "Open Scanner" | "Scan checkpoint" |
| "Due at 07:00" | "07:00 - 08:00" |

### 8. Backend Changes Needed

**New/Updated Endpoints**:

```javascript
GET /guards/me/home-data
// Returns:
{
  guard: { name, online, gps },
  assignment: {
    hasAssignment: true,
    mode: 'FREE' | 'SCHEDULED',
    
    // For FREE mode:
    checkpoints: [
      { id, name, scannedToday: bool, lastScanTime: ISO }
    ],
    scansToday: 7,
    startsAt, endsAt,
    
    // For SCHEDULED mode:
    currentSlot: {
      slotNumber: 3,
      totalSlots: 48,
      startsAt, endsAt,
      isInGracePeriod: bool,
      graceEndsAt: ISO,
      checkpoints: [
        { id, name, completed: bool, isNext: bool }
      ],
      isComplete: bool
    },
    upcomingSlots: [
      { id, startsAt, endsAt }
    ],
    nextSlotTime: ISO
  }
}
```

**Server decides**:
- Current slot based on Africa/Nairobi time
- Slot number position in entire shift
- Which checkpoint is "next"
- Grace period status
- Scan counts for today (midnight to midnight Nairobi)

### 9. Routing Changes

**New Routes** (`App.jsx`):
```jsx
// Guards
<Route path="/guard" element={<GuardHome />} />

// Redirects for backward compatibility
<Route path="/guard-dashboard" element={<Navigate to="/guard" replace />} />
<Route path="/scan" element={<Navigate to="/guard" replace />} />

// After login, go to /guard
// GuardLogin success → navigate('/guard')
```

**Files to Modify**:
- `src/App.jsx` - Update routes
- `src/auth/GuardLogin.jsx` - Change redirect to `/guard`
- `src/pages/GuardDashboard.jsx` - Delete or archive
- `src/pages/ScanQR.jsx` - Refactor into components

**Files to Create**:
- `src/pages/GuardHome.jsx` - New unified page
- `src/components/guard/FreeAssignmentCard.jsx`
- `src/components/guard/ScheduledAssignmentCard.jsx`
- `src/components/guard/NoAssignmentCard.jsx`
- `src/components/guard/ScannerOverlay.jsx`
- `src/components/guard/IncidentSheet.jsx` (refactor from ScanQR)
- `src/components/guard/HistorySheet.jsx` (refactor from ScanQR)

### 10. Mobile-First Considerations

**Bottom Button Placement**:
```css
.scan-button {
  position: sticky;
  bottom: 1rem;
  /* Reachable without scrolling on phones */
}
```

**Desktop Layout**:
```css
@media (min-width: 768px) {
  .guard-home-container {
    max-width: 480px;
    margin: 0 auto;
    /* Narrow column, centered */
  }
}
```

### 11. Investigation: Why Double-Click?

**Current Issue Analysis**:

Looking at the current code:
1. **GuardDashboard** has `handleOpenScanner()` → `navigate('/scan')`
2. **ScanQR** page loads, but scanner is NOT auto-started
3. Guard sees "Open Scanner" button again on ScanQR page
4. Only when guard clicks that second button does `startScanner()` get called

**Root Cause**: Scanner doesn't auto-start when ScanQR page loads

**Current Fix in New Design**: 
- Remove intermediate page entirely
- Button directly opens scanner overlay
- Scanner auto-starts on overlay mount
- One tap → Camera opens

---

## 📱 Testing Plan

### Test Scenarios

1. **Login Flow**
   - Login as guard
   - Should land on /guard page
   - Should see assignment card or "No assignment"

2. **One-Tap Scanner**
   - Click "Scan checkpoint" button
   - Camera should open IMMEDIATELY (no second click)
   - Should see QR scanning interface

3. **Cancel Scanner**
   - Open scanner
   - Click close/back
   - Should return to home page
   - Home page should still show assignment

4. **FREE Mode**
   - Guard with FREE assignment
   - Should see "Scan any time" message
   - Should see "Scans today: X"
   - Should NOT see progress bar or percentage
   - Each checkpoint shows last scan time

5. **SCHEDULED Mode - Current Slot**
   - Guard with SCHEDULED assignment during slot time
   - Should see "Slot X of Y"
   - Should see current slot time window
   - Should see "Scan now" message
   - Should see checkpoints with "Next" indicator

6. **SCHEDULED Mode - Finished Slot**
   - After completing current slot
   - Should see "Done. Next scan at HH:MM"
   - Should NOT show current slot checkpoints

7. **SCHEDULED Mode - Grace Period**
   - During grace period of unfinished slot
   - Should see "Late: finish by HH:MM" (yellow/warning)
   - Slot should stay visible (not removed)

8. **SCHEDULED Mode - Missed Slot**
   - After grace period ends on incomplete slot
   - Slot should NOT appear on home screen
   - Should be visible in History
   - Next slot should become current

9. **Shift Crossing Midnight**
   - Assignment starts 20:00, ends 04:00
   - "Scans today" should count correctly (midnight to midnight Nairobi)
   - Slot numbers should follow clock correctly

10. **No Assignment**
    - Guard with no assignment
    - Should see "No assignment right now"
    - Should see "You can still scan"
    - Scan button should work

11. **Report Incident**
    - Click "Report incident"
    - Sheet should open
    - Fill and submit
    - Should return to home page

12. **History**
    - Click "History"
    - Should see recent scans
    - Should see missed slots (not on home)
    - Should return to home

13. **SOS**
    - Open menu (⋮)
    - Press and hold SOS
    - Should trigger alert after 2 seconds
    - Supervisors should be notified

14. **Logout**
    - Open menu (⋮)
    - Click Logout
    - Should return to guard login

### Test on Real Phone

- [ ] Install PWA on Android/iOS
- [ ] Test one-tap scanner (most critical)
- [ ] Test scan button position (thumb-reachable)
- [ ] Test all flows above on actual device
- [ ] Test offline mode
- [ ] Test GPS capture
- [ ] Test camera permissions
- [ ] Test QR code detection speed

---

## 📂 File Structure

```
src/
├── pages/
│   ├── GuardHome.jsx (NEW - replaces GuardDashboard & ScanQR)
│   ├── GuardDashboard.jsx (DELETE after migration)
│   └── ScanQR.jsx (DELETE after migration)
├── components/
│   └── guard/
│       ├── FreeAssignmentCard.jsx (NEW)
│       ├── ScheduledAssignmentCard.jsx (NEW)
│       ├── NoAssignmentCard.jsx (NEW)
│       ├── ScannerOverlay.jsx (NEW - refactored from ScanQR)
│       ├── IncidentSheet.jsx (NEW - refactored from ScanQR)
│       ├── HistorySheet.jsx (NEW - refactored from ScanQR)
│       └── GuardHeader.jsx (NEW)
├── auth/
│   └── GuardLogin.jsx (MODIFY - redirect to /guard)
└── App.jsx (MODIFY - update routes)
```

---

## ⚠️ Risks & Mitigation

### Risk 1: Breaking Installed PWAs
**Issue**: Users with installed app expecting /scan route  
**Mitigation**: Keep redirects from /scan and /guard-dashboard to /guard

### Risk 2: Backend Not Ready
**Issue**: New endpoint /guards/me/home-data might not exist  
**Mitigation**: 
- Use existing /guards/me/patrol endpoint
- Transform data on frontend initially
- Backend can optimize later

### Risk 3: Camera Auto-Start Blocked
**Issue**: Some browsers block camera without user gesture  
**Mitigation**: 
- Button click IS a user gesture
- Should work on all modern browsers
- Test extensively

### Risk 4: Slot Number Calculation
**Issue**: Complex logic to determine "Slot 3 of 48"  
**Mitigation**: 
- Backend calculates this
- Frontend just displays
- Use timezone-aware calculations

---

## 🚀 Implementation Steps

### Phase 1: Backend Preparation
1. Create GET /guards/me/home-data endpoint (or enhance existing)
2. Add slot number calculation logic
3. Add "scans today" calculation (Nairobi timezone)
4. Add "next checkpoint" logic
5. Test endpoint thoroughly

### Phase 2: Component Creation
1. Create GuardHome.jsx skeleton
2. Create ScannerOverlay.jsx (refactor from ScanQR)
3. Create assignment card components
4. Create IncidentSheet and HistorySheet
5. Test each component in isolation

### Phase 3: Integration
1. Wire up GuardHome with API
2. Add scanner overlay integration
3. Add incident/history sheets
4. Test one-tap scanner flow
5. Test all assignment modes

### Phase 4: Routing & Cleanup
1. Update App.jsx routes
2. Add redirects for old routes
3. Update GuardLogin redirect
4. Test old links still work
5. Archive old pages (don't delete yet)

### Phase 5: Testing
1. Test on development
2. Test on staging with real data
3. Test on real phones (Android & iOS)
4. Test PWA installation and updates
5. User acceptance testing

### Phase 6: Deployment
1. Deploy backend changes
2. Deploy frontend changes
3. Monitor error logs
4. Collect feedback
5. Iterate based on feedback

---

## 📊 Success Metrics

**Before**:
- 2 clicks to open camera
- 2 separate pages
- Complex terminology
- Confusion about modes

**After**:
- 1 click to open camera
- 1 unified page
- Plain language
- Clear, simple interface

**Measure**:
- Time to first scan (should decrease)
- User confusion reports (should decrease)
- Scan success rate (should increase)
- Guard satisfaction scores (survey)

---

## ✅ Approval Checklist

Before starting implementation:

- [ ] User reviews this plan
- [ ] User approves the UI mockups
- [ ] Backend team confirms endpoint feasibility
- [ ] Timeline agreed upon
- [ ] Testing approach approved
- [ ] Deployment strategy approved

---

**Status**: AWAITING USER APPROVAL  
**Next Step**: User reviews plan and provides feedback  
**No code changes made yet** - this is planning only

---

## Questions for User

1. Does this match your vision for the simplified guard interface?
2. Any changes to the FREE/SCHEDULED mode displays?
3. Should we keep any of the old functionality that I've removed?
4. Timeline expectations for this work?
5. Any specific concerns about the one-tap scanner approach?

