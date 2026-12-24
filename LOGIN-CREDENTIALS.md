# 🔐 Login Credentials

## Admin/Super-Admin Login

### Default Super-Admin Account
- **Email**: `kenyaniemmanuel44@gmail.com`
- **Password**: `manu@2026` (changed from default)
- **Role**: Super Admin
- **Dashboard**: `/dashboard`

> **Note**: The default password was `Change-This-SecurePassword-123!` but has been changed to `manu@2026`

### Login URL
- **Admin Login**: `http://localhost:5173/admin-login`
- **Guard Login**: `http://localhost:5173/guard-login`

---

## ⚠️ Important Notes

### Password Source
The super-admin password comes from the `.env` file:
```
SUPER_ADMIN_PASSWORD=Change-This-SecurePassword-123!
```

### Database Consistency
If you get "Invalid email or password" errors:
1. The database password might not match the .env password
2. The admin account might have the wrong role
3. The account might be marked as inactive

### How to Fix Login Issues

#### Option 1: Re-seed the Database (Clean Start)
```bash
# Stop the backend if running
cd patrol-backend

# Drop and recreate database (WARNING: This deletes all data!)
npm run seed

# The seed script will:
# - Create super-admin from SUPER_ADMIN_EMAIL in .env
# - Use SUPER_ADMIN_PASSWORD from .env
# - Set role to 'super-admin'
# - Mark account as active and invite accepted
```

#### Option 2: Manual Fix (If you have data to preserve)
Contact support or use database tools to manually update the admin record.

---

## Testing the Login

### Quick Test
1. Start backend: `cd patrol-backend && npm start`
2. Start frontend: `npm run dev` (from project root)
3. Open: `http://localhost:5173/admin-login`
4. Enter:
   - Email: `kenyaniemmanuel44@gmail.com`
   - Password: `manu@2026`
5. Click "Sign in"
6. Should redirect to: `/dashboard`

### Expected Behavior
- ✅ Success message: "Signed in. Opening the console..."
- ✅ Redirect to dashboard within 400ms
- ✅ Sidebar shows your name and "Super Admin" badge
- ✅ Full access to all features (Staff, Checkpoints, Settings, etc.)

### Common Errors

#### "Invalid email or password"
**Causes**:
- Wrong password entered
- Database password doesn't match .env
- Account role is wrong ('admin' instead of 'super-admin')
- Account marked as inactive

**Solutions**:
1. Check .env file for correct password
2. Re-run seed script
3. Verify database account settings

#### "Your account has been deactivated"
**Cause**: `isActive` field is `false` in database

**Solution**: Update the database or re-seed

#### Shows error then immediately shows "Signed in"
**Cause**: UI state issue (error persists after correction)

**Solution**: This is a display bug, ignore if login succeeds

---

## Guard Login

### Test Guard Account (from seed data)
- **Username**: Check the guards table or seed data
- **PIN**: Check the guards table (hashed)
- **Dashboard**: `/guard/patrol-assignment`

Guard accounts are managed by admins through the Staff page.

---

## Password Security

### Super-Admin Password Requirements
- **Minimum**: 8 characters
- **Recommendation**: Use a strong, unique password
- **Change after first login**: Recommended
- **Storage**: Only in `.env` file, never commit to git

### How to Change Super-Admin Password

#### Method 1: Through the UI (Recommended)
1. Login as super-admin
2. Click user menu in sidebar
3. Click "Change password"
4. Enter current password
5. Enter new password (8+ characters)
6. Confirm new password
7. Click "Change Password"

#### Method 2: Update .env and Re-seed
1. Update `SUPER_ADMIN_PASSWORD` in `.env`
2. Drop database and re-seed: `npm run seed`
3. **WARNING**: This deletes all data!

---

## Multiple Admins

### Creating Additional Admins
1. Login as super-admin
2. Go to Staff page (`/guards`)
3. Click "Invite admin" or "Invite supervisor"
4. Enter email
5. Admin receives invite link
6. They set their password and name
7. They can login with their email/password

### Admin Roles
- **Super Admin**: Full access, can manage all admins
- **Admin**: Can manage supervisors and guards
- **Supervisor**: Read-only access, cannot manage staff

---

## Troubleshooting

### Backend not starting?
```bash
cd patrol-backend
npm install  # Install dependencies
npm start    # Start server
```

Should see:
```
Backend running on http://localhost:5000
Database: PostgreSQL
Database connection established successfully.
```

### Frontend not starting?
```bash
npm install  # Install dependencies (from project root)
npm run dev  # Start dev server
```

Should see:
```
  VITE ready in Xms
  Local: http://localhost:5173
```

### Database connection failed?
Check PostgreSQL is running:
```bash
# macOS
brew services list | grep postgresql

# Linux
sudo systemctl status postgresql
```

Verify credentials in `.env`:
```
DB_HOST=localhost
DB_PORT=5432
DB_NAME=patrol_dashboard
DB_USER=admin
DB_PASSWORD=admin123
```

---

## Security Notes

1. **Never commit .env file** - It contains passwords and secrets
2. **Change default password** - Use the UI to change after first login
3. **Rotate JWT_SECRET** - For production deployments
4. **Use HTTPS** - In production (not localhost)
5. **Regular backups** - Backup your database regularly

---

## Support

If login still doesn't work after trying above solutions:
1. Check browser console for errors (F12 → Console)
2. Check network tab for failed API calls (F12 → Network)
3. Check backend terminal for error logs
4. Verify database has the admin record with correct role
5. Contact support with error messages and logs
