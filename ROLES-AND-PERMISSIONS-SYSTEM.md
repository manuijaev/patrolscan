# PatrolScan Roles & Permissions System

## Overview
PatrolScan implements a hierarchical role-based access control (RBAC) system with four distinct user roles: **Super Admin**, **Admin**, **Supervisor**, and **Guard**. Each role has specific permissions and access to different parts of the application.

---

## User Roles

### 1. Super Admin
**Description**: The highest privilege level in the system. Created automatically during initial registration (first admin account).

**Key Characteristics**:
- Cannot be created, edited, or deleted through the UI
- Cannot be promoted to (security measure)
- Only one Super Admin should exist per organization
- Has unrestricted access to all system features
- Can manage all other admin accounts

**Unique Permissions**:
- Invite and manage **Admin** accounts
- Invite and manage **Supervisor** accounts  
- Delete any Admin or Supervisor account
- Change roles between Admin and Supervisor
- Access to all operational, evidence, and setup features

---

### 2. Admin
**Description**: High-level administrative users with organization-wide control.

**Key Characteristics**:
- Can only be invited by Super Admin
- Cannot edit, promote, or delete Super Admin
- Cannot edit their own account (prevents self-promotion/deactivation)
- Can manage Supervisors and Guards
- Has full access to system operations

**Permissions**:

#### Staff Management:
- ✅ Invite and manage **Supervisors**
- ✅ View all Supervisors and Admins
- ✅ Delete Supervisor accounts
- ✅ Change Supervisor roles
- ✅ Assign Guards to Supervisors
- ❌ Cannot invite/edit/delete Admins (Super Admin only)
- ❌ Cannot edit Super Admin
- ❌ Cannot edit their own account

#### Operations:
- ✅ Full access to Command Center dashboard
- ✅ View and manage all patrol data across organization
- ✅ Create and manage assignments for any Guard
- ✅ View all upcoming patrols
- ✅ Access all incidents and reports
- ✅ Real-time guard performance monitoring

#### Setup:
- ✅ Create, edit, and delete Guards
- ✅ Create, edit, and delete Checkpoints
- ✅ Configure system-wide patrol settings (FREE/SCHEDULED mode)
- ✅ Manage patrol schedules and frequencies
- ✅ Access all system settings

---

### 3. Supervisor
**Description**: Mid-level users responsible for managing specific guards and their daily operations.

**Key Characteristics**:
- Can be invited by Super Admin or Admin
- Can only manage Guards assigned to them
- Cannot access Admin-level staff management
- Has limited view of system-wide data
- Focused on operational oversight

**Permissions**:

#### Staff Management:
- ✅ View Guards assigned to them
- ✅ Create new Guards (automatically assigned to themselves)
- ✅ Edit Guards under their supervision
- ✅ Delete Guards under their supervision
- ✅ Request PIN reset tokens for their Guards
- ❌ Cannot view or manage other Supervisors' Guards
- ❌ Cannot invite/edit/delete Admins or Supervisors
- ❌ Cannot reassign Guards to other Supervisors

#### Operations:
- ✅ Access to Supervisor Dashboard (Command Center)
- ✅ View patrol data for their assigned Guards only
- ✅ Create and manage assignments for their Guards
- ✅ View upcoming patrols for their Guards
- ✅ Access incidents from their Guards
- ✅ Monitor performance of their Guards
- ✅ Receive alerts from their Guards (SOS/assistance)
- ❌ Cannot view organization-wide statistics
- ❌ Cannot view other Supervisors' Guard data

#### Setup:
- ✅ Create, edit, and delete Checkpoints (organization-wide)
- ✅ View all Checkpoints
- ✅ View system patrol settings (read-only for SCHEDULED mode)
- ⚠️ **Cannot modify** patrol mode or schedule settings (Admin only)
- ❌ Cannot access certain system settings

---

### 4. Guard
**Description**: Field users who perform patrol duties and scan checkpoints.

**Key Characteristics**:
- Created by Admin or Supervisor
- Must be assigned to a Supervisor
- Uses PIN for authentication (instead of email/password)
- Has no web dashboard access (mobile PWA only)
- Can only view their own assignments and duties

**Permissions**:

#### Operations:
- ✅ Scan QR codes at checkpoints
- ✅ View their assigned rounds (open rounds in SCHEDULED mode)
- ✅ View their current assignments
- ✅ Report incidents (with photo/description)
- ✅ Send SOS/assistance alerts to Supervisor
- ✅ View their own scan history
- ✅ Request PIN reset (through Supervisor)
- ❌ Cannot access admin dashboard
- ❌ Cannot view other Guards' data
- ❌ Cannot create or edit checkpoints
- ❌ Cannot view system settings

