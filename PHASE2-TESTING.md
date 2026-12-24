# PHASE 2: Profile System - Testing Guide

## ✅ What Was Implemented

### Backend
- Added `phone` and `avatar` (TEXT for base64) fields to Admin model
- Created profile controller with:
  - `GET /api/profile/me` - Get current user profile
  - `PUT /api/profile/me` - Update profile (name, phone, avatar)
  - `POST /api/profile/change-password` - Change password
- Updated auth controller to include phone and avatar in sanitized user data
- Updated admin controller to accept `name` on invite acceptance

### Frontend
- **UserMenu Component**: Dropdown menu in sidebar footer with:
  - User info header (name, email, role badge)
  - My profile option
  - Change password option
  - Divider + Logout
- **MyProfilePanel**: Side panel for editing profile
  - Upload/preview/remove avatar (JPG/PNG, max 2MB, base64)
  - Edit full name and phone
  - Read-only email and role
  - Save/Cancel with loading states
- **ChangePasswordPanel**: Side panel for password change
  - Current password, new password, confirm password
  - Show/hide password toggles
  - Validation (8+ characters, passwords match)
- **Sidebar Integration**: 
  - UserMenu replaces old logout button
  - Avatar displays in user button when available
  - Listens for 'profile:updated' event to refresh
- **Layout Integration**: State management for opening/closing panels

---

## 🧪 Manual Testing Steps

### Prerequisites
1. Backend server running: `cd patrol-backend && npm start`
2. Frontend running: `npm run dev`
3. Database seeded with super-admin account

### Test 1: Invite Acceptance with Full Name
1. As super-admin, invite a new admin at `/guards` (Staff page)
2. Copy the invite link from the email or console
3. Open invite link in incognito/private window
4. **Verify**: Form asks for "Full Name" (not just email)
5. Enter full name (e.g., "Jane Smith") and password (8+ chars)
6. Click "Accept Invite"
7. **Verify**: Redirected to login
8. Login with the new credentials
9. **Verify**: Sidebar shows "Jane Smith" (not "User" or "??")

### Test 2: User Menu Display
1. Login as any user
2. Look at sidebar footer
3. **Verify**: 
   - Shows avatar with initials (or photo if uploaded)
   - Shows full name (or email if no name)
   - Shows correct role badge
   - Shows chevron icon (up arrow)
4. **Verify no scrollbar** on sidebar navigation

### Test 3: User Menu Interaction
1. Click the user section in sidebar footer
2. **Verify**: Menu opens above the user section with:
   - Header: name, email, role badge
   - "My profile" option with user icon
   - "Change password" option with key icon
   - Divider line
   - "Log out" in red/danger color
3. Click outside menu
4. **Verify**: Menu closes
5. Open menu again, press Escape key
6. **Verify**: Menu closes and focus returns to button

### Test 4: My Profile Panel
1. Open user menu → click "My profile"
2. **Verify**: Side panel slides in from right
3. **Verify**: Shows:
   - Current avatar or initials circle
   - Camera button on avatar
   - "JPG or PNG, max 2MB" note
   - Full name field (editable, pre-filled)
   - Phone field (editable, optional)
   - Email field (read-only, grayed out)
   - Role field (read-only, grayed out)
   - Cancel and Save buttons
4. Click backdrop or X button
5. **Verify**: Panel closes

### Test 5: Upload Avatar
1. Open "My profile"
2. Click camera button on avatar
3. Select a valid JPG/PNG image (< 2MB)
4. **Verify**: Image preview appears immediately
5. **Verify**: "Remove photo" button appears
6. Click "Save"
7. **Verify**: Success toast appears
8. **Verify**: Sidebar avatar updates immediately (without page reload)
9. **Verify**: Avatar persists after logout/login

### Test 6: Avatar Validation
1. Open "My profile"
2. Try uploading a file > 2MB
3. **Verify**: Error toast: "Image must be less than 2MB"
4. Try uploading a non-image file (PDF, TXT, etc.)
5. **Verify**: Error toast: "Please select an image file"

