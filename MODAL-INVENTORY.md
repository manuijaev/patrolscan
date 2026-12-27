# Modal & Pop-up Inventory — PatrolScan App

**Purpose:** Catalog every modal, drawer, sheet, dropdown, and confirmation in the app before building a unified Modal component.

---

## 1. Assignment Management

### 1.1 Create Assignment Modal
**File:** `src/components/assignments/CreateAssignmentModal.jsx`  
**Trigger:** "Create Assignment" button on Assignments page  
**Type:** Full modal (desktop centered, mobile full-screen)  
**Actions:**
- Primary: "Create Assignment"
- Secondary: "Cancel" or × button  
**Content:**
- Guard selection dropdown
- Checkpoint selection (single or multiple)
- Mode selection (SCHEDULED / FREE)
- Date/time pickers for shift start/end
- Schedule configuration (frequency, grace minutes) if SCHEDULED
- Preview of generated slots with alignment warnings
**Validations:**
- Required: guard, checkpoint(s), dates, mode
- Warning: slot alignment issues
- Error: invalid date range, past dates

### 1.2 Edit Assignment Panel
**File:** `src/components/assignments/EditAssignmentPanel.jsx`  
**Trigger:** "Edit" from assignment row menu  
**Type:** Slide-in panel from right (desktop) or bottom sheet (mobile)  
**Actions:**
- Primary: "Save Changes"
- Secondary: "Cancel"  
**Content:**
- Same as Create Assignment but pre-filled
- Cannot change guard or checkpoints once created
- Can adjust times, mode, schedule settings
**Validations:**
- Same as create
- Cannot change if assignment already started

### 1.3 Reassign Dialog
**File:** `src/components/assignments/AssignmentCard.jsx` (inline)  
**Trigger:** "Reassign" from assignment card menu  
**Type:** Centered dialog  
**Actions:**
- Primary: "Reassign" (destructive-secondary)
- Secondary: "Cancel"  
**Content:**
- Guard selection dropdown
- Optional notes textarea
**Message:** "Reassign [Guard Name]'s assignment to:"  
**Validations:**
- Required: new guard selection

### 1.4 Cancel Assignment Dialog
**File:** `src/components/assignments/AssignmentCard.jsx` (inline)  
**Trigger:** "Cancel Assignment" from assignment card menu  
**Type:** Centered dialog  
**Actions:**
- Primary: "Cancel Assignment" (destructive-danger)
- Secondary: "Cancel" (dismiss)  
**Content:**
- Reason textarea (optional)
**Message:** "Cancel [Guard Name]'s assignment at [Checkpoint]?"  
**Validations:**
- Confirm action (no undo)

### 1.5 QR Codes Modal
**File:** `src/components/assignments/AssignmentRow.jsx` (inline)  
**Trigger:** "View QR" button from assignment row  
**Type:** Large centered modal  
**Actions:**
- Secondary: × close button  
**Content:**
- Grid of QR codes for each checkpoint
- Checkpoint names
- Download/print buttons
**Scroll:** Grid of QR codes scrolls

### 1.6 Slot Details Modal (SCHEDULED only)
**File:** `src/components/assignments/AssignmentRow.jsx` (inline)  
**Trigger:** "View slots" or progress text click  
**Type:** Large centered modal  
**Actions:**
- Secondary: × close button  
**Content:**
- Summary at top: "3 done · 1 missed" (fixed header)
- Timeline of all slots with status badges
- Each slot shows: time range, checkpoints, scanned/not scanned
- Auto-scroll to current slot on open
**Scroll:** Slot list scrolls, header fixed  
**Grammar:** "1 checkpoint" not "1 checkpoints"

---

## 2. Guard Management

### 2.1 Create Guard Form
**File:** `src/pages/Guards.jsx` (inline or separate component)  
**Trigger:** "Add Guard" button  
**Type:** Centered modal or slide-in panel  
**Actions:**
- Primary: "Create Guard"
- Secondary: "Cancel"  
**Content:**
- Name input
- Email input
- Phone input
- PIN setup (auto-generated or manual)
- Branch selection
**Validations:**
- Required: name, PIN
- Email format validation
- Phone format validation

### 2.2 Edit Guard Form
**File:** Similar to Create Guard  
**Trigger:** "Edit" from guard row menu  
**Type:** Centered modal or slide-in panel  
**Actions:**
- Primary: "Save Changes"
- Secondary: "Cancel"  
**Content:** Same as Create but pre-filled  
**Validations:** Same as create