---

## Navigation & Feature Access by Role

### Super Admin - Full Access

**Operations Section**:
- ✅ Command Center (Dashboard)
- ✅ Upcoming Patrols
- ✅ Assignments
- ✅ Incidents

**Evidence Section**:
- ✅ Patrol Logs
- ✅ Reports

**Setup Section**:
- ✅ Staff (Admins, Supervisors, Guards)
- ✅ Checkpoints
- ✅ Settings

---

### Admin - Full Access (Same as Super Admin in UI)

**Operations Section**:
- ✅ Command Center (Dashboard)
- ✅ Upcoming Patrols
- ✅ Assignments
- ✅ Incidents

**Evidence Section**:
- ✅ Patrol Logs
- ✅ Reports

**Setup Section**:
- ✅ Staff (view all, manage Supervisors & Guards)
- ✅ Checkpoints
- ✅ Settings

**Limitations** (Backend enforced):
- ❌ Cannot invite/edit/delete other Admins
- ❌ Cannot edit Super Admin
- ❌ Cannot edit own account

---

### Supervisor - Limited Operations Access

**Operations Section**:
- ✅ Command Center (Supervisor Dashboard - filtered data)
- ✅ Upcoming Patrols (their Guards only)
- ✅ Assignments (their Guards only)
- ✅ Incidents (their Guards only)

**Evidence Section**:
- ✅ Patrol Logs (their Guards only)
- ✅ Reports (their Guards only)

**Setup Section**:
- ✅ Guards (their Guards only)
- ✅ Checkpoints (organization-wide view/edit)
- ✅ Settings (read-only for schedule, can view mode)

**Navigation Differences**:
- "Staff" label changes to "Guards"
- Dashboard shows filtered data for assigned Guards only
- Cannot see other Supervisors' operations
- Settings page has limited edit capabilities

---

### Guard - Mobile PWA Only

**Single Screen**:
- ✅ Scan QR (main interface)
- ✅ View open rounds (SCHEDULED mode)
- ✅ View current assignment
- ✅ Report incidents
- ✅ Send alerts

**No Dashboard Access**:
- Guard role redirects to `/scan` route
- Cannot access admin/supervisor web interface
- Mobile-first PWA experience

---

## Permission Matrix

| Feature | Super Admin | Admin | Supervisor | Guard |
|---------|-------------|-------|------------|-------|
| **Staff Management** |
| Invite Admin | ✅ | ❌ | ❌ | ❌ |
| Edit/Delete Admin | ✅ | ❌ | ❌ | ❌ |
| Invite Supervisor | ✅ | ✅ | ❌ | ❌ |
| Edit/Delete Supervisor | ✅ | ✅ | ❌ | ❌ |
| Create Guard | ✅ | ✅ | ✅ (auto-assigned) | ❌ |
| Edit Guard (any) | ✅ | ✅ | ✅ (own only) | ❌ |
| Delete Guard (any) | ✅ | ✅ | ✅ (own only) | ❌ |
| Assign Guard to Supervisor | ✅ | ✅ | ❌ | ❌ |
| Reset Guard PIN | ✅ | ✅ | ✅ (own only) | ❌ |
| **Operations** |
| View Organization Dashboard | ✅ | ✅ | ❌ | ❌ |
| View Supervisor Dashboard | ✅ | ✅ | ✅ | ❌ |
| Create Assignment (any Guard) | ✅ | ✅ | ✅ (own only) | ❌ |
| Cancel Assignment | ✅ | ✅ | ✅ (own only) | ❌ |
| Reassign to Another Guard | ✅ | ✅ | ✅ (own only) | ❌ |
| View All Patrols | ✅ | ✅ | ❌ | ❌ |
| View Own Guard Patrols | ✅ | ✅ | ✅ | ❌ |
| View All Incidents | ✅ | ✅ | ❌ | ❌ |
| View Own Guard Incidents | ✅ | ✅ | ✅ | ❌ |
| Delete Incident | ✅ | ✅ | ✅ | ❌ |
| Receive SOS Alerts | ✅ | ✅ | ✅ (own only) | ❌ |
| **Checkpoints** |
| Create Checkpoint | ✅ | ✅ | ✅ | ❌ |
| Edit Checkpoint | ✅ | ✅ | ✅ | ❌ |
| Delete Checkpoint | ✅ | ✅ | ✅ | ❌ |
| **Settings** |
| Change Patrol Mode | ✅ | ✅ | ❌ | ❌ |
| Edit Schedule Config | ✅ | ✅ | ❌ | ❌ |
| View Settings | ✅ | ✅ | ✅ (read-only) | ❌ |
| **Field Operations** |
| Scan Checkpoints | ❌ | ❌ | ❌ | ✅ |
| View Open Rounds | ❌ | ❌ | ❌ | ✅ |
| Report Incidents | ❌ | ❌ | ❌ | ✅ |
| Send SOS Alert | ❌ | ❌ | ❌ | ✅ |

