# Admin Staff & Guards Enhancement

**Date**: December 29, 2026  
**Status**: ✅ COMPLETED

---

## Changes Implemented

### 1. ✅ Save & Resend Invite for Pending Accounts

**Location**: `src/pages/Guards.jsx` - `AdminTeamManager` component

**What Changed**:
- When editing a **pending** staff account (invite not yet accepted), the Save button now reads **"Save & Resend Invite"**
- When editing an **active** staff account, the button remains **"Save"**
- Automatically resends the invitation email when updating pending account details

**Implementation**:

```javascript
async function handleUpdate(adminId, isPending = false) {
  // ... existing validation ...
  
  await api.put(`/admins/${adminId}`, {
    email: editEmail.trim(),
    role: editRole,
    isActive: editActive,
  })
  
  // If account is pending, also resend the invite
  if (isPending) {
    try {
      await api.post('/admins', { email: editEmail.trim(), role: editRole })
      toast.success('Account updated and invite resent')
    } catch (inviteErr) {
      toast.success('Account updated (invite not resent)')
    }
  } else {
    toast.success('Account updated')
  }
  
  // ... rest of function ...
}
```

**Button UI**:
```jsx
<button
  onClick={() => handleUpdate(admin.id, isPending)}
  disabled={isBusy || !editEmail.trim()}
  className="flex-1 py-2 rounded bg-[color:var(--accent)] text-white hover:bg-[color:var(--accent-strong)] transition font-medium disabled:opacity-50"
>
  {isPending ? 'Save & Resend Invite' : 'Save'}
</button>
```

---

### 2. ✅ Guards Tab Added to Admin View

**Location**: `src/pages/Guards.jsx` - New `AdminGuardsWithTabs` component

**What Changed**:
- Admins and Super Admins now see **two tabs**: "Staff" and "Guards"
- **Staff tab**: Shows the existing AdminTeamManager (supervisors and admins hierarchy)
- **Guards tab**: Shows the same guard management interface that supervisors have
- Supervisors continue to see only the guards interface (no tabs)

**Implementation**:

```javascript
function AdminGuardsWithTabs() {
  const [activeTab, setActiveTab] = useState('staff')
  
  return (
    <div className="space-y-6">
      {/* Tab Navigation */}
      <div className="border-b border-gray-200 dark:border-gray-700">
        <nav className="-mb-px flex space-x-8" aria-label="Tabs">
          <button
            onClick={() => setActiveTab('staff')}
            className={`... ${activeTab === 'staff' ? 'active-styles' : 'inactive-styles'}`}
          >
            Staff
          </button>
          <button
            onClick={() => setActiveTab('guards')}
            className={`... ${activeTab === 'guards' ? 'active-styles' : 'inactive-styles'}`}
          >
            Guards
          </button>
        </nav>
      </div>

      {/* Tab Content */}
      <div>
        {activeTab === 'staff' && <AdminTeamManager />}
        {activeTab === 'guards' && <SupervisorGuardManager />}
      </div>
    </div>
  )
}

export default function Guards() {
  const user = getUser()
  
  // Supervisors see only the guard manager
  if (user?.role === 'supervisor') {
    return <SupervisorGuardManager />
  }
  
  // Admins and super-admins see tabbed interface
  return <AdminGuardsWithTabs />
}
```

---

## User Experience

### For Supervisors:
- **No change** - still see only the Guards page as before
- Can create, edit, delete, and assign guards
- Can view guard status and assignments

### For Admins & Super Admins:

#### Staff Tab (Default)
- Manage supervisors and admins
- Send invites to new staff members
- Edit staff details:
  - For **pending** accounts: "Save & Resend Invite" button
  - For **active** accounts: "Save" button
- Deactivate/reactivate staff accounts
- View hierarchical staff structure

#### Guards Tab (New)
- **Full guard management capabilities** (same as supervisors):
  - View all guards across all supervisors
  - Create new guards with PIN
  - Edit guard details (name, PIN)
  - Delete guards
  - Assign guards to patrols
  - Filter guards by status (All, On duty, Available, Inactive)
  - Search guards by name
  - View guard statistics and patrol completion

---

## Benefits

### 1. Improved Workflow for Pending Invites
- **Before**: Had to manually click "Resend" after updating email/role
- **After**: One-click to update and resend invite simultaneously
- Clear indication of what will happen ("Save & Resend Invite")

