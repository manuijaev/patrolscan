# Modal System Implementation Plan — Step 2

**Branch:** `feature/unified-modal-system`  
**Status:** ✅ Modal component built, ready to migrate

---

## Completed: Core Modal Component

✅ Created `src/components/ui/Modal.jsx` with:
- 4 variants: modal, panel, sheet, dialog
- Fixed header & footer, scrollable content
- Close via ×, Escape, backdrop click
- Unsaved changes warning (via browser confirm for now)
- Focus trap & return focus
- Prevents page scroll (body scroll lock)
- Smooth animations (fade, scale, slide)
- Accessible (ARIA, keyboard nav)
- Light/dark mode support
- Mobile bottom sheet with swipe-down gesture
- Responsive sizing (sm, md, lg, xl, full)

✅ Added CSS animations to `src/index.css`

---

## Migration Priority Order

### Phase 1: Assignment Management (High Priority)
1. **Cancel Assignment Dialog** — `AssignmentCard.jsx`
2. **Reassign Dialog** — `AssignmentCard.jsx`
3. **Slot Details Modal** — `AssignmentRow.jsx`
4. **QR Codes Modal** — `AssignmentRow.jsx`
5. **Create Assignment Modal** — `CreateAssignmentModal.jsx` (full rewrite)
6. **Edit Assignment Panel** — `EditAssignmentPanel.jsx` (convert to panel variant)

### Phase 2: Guard App Sheets (High Priority)
7. **Incident Report Sheet** — `IncidentSheet.jsx`
8. **History Sheet** — `HistorySheet.jsx`

### Phase 3: Guard & Checkpoint Management
9. **Delete Guard Confirmation** — Guards.jsx
10. **Reset PIN Dialog** — Guards.jsx
11. **Delete Checkpoint Confirmation** — Checkpoints.jsx
12. **Create/Edit Guard Form** — New modal
13. **Create/Edit Checkpoint Form** — New modal

### Phase 4: Profile & Settings
14. **Change Password** — Replace existing panel
15. **Edit Profile** — Replace existing panel

---

## Migration Checklist (Per Modal)

For each modal being migrated:

### 1. Replace Implementation
- [ ] Import Modal component
- [ ] Replace custom overlay/backdrop with Modal
- [ ] Move title to `title` prop
- [ ] Move content to `children`
- [ ] Convert buttons to `primaryAction` and `secondaryAction`
- [ ] Set correct `variant` (modal/panel/sheet/dialog)
- [ ] Set appropriate `size`
- [ ] Add `hasUnsavedChanges` if applicable
- [ ] Remove custom CSS for overlay, backdrop, animations

### 2. Update State Management
- [ ] Keep `isOpen` state
- [ ] Remove animation state (handled by Modal)
- [ ] Remove manual focus management (handled by Modal)

### 3. Test Interactions
- [ ] Open modal
- [ ] Close via × button
- [ ] Close via Escape key
- [ ] Close via backdrop click
- [ ] Unsaved changes warning (if applicable)
- [ ] Form submission
- [ ] Error display
- [ ] Loading state

### 4. Test Responsiveness
- [ ] Desktop: centered, correct max-width
- [ ] Mobile: appropriate variant (full-screen, sheet, etc.)
- [ ] Tablet: works at breakpoint
- [ ] Content scrolls, header/footer fixed
- [ ] Single scrollbar only

### 5. Test Accessibility
- [ ] Tab navigation stays within modal
- [ ] Escape closes modal
- [ ] Focus returns to trigger button
- [ ] Screen reader announces modal
- [ ] All buttons are keyboard accessible

### 6. Screenshot
- [ ] Desktop light mode
- [ ] Desktop dark mode
- [ ] Mobile light mode
- [ ] Mobile dark mode

---

## Detailed Migration Examples

### Example 1: Cancel Assignment Dialog