---

## Role Hierarchy

```
Super Admin (root)
    ↓
Admin (organization-wide)
    ↓
Supervisor (team-level)
    ↓
Guard (field-level)
```

**Inheritance Rules**:
- Higher roles can manage lower roles
- Same-level roles cannot manage each other
- No role can edit itself
- Super Admin is immutable

---

## Authentication & Security

### Super Admin
- **Login**: Email + Password
- **Creation**: Auto-assigned to first registered admin
- **Token**: Contains role='super-admin'
- **Protection**: Cannot be edited/deleted/demoted

### Admin
- **Invitation**: Email invite by Super Admin
- **Login**: Email + Password
- **Activation**: Sets password via invite link (48hr expiry)
- **Token**: Contains role='admin', validated against database
- **Protection**: Cannot edit own account, cannot modify Super Admin

### Supervisor
- **Invitation**: Email invite by Admin or Super Admin
- **Login**: Email + Password
- **Activation**: Sets password via invite link (48hr expiry)
- **Token**: Contains role='supervisor', validated against database
- **Protection**: Cannot edit own account, data filtered by supervisorId

### Guard
- **Creation**: Created by Admin or Supervisor
- **Login**: Name selection + PIN (4-digit)
- **PIN**: Stored hashed, plaintext shown to supervisors for reference
- **Token**: Contains role='guard', guardId, supervisorId
- **Reset**: Supervisor generates time-limited reset token
- **Protection**: No access to admin interfaces, mobile-only

---

## Data Filtering by Role

### Super Admin & Admin
- See **all** Guards, Checkpoints, Patrols, Assignments, Incidents
- Organization-wide statistics and analytics
- No filtering applied

### Supervisor
- See only Guards where `guard.supervisorId === supervisor.id`
- See all Checkpoints (organization-wide)
- See only Patrols/Assignments/Incidents from their Guards
- Dashboard statistics filtered to their team
- Backend applies `WHERE supervisorId = ?` filters

### Guard
- See only their own assignments
- See only their own scan history
- See only open rounds assigned to them
- Cannot view other Guards' data

---

## Role-Based Routing

### Frontend Routes (React Router)

```javascript
// Public Routes
/guard-login         → Guard login page
/admin-login         → Admin/Supervisor login page
/forgot-password     → Password reset request
/reset-password      → Password reset form
/accept-invite       → Invitation acceptance (Admin/Supervisor)

// Protected Routes (Admin/Supervisor)
/dashboard           → Admin dashboard (requires: admin role)
/supervisor-dashboard → Supervisor dashboard (requires: supervisor role)
/guards              → Guard management
/checkpoints         → Checkpoint management
/patrols             → Patrol history
/upcoming-patrols    → Upcoming patrols view
/assignments         → Assignment management
/reports             → Incident reports
/incidents           → Incident management
/settings            → System settings

// Protected Routes (Guard)
/scan                → QR code scanner (requires: guard role)
```

### Backend Route Protection

All admin/supervisor routes use middleware chain:
```javascript
requireAuth → requireRole(['admin', 'supervisor']) → controller
```

Example route protections:
```javascript
// Admin & Supervisor access
router.get('/guards', requireAuth, requireRole(['admin', 'supervisor']), listGuards)
router.post('/assignments', requireAuth, requireRole(['admin', 'supervisor']), createAssignment)

// Guard access only
router.post('/scan', requireAuth, requireRole(['guard']), createScan)
router.get('/me/open-rounds', requireAuth, requireRole(['guard']), getOpenRounds)

// Admin only (settings changes)
router.put('/settings/patrol', requireAuth, requireRole(['admin']), updatePatrolSettings)
```

---

## UI Adaptations by Role

### Sidebar Navigation

**Admin/Super Admin**:
```
Operations
  ├─ Command Center (Dashboard)
  ├─ Upcoming Patrols
  ├─ Assignments
  └─ Incidents (with badge)

Evidence
  ├─ Patrol Logs
  └─ Reports

Setup
  ├─ Staff (Admins, Supervisors, Guards)
  ├─ Checkpoints
  └─ Settings
```