### 2.3 Delete Guard Confirmation
**File:** `src/pages/Guards.jsx` (inline or via browser confirm)  
**Trigger:** "Delete" from guard row menu  
**Type:** Centered dialog  
**Actions:**
- Primary: "Delete [Guard Name]" (destructive-danger)
- Secondary: "Cancel"  
**Message:** "Delete [Guard Name]? This cannot be undone. Any active assignments will be cancelled."  
**Validations:** Confirm action

### 2.4 Reset PIN Confirmation
**File:** `src/pages/Guards.jsx`  
**Trigger:** "Reset PIN" from guard row menu  
**Type:** Centered dialog  
**Actions:**
- Primary: "Reset PIN"
- Secondary: "Cancel"  
**Content:** Show new PIN after confirmation  
**Message:** "Reset PIN for [Guard Name]? The new PIN will be: [XXXX]"

---

## 3. Checkpoint Management

### 3.1 Create Checkpoint Form
**File:** `src/pages/Checkpoints.jsx`  
**Trigger:** "Add Checkpoint" button  
**Type:** Centered modal  
**Actions:**
- Primary: "Create Checkpoint"
- Secondary: "Cancel"  
**Content:**
- Name input
- Location (GPS coordinates or map picker)
- Radius (meters)
- Branch selection
- Generate QR code preview
**Validations:**
- Required: name, location
- Radius must be positive number

### 3.2 Edit Checkpoint Form
**File:** Similar to Create Checkpoint  
**Trigger:** "Edit" from checkpoint row  
**Type:** Centered modal  
**Actions:**
- Primary: "Save Changes"
- Secondary: "Cancel"  
**Content:** Same as create but pre-filled  
**Validations:** Same as create

### 3.3 Delete Checkpoint Confirmation
**File:** `src/pages/Checkpoints.jsx`  
**Trigger:** "Delete" from checkpoint row menu  
**Type:** Centered dialog  
**Actions:**
- Primary: "Delete [Checkpoint Name]" (destructive-danger)
- Secondary: "Cancel"  
**Message:** "Delete [Checkpoint Name]? This cannot be undone. Any active assignments using this checkpoint will be affected."  
**Validations:** Confirm action

### 3.4 View Checkpoint QR
**File:** `src/pages/Checkpoints.jsx` or assignment row  
**Trigger:** "View QR" button  
**Type:** Centered modal  
**Actions:**
- Secondary: × close, download, print  
**Content:**
- Large QR code
- Checkpoint name
- Download/print buttons

---

## 4. Guard App (Mobile)

### 4.1 Incident Report Sheet
**File:** `src/components/guard/IncidentSheet.jsx`  
**Trigger:** "Report incident" button from guard dashboard or scan page  
**Type:** Bottom sheet (mobile), centered modal (desktop)  
**Actions:**
- Primary: "Submit Report"
- Secondary: "Cancel" or swipe down (mobile)  
**Content:**
- Checkpoint selection dropdown
- Incident description textarea
- Photo upload (up to 10 images)
- Severity selection
**Validations:**
- Required: checkpoint, description

### 4.2 History Sheet
**File:** `src/components/guard/HistorySheet.jsx`  
**Trigger:** "History" button from guard dashboard or scan page  
**Type:** Bottom sheet (mobile), centered modal (desktop)  
**Actions:**
- Secondary: × close or swipe down  
**Content:**
- List of recent scans
- Each scan shows: time, checkpoint, status
**Scroll:** Scan list scrolls

### 4.3 SOS Alert Confirmation
**File:** `src/pages/ScanQR.jsx` (press-and-hold SOS button)  
**Trigger:** Hold SOS button for 2 seconds  
**Type:** Full-screen overlay or alert  
**Actions:**
- Automatic trigger after hold duration
- Shows confirmation after sent  
**Content:**
- Progress indicator during hold
- Confirmation message: "SOS ALERT SENT"
- Vibration feedback
**Note:** No dismissal needed, auto-closes

---

## 5. Navigation & Layout

### 5.1 Mobile Navigation Drawer
**File:** `src/components/layout/Layout.jsx`  
**Trigger:** Hamburger menu button (mobile only)  
**Type:** Slide-in drawer from left  
**Actions:**
- Secondary: × close, tap backdrop, Escape key, or navigate  
**Content:**
- Full sidebar navigation
- Profile button
- Settings button
**Scroll:** Navigation list scrolls if needed  
**Note:** Auto-closes on navigation or desktop resize

### 5.2 User Profile Menu Dropdown
**File:** `src/components/UserMenu.jsx`  
**Trigger:** Click user avatar/name  
**Type:** Dropdown menu  
**Actions:**
- Navigate to Profile
- Navigate to Change Password
- Logout  
**Content:** Menu items list  
**Note:** Closes on selection or click outside

