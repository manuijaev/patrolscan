# 🚀 START TESTING PHASE 2

## Quick Start

### 1. Start Backend
```bash
cd patrol-backend
npm start
```
**Wait for**: "Server running on port 3001" and "Database synced"

### 2. Start Frontend
```bash
# In a new terminal, from project root
npm run dev
```
**Wait for**: "Local: http://localhost:5173"

### 3. Open Browser
Navigate to: `http://localhost:5173`

---

## First Look Test (2 minutes)

### ✅ Step 1: Login
- Email: `kenyaniemmanuel44@gmail.com`
- Password: (your SUPER_ADMIN_PASSWORD from .env)

### ✅ Step 2: Check Sidebar
Look at the sidebar footer (bottom):
- **OLD**: Had avatar circle, name/role text, and separate "Log out" button
- **NEW**: Should have just one item that looks clickable with a chevron icon (↑)

**Question**: Do you see the new user menu button with chevron? YES / NO

### ✅ Step 3: Check Scrollbar
Look at the sidebar navigation area (the menu items):
- Scroll through the menu items
- Look for a scrollbar on the right edge

**Question**: Is there NO scrollbar visible? YES / NO
**Question**: Can you see all 8 menu items + the user section without scrolling? YES / NO

### ✅ Step 4: Open User Menu
- Click the user section in sidebar footer
- Menu should pop up ABOVE the button

**Question**: Does the menu open with these items?
- [ ] Header showing your name and email
- [ ] "My profile" option
- [ ] "Change password" option
- [ ] Divider line
- [ ] "Log out" option (in red)

### ✅ Step 5: Open Profile Panel
- Click "My profile" in the menu
- Panel should slide in from the right

**Question**: Does the profile panel show?
- [ ] Camera button on avatar
- [ ] Full name field (editable)
- [ ] Phone field (editable)
- [ ] Email field (grayed out)
- [ ] Role field (grayed out)
- [ ] Cancel and Save buttons

### ✅ Step 6: Upload Avatar
- Click camera button on avatar
- Select a small JPG or PNG image (< 2MB)
- Image should preview immediately
- Click "Save"
- Wait for success message

**Question**: Did the avatar save? YES / NO
**Question**: Did the sidebar update with your photo? YES / NO

### ✅ Step 7: Change Password
- Open user menu again
- Click "Change password"
- Fill in:
  - Current password: (your current password)
  - New password: `newpassword123`
  - Confirm: `newpassword123`
- Click "Change Password"
- Wait for success message

**Question**: Did password change successfully? YES / NO

### ✅ Step 8: Test New Password
- Click "Log out" from user menu
- Login again with:
  - Email: `kenyaniemmanuel44@gmail.com`
  - Password: `newpassword123` (the new one)

**Question**: Did login work with new password? YES / NO

---

## If Everything Works ✅

Congratulations! Phase 2 is complete. All core features are working:
- ✅ User menu in sidebar footer
- ✅ No scrollbar on navigation
- ✅ My profile with avatar upload
- ✅ Change password
- ✅ Real-time sidebar updates
- ✅ Proper security

You can now:
1. Test invite acceptance with full name (see PHASE2-TESTING.md Test 1)
2. Test mobile responsiveness
3. Test light/dark mode
4. Mark Phase 2 as complete

---

## If Something Doesn't Work ❌

### Issue: User menu doesn't appear
**Check**:
- Is there a console error? (Press F12 → Console tab)
- Look for red error messages

**Solution**: Report the console error

### Issue: Scrollbar still visible
**Check**:
- Which browser are you using?
- Are you at 1366x768 resolution or higher?
- Is the scrollbar on the navigation area or the whole sidebar?

**Solution**: Try another browser or report the issue

### Issue: Avatar doesn't upload
**Check**:
- Is the file < 2MB?
- Is it JPG or PNG format?
- Any console errors?
- Any network errors? (F12 → Network tab)

**Solution**: Check Network tab for failed API call

### Issue: Password change fails
**Check**:
- Did you enter the correct current password?
- Is new password at least 8 characters?
- Any error message shown?

**Solution**: Check the error message or backend logs

### Issue: Sidebar doesn't update after save
**Check**:
- Was there a success toast message?
- Did the API call succeed? (F12 → Network tab → look for 200 OK)
- Try refreshing the page - does it show now?

**Solution**: Check browser console for 'profile:updated' event errors

---

## Common Issues & Fixes

### "Cannot read property 'avatar' of undefined"
**Cause**: User object not loaded properly
**Fix**: Check that login worked and authStore has user data

### "Failed to load profile"
**Cause**: API endpoint not responding
**Fix**: Verify backend is running on port 3001

### "Image must be less than 2MB"
**Cause**: Image file too large
**Fix**: Use a smaller image or compress it

### "Current password is incorrect"
**Cause**: Wrong password entered
**Fix**: Try again with correct password

### Panel doesn't open on mobile
**Cause**: Mobile menu not closing properly
**Fix**: Close mobile sidebar first, then try again

---

## Full Testing Checklist

For comprehensive testing, see `PHASE2-TESTING.md` which includes:
- ✅ 17 detailed test cases
- ✅ Security testing
- ✅ Mobile responsiveness
- ✅ Browser compatibility
- ✅ Light/dark mode
- ✅ Edge cases and validation

---

## Need Help?

If you encounter issues:
1. Check the console (F12 → Console)
2. Check the network tab (F12 → Network)
3. Check backend logs (terminal where backend is running)
4. Report with screenshots or error messages

---

**Ready? Start Backend → Start Frontend → Open Browser → Follow Steps Above** 🚀

**Estimated Time**: 2 minutes for quick test, 15-30 minutes for full testing