**Supervisor**:
```
Operations
  ├─ Command Center (Supervisor Dashboard)
  ├─ Upcoming Patrols
  ├─ Assignments
  └─ Incidents (with badge)

Evidence
  ├─ Patrol Logs
  └─ Reports

Setup
  ├─ Guards (their team only)
  ├─ Checkpoints
  └─ Settings (read-only schedule)
```

**Guard**:
- No sidebar
- Single-screen PWA interface

### Dashboard Views

**Admin Dashboard**:
- Organization-wide statistics
- All guards performance
- All checkpoints status
- Timeline of all recent activities
- Notifications for all incidents

**Supervisor Dashboard**:
- Team statistics (their guards only)
- Their guards' performance
- Checkpoint status (organization-wide)
- Timeline filtered to their guards
- Notifications for their guards' incidents only

**Guard "Dashboard"**:
- Scan interface
- Current assignment card
- Open rounds list (SCHEDULED mode)
- Quick incident report button

### Settings Page

**Admin Access**:
- **Patrol Mode**: Full edit (FREE ↔ SCHEDULED radio buttons)
- **Schedule Config**: Full edit (times, frequency, grace period)
- **Save Button**: Active when changes detected

**Supervisor Access**:
- **Patrol Mode**: Display only (shows current mode)
- **Schedule Config**: Read-only display (if SCHEDULED mode)
- **No Save Button**: Settings cannot be modified

---

## Common Use Cases

### 1. Organization Setup (Super Admin)
1. Super Admin registers → becomes first admin with super-admin role
2. Invites Admins (optional, for multi-admin organizations)
3. Invites Supervisors (team leads)
4. Admins/Supervisors create Guards
5. Admin configures patrol settings (FREE/SCHEDULED mode)
6. All users create Checkpoints

### 2. Daily Operations (Supervisor)
1. Logs in to Supervisor Dashboard
2. Views their guards' upcoming patrols
3. Creates assignments for their guards
4. Monitors real-time patrol progress
5. Responds to SOS alerts from their guards
6. Reviews incident reports from their guards

### 3. Field Work (Guard)
1. Logs in with PIN on mobile PWA
2. Views open rounds (SCHEDULED) or current assignment (FREE)
3. Navigates to checkpoint
4. Scans QR code
5. Reports incidents with photos if needed
6. Sends SOS alert if assistance needed

### 4. Guard Management (Supervisor)
1. Creates new guard (auto-assigned to themselves)
2. Views guard's plaintext PIN for reference
3. Issues PIN reset token when guard forgets PIN
4. Monitors guard performance metrics
5. Reassigns patrols if guard unavailable

### 5. System Configuration (Admin)
1. Switches between FREE and SCHEDULED patrol modes
2. Configures schedule (6am-6pm, hourly rounds, 10min grace)
3. System auto-generates open rounds
4. Supervisors create assignments from open rounds
5. Guards see assigned rounds in mobile app

---

## Security Best Practices

### Role Enforcement
- ✅ Role checked at **authentication** (JWT token)
- ✅ Role validated at **authorization** (middleware)
- ✅ Role enforced at **database** (filtered queries for Supervisors)
- ✅ Role verified in **frontend** (UI adapts to role)
- ✅ Role immutable for Super Admin (cannot be changed/deleted)

### Account Management
- ✅ Invite-only registration for Admin/Supervisor (no public signup)
- ✅ Email-based invitations with 48hr expiry
- ✅ Cannot edit own account (prevents privilege escalation)
- ✅ Cannot promote to super-admin (security measure)
- ✅ Deactivated accounts cannot log in (soft delete)

### Data Isolation
- ✅ Supervisors can only see their guards' data
- ✅ Guards can only see their own assignments
- ✅ Backend applies `WHERE` clauses based on role
- ✅ Frontend hides unavailable features
- ✅ API returns 403 Forbidden for unauthorized access

### Password & PIN Security
- ✅ Passwords hashed with bcrypt (10 rounds)
- ✅ Guard PINs hashed with bcrypt
- ✅ Plaintext PIN stored separately for supervisor reference
- ✅ Password reset tokens expire after 1 hour
- ✅ PIN reset tokens expire after 1 hour
- ✅ JWT tokens contain only necessary claims

---

## Implementation Details