---

## 6. Profile & Settings

### 6.1 Edit Profile Panel
**File:** `src/components/UserMenu.jsx` or separate  
**Trigger:** "Profile" from user menu  
**Type:** Slide-in panel (desktop) or full-screen (mobile)  
**Actions:**
- Primary: "Save Changes"
- Secondary: "Cancel"  
**Content:**
- Name input
- Email input
- Phone input
- Avatar upload
**Validations:**
- Required: name
- Email format

### 6.2 Change Password Panel
**File:** `src/components/UserMenu.jsx` or separate  
**Trigger:** "Change Password" from user menu  
**Type:** Slide-in panel (desktop) or full-screen (mobile)  
**Actions:**
- Primary: "Update Password"
- Secondary: "Cancel"  
**Content:**
- Current password
- New password
- Confirm new password
**Validations:**
- All fields required
- New password strength
- Passwords match

---

## 7. Browser Dialogs to Replace

### 7.1 Unsaved Changes Warning
**Current:** `window.confirm("You have unsaved changes. Discard?")`  
**Replace with:** Custom modal with:
- Message: "Discard unsaved changes?"
- Primary: "Discard" (destructive)
- Secondary: "Keep Editing"

### 7.2 Delete Confirmations
**Current:** `window.confirm("Delete [item]?")`  
**Replace with:** Custom modal with:
- Specific message: "Delete [Guard Name]/[Checkpoint Name]/[Assignment]?"
- Impact description
- Primary: "Delete [Name]" (destructive-danger)
- Secondary: "Cancel"

### 7.3 Network Error Alerts
**Current:** `alert("Network error")`  
**Replace with:** Toast notifications (not modal) or error state within modal

---

## Modal Component Requirements

### Core Features
- ✅ Full-screen overlay above header and sidebar (z-index > 50)
- ✅ Desktop: centered, max 90vh height, responsive width
- ✅ Mobile: full-screen or bottom sheet depending on content type
- ✅ Fixed header (title + close) and footer (action buttons)
- ✅ Scrollable middle content area only
- ✅ Prevents page scroll behind modal (body scroll lock)
- ✅ Single scrollbar (modal content, not page)

### Interaction
- ✅ Close via: × button, Escape key, backdrop click
- ✅ Warn on close if unsaved changes
- ✅ Focus trap: Tab stays within modal
- ✅ Return focus to trigger button on close
- ✅ Disable submit button while saving (prevent double-submit)
- ✅ Show errors inside modal, preserve form state

### Accessibility
- ✅ role="dialog"
- ✅ aria-modal="true"
- ✅ aria-labelledby (title)
- ✅ aria-describedby (content)
- ✅ Keyboard navigation
- ✅ Screen reader announcements

### Visual
- ✅ Works in light and dark mode
- ✅ Above phone keyboard (iOS viewport fix)
- ✅ Smooth enter/exit animations
- ✅ Backdrop blur/dim
- ✅ Responsive padding and spacing

### Variants
- **Modal**: Centered, max-width, desktop size
- **Panel**: Slide-in from right (desktop) or full-screen (mobile)
- **Sheet**: Bottom sheet (mobile) or modal (desktop)
- **Dialog**: Small centered confirmation dialog

---

## Implementation Plan

### Phase 1: Build Shared Modal Component
- Create `src/components/ui/Modal.jsx`
- Implement all core features
- Support all variants (modal, panel, sheet, dialog)
- Add unsaved changes guard
- Test keyboard navigation and focus management

### Phase 2: Migrate Existing Modals (Priority Order)
1. Assignment modals (Create, Edit, Cancel, Reassign, QR, Slots)
2. Guard modals (Create, Edit, Delete, Reset PIN)
3. Checkpoint modals (Create, Edit, Delete, View QR)
4. Guard app sheets (Incident, History)
5. Profile & Settings panels
6. Navigation drawer (keep as-is, different pattern)

### Phase 3: Screenshots & Testing
- Capture screenshots of each modal on desktop and mobile
- Test all interactions (open, close, submit, error states)
- Test with keyboard only
- Test with screen reader
- Test on iOS (keyboard viewport)

---

## Total Count

**Modals/Panels:** 20+  
**Dialogs/Confirmations:** 8+  
**Sheets:** 2  
**Dropdowns:** 1 (user menu)  
**Drawers:** 1 (mobile navigation)  

**Total:** ~32 pop-up interfaces
