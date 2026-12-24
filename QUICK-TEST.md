# Phase 1 Quick Test Guide

## Setup (One Time)

```bash
cd patrol-backend
# Make sure .env has: SUPER_ADMIN_PASSWORD=Change-This-SecurePassword-123!
npm run seed
npm start
```

In another terminal:
```bash
cd /home/emmanuel/Desktop/patrolscan
npm run dev
```

## Quick Tests

### 1. Login as Super-Admin
- Email: `kenyaniemmanuel44@gmail.com`
- Password: `Change-This-SecurePassword-123!`
- **Expect**: Redirects to dashboard, sidebar shows email (not "User" or "??")

### 2. Check Staff Page
- Go to Staff page
- **Expect**: 
  - Your account has "SUPER ADMIN" badge in red
  - No Edit/Remove buttons on your own row

### 3. Invite an Admin
- Click "Send invite"
- Email: `test-admin@test.com`
- Role: Admin
- **Expect**: Success toast, invite sent

### 4. Try to Create Another Super-Admin
```bash
# In terminal:
./test-phase1.sh
```
- **Expect**: First 7 tests pass with ✅

### 5. Accept Admin Invite
- Check terminal for invite URL (or check email if SMTP configured)
- Open invite link
- Set password: `TestAdmin123`
- **Expect**: Success, redirects to login

### 6. Login as Admin
- Email: `test-admin@test.com`
- Password: `TestAdmin123`
- Go to Staff page
- **Expect**:
  - See super-admin with badge
  - **No** Edit/Remove buttons on super-admin row
  - Can see Edit/Remove on supervisors

### 7. Admin Tries to Delete Super-Admin (API)
```bash
# Get admin token
ADMIN_TOKEN=$(curl -s -X POST http://localhost:5000/api/auth/admin/login \
  -H "Content-Type: application/json" \
  -d '{"email":"test-admin@test.com","password":"TestAdmin123"}' \
  | grep -o '"token":"[^"]*' | sed 's/"token":"//')

# Get super-admin ID
SUPER_ID=$(curl -s http://localhost:5000/api/admins \
  -H "Authorization: Bearer $ADMIN_TOKEN" \
  | grep -o '"id":1')  # Usually ID 1

# Try to delete
curl -X DELETE "http://localhost:5000/api/admins/1" \
  -H "Authorization: Bearer $ADMIN_TOKEN"
```
- **Expect**: `{"message":"Only super-admin can delete admins"}` or `{"message":"Cannot delete super-admin"}`

### 8. Test Role Change Takes Effect Immediately

As super-admin:
1. Demote admin to supervisor (Edit → change role → Save)
2. As admin (without re-login), try to invite supervisor
3. **Expect**: 403 Forbidden (role change detected from database)

## Pass Criteria

✅ All automated tests pass  
✅ Super-admin badge shows  
✅ No buttons on super-admin row  
✅ Admin blocked from removing super-admin (UI + API)  
✅ Login returns email/name (not "User")  
✅ Sidebar shows correct role  
✅ Role changes take effect without re-login  

## Common Issues

**Issue**: "User" and "??" still show in sidebar
- **Fix**: Clear browser localStorage, re-login

**Issue**: Can still see Edit/Remove on super-admin
- **Fix**: Check Guards.jsx line ~465 - should have `isOwner` checks

**Issue**: Seed fails "SUPER_ADMIN_PASSWORD required"
- **Fix**: Add to patrol-backend/.env

**Issue**: Multiple super-admins exist
- **Fix**: Database didn't sync. Run: `npm run seed` again

**Issue**: 403 on all requests after role change
- **Fix**: This is correct! Re-login to get new token with new role.