### Database Schema (Admin Table)
```javascript
{
  id: INTEGER PRIMARY KEY,
  email: STRING UNIQUE NOT NULL,
  password: STRING NOT NULL (hashed),
  name: STRING,
  phone: STRING,
  avatar: TEXT (base64 image),
  role: ENUM('super-admin', 'admin', 'supervisor') NOT NULL,
  isActive: BOOLEAN DEFAULT true,
  inviteToken: STRING,
  inviteTokenExpiry: DATE,
  inviteAccepted: BOOLEAN DEFAULT false,
  patrolMode: ENUM('FREE', 'SCHEDULED'),
  createdAt: DATE,
  updatedAt: DATE
}
```

### Database Schema (Guard Table)
```javascript
{
  id: INTEGER PRIMARY KEY,
  name: STRING NOT NULL,
  pin: STRING NOT NULL (hashed),
  pinPlaintext: STRING (for supervisor reference),
  role: STRING DEFAULT 'guard',
  supervisorId: INTEGER REFERENCES Admin(id), // Required
  isActive: BOOLEAN DEFAULT true,
  pinResetToken: STRING,
  pinResetTokenExpiry: DATE,
  createdAt: DATE,
  updatedAt: DATE
}
```

### JWT Token Structure
```javascript
// Admin/Supervisor token
{
  id: 123,
  email: "admin@example.com",
  role: "admin", // or "super-admin", "supervisor"
  iat: 1234567890,
  exp: 1234654290
}

// Guard token
{
  id: 456,
  guardId: 456,
  name: "John Doe",
  role: "guard",
  supervisorId: 123,
  iat: 1234567890,
  exp: 1234654290
}
```

### Middleware Chain
```javascript
// 1. requireAuth: Validates JWT, loads user from DB
// 2. requireRole: Checks user.role against allowed roles
// 3. Controller: Applies data filtering based on role

Example:
requireAuth → validates token → loads admin from DB
requireRole(['admin', 'supervisor']) → checks role
listGuards → filters by supervisorId if supervisor
```

### Frontend Role Detection
```javascript
// Get current user from auth store
const user = getUser()

// Check role
if (user?.role === 'super-admin') { /* full access */ }
if (user?.role === 'admin') { /* full access */ }
if (user?.role === 'supervisor') { /* limited access */ }
if (user?.role === 'guard') { /* mobile only */ }

// Render conditionally
{user?.role !== 'supervisor' && <AdminOnlyButton />}
{['admin', 'super-admin'].includes(user?.role) && <AdminFeature />}
```

---

## Future Enhancements

### Potential Role Additions
- **Read-Only Admin**: View all data, cannot edit
- **Regional Supervisor**: Manage multiple supervisors in a region
- **Field Manager**: Between Supervisor and Guard, can scan + create assignments

### Potential Permission Granularity
- **Feature Flags**: Enable/disable features per role
- **Custom Permissions**: Assign specific permissions to individual users
- **Time-Based Access**: Temporary elevated permissions
- **IP Restrictions**: Limit access by IP address (admin console only)

### Potential Enhancements
- **Audit Log**: Track all role changes and permission grants
- **Session Management**: View active sessions, force logout
- **Two-Factor Authentication**: Optional 2FA for admin roles
- **Role Templates**: Pre-configured permission sets
- **Delegation**: Temporary role delegation (vacation coverage)

---

## Troubleshooting

### "Forbidden" Error (403)
- **Cause**: User role doesn't have permission for this action
- **Solution**: Verify user has correct role, check middleware chain

### "Invalid Token" Error (401)
- **Cause**: JWT expired or invalid
- **Solution**: Re-login to get fresh token

### Supervisor Can't See Guards
- **Cause**: Guards not assigned to supervisor, or supervisorId mismatch
- **Solution**: Verify guard.supervisorId matches supervisor.id

### Guard Can't Access Dashboard
- **Cause**: Guards have no dashboard access by design
- **Solution**: Guards use `/scan` route only (mobile PWA)

### Admin Can't Edit Another Admin
- **Cause**: Only Super Admin can edit Admins (security measure)
- **Solution**: Log in as Super Admin to edit Admin accounts

### Settings Not Saving (Supervisor)
- **Cause**: Supervisors have read-only access to patrol settings
- **Solution**: Log in as Admin to modify patrol mode/schedule

---

## Summary

**PatrolScan's role system** provides a secure, hierarchical access control model with four distinct roles:

1. **Super Admin**: Unrestricted access, manages admins
2. **Admin**: Organization-wide control, manages supervisors & guards
3. **Supervisor**: Team-level oversight, manages assigned guards
4. **Guard**: Field operations, scanning and reporting only

The system enforces permissions at **multiple layers** (authentication, authorization, database, UI) to ensure data security and appropriate access for each role. The implementation balances **security** with **usability**, providing role-appropriate interfaces while maintaining strict backend enforcement.