**BEFORE** (`AssignmentCard.jsx`):
```jsx
{showCancelDialog && (
  <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
    <div className="bg-[color:var(--panel)] rounded-lg p-6 max-w-md w-full">
      <h3 className="text-lg font-semibold mb-4">
        Cancel {assignment.guardName}'s assignment?
      </h3>
      <textarea
        value={cancelReason}
        onChange={(e) => setCancelReason(e.target.value)}
        placeholder="Reason (optional)"
        className="w-full p-2 border rounded mb-4"
      />
      <div className="flex gap-2 justify-end">
        <button onClick={() => setShowCancelDialog(false)}>Cancel</button>
        <button onClick={handleCancelSubmit} className="bg-red-600 text-white">
          Cancel Assignment
        </button>
      </div>
    </div>
  </div>
)}
```

**AFTER**:
```jsx
<Modal
  isOpen={showCancelDialog}
  onClose={() => setShowCancelDialog(false)}
  title={`Cancel ${assignment.guardName}'s assignment?`}
  variant="dialog"
  size="sm"
  primaryAction={{
    label: `Cancel ${assignment.guardName}'s assignment`,
    onClick: handleCancelSubmit,
    variant: 'danger',
    loading: cancelling
  }}
  secondaryAction={{
    label: 'Keep Assignment',
    onClick: () => setShowCancelDialog(false)
  }}
>
  <div className="space-y-4">
    <p className="text-sm text-zinc-600 dark:text-zinc-400">
      This assignment at {assignment.checkpointName} will be cancelled immediately. 
      The guard will no longer have access to this patrol.
    </p>
    <textarea
      value={cancelReason}
      onChange={(e) => setCancelReason(e.target.value)}
      placeholder="Reason (optional)"
      className="w-full p-3 border border-zinc-300 dark:border-zinc-700 rounded-lg bg-white dark:bg-zinc-800"
      rows={3}
    />
  </div>
</Modal>
```

**Key Changes:**
- Remove all layout/overlay code
- Use `variant="dialog"` for small confirmation
- Primary action is destructive, includes guard name
- Secondary action says "Keep Assignment" not "Cancel"
- Added explanatory text about impact

### Example 2: Slot Details Modal

**Requirements:**
- Summary at top: "3 done · 1 missed" (fixed header)
- Timeline scrolls
- Auto-scroll to current slot on open
- Grammar: "1 checkpoint" not "1 checkpoints"

**Implementation:**
```jsx
<Modal
  isOpen={showRoundsModal}
  onClose={() => setShowRoundsModal(false)}
  title="Slot Details"
  variant="modal"
  size="lg"
>
  {/* Summary - appears below title, before scrollable content */}
  <div className="pb-4 border-b border-zinc-200 dark:border-zinc-800 -mt-4 mb-4">
    <p className="text-sm text-zinc-600 dark:text-zinc-400">
      {doneSlots} done · {missedSlots} missed
    </p>
  </div>

  {/* Scrollable timeline */}
  <div className="space-y-4">
    {rounds.map((round, idx) => (
      <div
        key={round.id}
        ref={round.status === 'in_progress' ? currentSlotRef : null}
        className={`
          p-4 rounded-lg border
          ${round.status === 'in_progress' 
            ? 'border-red-500 bg-red-50 dark:bg-red-950/20' 
            : 'border-zinc-200 dark:border-zinc-800'
          }
        `}
      >
        <div className="flex items-center justify-between mb-2">
          <span className="font-medium">Slot {round.slotNumber}</span>
          <StatusBadge status={round.status} />
        </div>
        <p className="text-sm text-zinc-600 dark:text-zinc-400 mb-3">
          {formatTime(round.startsAt)} – {formatTime(round.endsAt)}
        </p>
        <div className="space-y-2">
          {round.checkpoints.map(cp => (
            <div key={cp.id} className="flex items-center gap-2 text-sm">
              <div className={`w-5 h-5 rounded-full ${
                cp.scanned ? 'bg-green-500' : 'bg-zinc-300 dark:bg-zinc-700'
              }`} />
              <span>{cp.name}</span>
              {cp.scannedAt && (
                <span className="text-zinc-500 ml-auto">
                  {formatTime(cp.scannedAt)}
                </span>
              )}
            </div>
          ))}
        </div>
        <p className="text-xs text-zinc-500 mt-2">
          {pluralize(round.checkpoints.length, 'checkpoint')}
        </p>
      </div>
    ))}
  </div>