### 2. Admin Oversight and Control
- **Before**: Admins couldn't directly view or manage guards
- **After**: Admins can now:
  - See all guards across all supervisors
  - Quickly create guards when supervisors are unavailable
  - Troubleshoot guard issues directly
  - Assign guards to patrols if needed
  - Monitor guard activity and status

### 3. Maintains Role Separation
- Supervisors still only see guards (no staff management)
- Admins see both staff and guards in separate tabs
- Super admins have full visibility and control
- No confusion about permissions

---

## Files Modified

1. **`src/pages/Guards.jsx`**
   - Updated `handleUpdate()` to accept `isPending` parameter
   - Modified to resend invite when updating pending accounts
   - Changed Save button text based on pending status
   - Created new `AdminGuardsWithTabs()` component with tab navigation
   - Updated main `Guards()` export to show tabs for admins

---

## Testing Checklist

### Test 1: Pending Invite Update & Resend
- [ ] Login as Admin or Super Admin
- [ ] Go to Guards page → Staff tab
- [ ] Send invite to new supervisor
- [ ] Click Edit on the pending account
- [ ] Verify button says "Save & Resend Invite"
- [ ] Change email or role
- [ ] Click "Save & Resend Invite"
- [ ] Verify success message: "Account updated and invite resent"
- [ ] Check that new invite email was sent

### Test 2: Active Account Update (No Resend)
- [ ] Login as Admin or Super Admin
- [ ] Go to Guards page → Staff tab
- [ ] Find an active (accepted) account
- [ ] Click Edit
- [ ] Verify button says "Save" (not "Save & Resend Invite")
- [ ] Update details
- [ ] Click "Save"
- [ ] Verify success message: "Account updated"
- [ ] No invite email should be sent

### Test 3: Admin Guards Tab
- [ ] Login as Admin or Super Admin
- [ ] Go to Guards page
- [ ] Verify two tabs visible: "Staff" and "Guards"
- [ ] Verify "Staff" tab is active by default
- [ ] Click "Guards" tab
- [ ] Verify guards list loads correctly
- [ ] Test creating a new guard
- [ ] Test editing an existing guard
- [ ] Test assigning a guard to patrol
- [ ] Test filtering guards (All, On duty, Available, Inactive)
- [ ] Test searching guards by name
- [ ] Switch back to "Staff" tab
- [ ] Verify staff list still works correctly

### Test 4: Supervisor View (Unchanged)
- [ ] Login as Supervisor
- [ ] Go to Guards page
- [ ] Verify NO tabs are shown
- [ ] Verify only guards interface is visible
- [ ] Verify all guard functions work as before

### Test 5: Tab Styling & Responsiveness
- [ ] Check tabs on desktop - proper spacing and alignment
- [ ] Check tabs on tablet - still accessible
- [ ] Check tabs on mobile - tabs don't overflow
- [ ] Verify active tab has red underline
- [ ] Verify inactive tabs have gray text
- [ ] Verify hover states work correctly

---

## Edge Cases Handled

### Invite Resend Failure
- If invite resend fails but account update succeeds:
  - Shows: "Account updated (invite not resent)"
  - User can manually click "Resend" button after edit

### Invite Resend Success
- If both account update and invite resend succeed:
  - Shows: "Account updated and invite resent"
  - User is redirected back to list view

### Tab State Preservation
- Tab state does NOT persist on page refresh (defaults to Staff tab)
- This is intentional - Staff tab is the primary view for admins

---

## Future Enhancements (Optional)

### Potential Improvements:
1. **Tab State Persistence**: Store active tab in localStorage
2. **Deep Linking**: Support URL parameters like `/guards?tab=guards`
3. **Guard Count Badge**: Show guard count in Guards tab label
4. **Keyboard Navigation**: Add keyboard shortcuts for tab switching
5. **Bulk Actions**: Select multiple guards for bulk operations

---

## Related Documentation

- `GUARDS-SYSTEM-DOCUMENTATION.md` - Guards system overview
- `ROLES-AND-PERMISSIONS-SYSTEM.md` - Role-based access control
- `src/pages/Guards.jsx` - Guards page implementation

---

**Prepared by**: Kiro AI Assistant  
**Date**: December 29, 2026  
**Status**: READY FOR TESTING