### Test 7: Update Name and Phone
1. Open "My profile"
2. Change name to "Updated Name"
3. Add phone: "+1 (555) 123-4567"
4. Click "Save"
5. **Verify**: Success toast appears
6. **Verify**: Sidebar updates to "Updated Name" immediately
7. **Verify**: Menu header shows updated name
8. Reload page
9. **Verify**: Changes persist

### Test 8: Profile Validation
1. Open "My profile"
2. Clear the name field (make it empty)
3. Click "Save"
4. **Verify**: Error toast: "Name is required"
5. **Verify**: Save button disabled when name is empty

### Test 9: Change Password Panel
1. Open user menu → click "Change password"
2. **Verify**: Side panel opens with:
   - Current password field with show/hide button
   - New password field with show/hide button
   - Confirm password field with show/hide button
   - Password requirements box
   - Cancel and "Change Password" buttons

### Test 10: Change Password Success
1. Enter current password correctly
2. Enter new password (8+ characters)
3. Confirm new password (matching)
4. Click "Change Password"
5. **Verify**: Success toast appears
6. **Verify**: Panel closes
7. **Verify**: Form clears
8. Logout and login with NEW password
9. **Verify**: Login succeeds

### Test 11: Change Password Validation
1. Open "Change password"
2. Enter new password < 8 characters
3. **Verify**: Red error message below field
4. Enter new password (8+ chars)
5. Enter different confirm password
6. **Verify**: Red error message: "Passwords do not match"
7. **Verify**: Save button disabled when validation fails

### Test 12: Wrong Current Password
1. Open "Change password"
2. Enter WRONG current password
3. Enter valid new password and confirm
4. Click "Change Password"
5. **Verify**: Error toast from server (e.g., "Current password is incorrect")

### Test 13: Mobile Responsiveness
1. Open mobile menu (hamburger icon)
2. Click user section
3. **Verify**: User menu opens
4. Click "My profile"
5. **Verify**: 
   - Mobile sidebar closes
   - Profile panel opens full-screen
   - All fields visible and usable
6. Close panel
7. Open mobile menu again
8. Click "Change password"
9. **Verify**: Password panel works on mobile

### Test 14: Light/Dark Mode
1. Toggle between light and dark mode
2. **Verify**: UserMenu colors use theme variables
3. **Verify**: Profile panels use theme colors
4. **Verify**: All text readable in both modes

### Test 15: Logout from Menu
1. Open user menu
2. Click "Log out"
3. **Verify**: Logged out and redirected to login

### Test 16: Security Test
1. Open browser dev tools → Network tab
2. Update profile with new name
3. **Verify**: Request to `PUT /api/profile/me` includes Authorization header
4. **Verify**: Response doesn't expose sensitive data
5. Try to send request with modified `role` or `email` in body
6. **Verify**: Server ignores role/email changes (not updated)

### Test 17: Multiple Users
1. Login as super-admin, upload avatar A
2. Logout
3. Login as different admin, upload avatar B
4. **Verify**: Each user sees their own avatar
5. **Verify**: Changes don't affect other users

---

## 🐛 Known Issues to Check

- [ ] Scrollbar still visible on sidebar nav (should be hidden)
- [ ] Avatar not updating in sidebar after save (check event listener)
- [ ] User menu not closing on route change
- [ ] Profile panel not closing after successful save
- [ ] Password change not requiring current password
- [ ] Large images (>2MB) causing errors
- [ ] Name field showing "User" or "??" instead of actual name

---

## 📱 Browser/Device Testing

Test on:
- [ ] Chrome/Edge (desktop) - 1366x768
- [ ] Firefox (desktop)
- [ ] Safari (desktop)
- [ ] Chrome (mobile) - 390x844
- [ ] Safari (iOS)
- [ ] Chrome (Android)

---

## ✅ Success Criteria

All tests pass and:
1. No scrollbar on sidebar navigation
2. Sidebar fits at 1366x768 without scrolling
3. Avatar uploads work and display correctly
4. Profile updates immediately in sidebar without reload
5. Password change works with validation
6. All panels work on mobile
7. Light/dark mode works correctly
8. No console errors
9. Security enforced (can't change role/email)
10. Changes persist across sessions