</Modal>

// Helper function
function pluralize(count, word) {
  return `${count} ${word}${count === 1 ? '' : 's'}`
}

// Auto-scroll to current slot
useEffect(() => {
  if (showRoundsModal && currentSlotRef.current) {
    // Wait for modal animation to complete
    setTimeout(() => {
      currentSlotRef.current?.scrollIntoView({ 
        behavior: 'smooth', 
        block: 'center' 
      })
    }, 300)
  }
}, [showRoundsModal])
```

### Example 3: Incident Report Sheet

**Requirements:**
- Bottom sheet on mobile
- Modal on desktop
- Photo upload
- Checkpoint dropdown

**Implementation:**
```jsx
<Modal
  isOpen={isOpen}
  onClose={onClose}
  title="Report Incident"
  variant="sheet"
  size="md"
  hasUnsavedChanges={comment.trim() !== '' || images.length > 0}
  primaryAction={{
    label: 'Submit Report',
    onClick: handleSubmit,
    loading: submitting,
    disabled: !checkpointId || !comment.trim()
  }}
  secondaryAction={{
    label: 'Cancel',
    onClick: onClose
  }}
  allowSwipeDown={true}
>
  <div className="space-y-4">
    {/* Checkpoint selection */}
    <div>
      <label className="block text-sm font-medium mb-2">
        Checkpoint
      </label>
      <select
        value={checkpointId}
        onChange={(e) => setCheckpointId(e.target.value)}
        className="w-full p-3 border border-zinc-300 dark:border-zinc-700 rounded-lg"
      >
        <option value="">Select checkpoint</option>
        {checkpoints.map(cp => (
          <option key={cp.id} value={cp.id}>{cp.name}</option>
        ))}
      </select>
    </div>

    {/* Description */}
    <div>
      <label className="block text-sm font-medium mb-2">
        Description
      </label>
      <textarea
        value={comment}
        onChange={(e) => setComment(e.target.value)}
        placeholder="What happened?"
        className="w-full p-3 border border-zinc-300 dark:border-zinc-700 rounded-lg"
        rows={4}
      />
    </div>

    {/* Photo upload */}
    <div>
      <label className="block text-sm font-medium mb-2">
        Photos (optional, max 10)
      </label>
      <input
        type="file"
        accept="image/*"
        multiple
        onChange={handleImageUpload}
        className="hidden"
        id="incident-photos"
      />
      <label
        htmlFor="incident-photos"
        className="block w-full p-4 border-2 border-dashed border-zinc-300 dark:border-zinc-700 rounded-lg text-center cursor-pointer hover:border-red-500 transition"
      >
        📷 Add Photos
      </label>
      {images.length > 0 && (
        <div className="mt-2 grid grid-cols-3 gap-2">
          {images.map((img, idx) => (
            <div key={idx} className="relative aspect-square">
              <img src={img} className="w-full h-full object-cover rounded" />
              <button
                onClick={() => removeImage(idx)}
                className="absolute top-1 right-1 bg-red-600 text-white rounded-full w-6 h-6"
              >
                ×
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  </div>
</Modal>
```

---

## Unsaved Changes Warning Upgrade

The current implementation uses `window.confirm()`. We'll create a custom confirmation dialog:

### Create `src/components/ui/ConfirmDialog.jsx`:
```jsx
import Modal from './Modal'

export default function ConfirmDialog({
  isOpen,
  onClose,
  onConfirm,
  title = 'Discard unsaved changes?',
  message = 'Your changes will be lost.',
  confirmLabel = 'Discard',
  cancelLabel = 'Keep Editing',
  variant = 'danger'
}) {
  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={title}
      variant="dialog"
      size="sm"
      primaryAction={{
        label: confirmLabel,
        onClick: onConfirm,
        variant
      }}
      secondaryAction={{
        label: cancelLabel,
        onClick: onClose
      }}
    >
      <p className="text-sm text-zinc-600 dark:text-zinc-400">
        {message}
      </p>
    </Modal>
  )
}
```

### Update Modal.jsx to use custom confirm:
```jsx
// Add state for confirm dialog
const [showConfirmClose, setShowConfirmClose] = useState(false)

function handleClose() {
  if (hasUnsavedChanges) {
    setShowConfirmClose(true)
    return
  }
  setIsExiting(true)
  setTimeout(() => {
    setIsExiting(false)
    onClose?.()
  }, 220)
}

function confirmClose() {
  setShowConfirmClose(false)
  setIsExiting(true)
  setTimeout(() => {
    setIsExiting(false)
    onClose?.()
  }, 220)
}

// Render confirm dialog
{showConfirmClose && (
  <ConfirmDialog
    isOpen={showConfirmClose}
    onClose={() => setShowConfirmClose(false)}
    onConfirm={confirmClose}
  />
)}
```

---

## Testing Protocol

### For Each Migrated Modal

**Desktop Tests:**
1. Open modal from trigger button
2. Modal appears centered, correct size
3. Content fits, scrolls if needed
4. Header and footer stay fixed
5. Close via × button
6. Close via Escape key
7. Close via backdrop click
8. Focus trapped inside modal
9. Tab navigation works
10. Submit form (if applicable)
11. Show errors inline
12. Loading state works
13. Dark mode looks correct

**Mobile Tests:**
1. Open modal/sheet
2. Appropriate variant (full-screen or bottom sheet)
3. Sheet has drag handle, swipes down to close
4. Content scrolls smoothly
5. Keyboard doesn't break layout (iOS)
6. Close gestures work
7. Everything reachable with thumb
8. Dark mode looks correct

**Accessibility Tests:**
1. Navigate with keyboard only
2. Close with Escape
3. Focus returns to trigger
4. Screen reader announces modal
5. Screen reader reads all content
6. All buttons accessible via keyboard

**Screenshot Checklist:**
- [ ] Desktop light mode
- [ ] Desktop dark mode
- [ ] Mobile (phone) light mode
- [ ] Mobile (phone) dark mode

---

## Implementation Schedule

### Day 1: Assignment Modals
- Migrate Cancel, Reassign, Slot Details, QR Codes
- Test all interactions
- Capture screenshots

### Day 2: Guard App Sheets
- Migrate Incident Report, History
- Test on real mobile device
- Capture screenshots

### Day 3: Guard/Checkpoint Management
- Create new forms for Guards and Checkpoints
- Migrate delete confirmations
- Test all CRUD operations
- Capture screenshots

### Day 4: Profile & Settings + Polish
- Migrate Profile and Password panels
- Upgrade unsaved changes to custom dialog
- Final testing pass
- Collect all screenshots

### Day 5: Review & Deploy
- Present all screenshots to user
- Address feedback
- Deploy to production

---

## Deliverables

For user review (before deploy):
1. **Screenshot Gallery** — All 32 modals in desktop + mobile, light + dark = 128 screenshots
2. **Demo Video** — Screencast showing:
   - Creating assignment
   - Viewing slot details (auto-scroll, grammar)
   - Cancelling with unsaved changes warning
   - Reporting incident on mobile (swipe down)
   - Keyboard navigation
3. **Accessibility Report** — Keyboard and screen reader test results
4. **Migration Status** — Checklist of all completed migrations

---

## Next Steps

1. Create new branch: `git checkout -b feature/unified-modal-system`
2. Start with high-priority: Cancel Assignment Dialog
3. Migrate one modal at a time, test thoroughly
4. Take screenshots after each migration
5. Present to user after Phase 1 complete

Ready to start migration? 🚀
