# 🛡️ Guards System - Complete Documentation

## Overview

The Guards system in PatrolScan manages field security personnel who perform physical patrols by scanning QR codes at checkpoints. Guards access the system through a simplified login flow using their **username + 4-digit PIN** (no email required).

---

## Table of Contents

1. [Guard Account Structure](#guard-account-structure)
2. [Guard Creation Flow](#guard-creation-flow)
3. [Guard Login Process](#guard-login-process)
4. [PIN Reset System](#pin-reset-system)
5. [Access Control & Permissions](#access-control--permissions)
6. [Database Schema](#database-schema)
7. [API Endpoints](#api-endpoints)
8. [Frontend Components](#frontend-components)
9. [Security Features](#security-features)
10. [Common Workflows](#common-workflows)

---

## Guard Account Structure

### What is a Guard?
- **Field personnel** who patrol physical locations
- **No email address** (unlike admins/supervisors)
- **Username + 4-digit PIN** authentication
- **Assigned to a supervisor** who manages them
- **Checkpoint assignments** determine their patrol routes

### Guard Attributes
```javascript
{
  id: 1,
  name: "John Doe",           // Guard's full name (used as username)
  pin: "$2b$10$hash...",      // Bcrypt-hashed 4-digit PIN
  role: "guard",              // Always "guard"
  supervisorId: 2,            // ID of assigned supervisor (required)
  isActive: true,             // Account status
  assignedCheckpoints: [1,2,3], // Array of checkpoint IDs
  checkpointResetDates: {},   // Tracks when checkpoints reset
  pinResetToken: null,        // 6-digit token for PIN resets
  pinResetTokenExpiry: null   // Token expiration timestamp
}
```

---

## Guard Creation Flow

### Who Can Create Guards?
1. **Supervisors**: Can create guards for themselves only
2. **Admins**: Can create guards and assign to any supervisor
3. **Super-Admins**: Full control over all guards

### Creation Process

#### Step 1: Navigate to Guards Page
- **URL**: `/guards`
- **Page displays**:
  - Supervisors see: Guard management interface
  - Admins/Super-Admins see: Staff management interface (guards + admin accounts)

#### Step 2: Fill Guard Information

**Form Fields**:
```javascript
{
  name: "John Doe",    // Required, guard's full name
  pin: "1234",         // Required, exactly 4 digits
  supervisorId: 2      // Auto-set for supervisors, selectable for admins
}
```

**Frontend Validation**:
- Name: Must not be empty
- PIN: Exactly 4 digits (0-9)
- Supervisor: Required (auto-assigned for supervisor role)

**Backend Validation** (`guards.controller.js`):
```javascript
if (!name || typeof name !== 'string') {
  return 400 "Name is required"
}

if (!pin || !/^\d{4}$/.test(pin)) {
  return 400 "PIN must be 4 digits"
}

if (!normalizedSupervisorId) {
  return 400 "Supervisor assignment is required"
}
```

#### Step 3: Backend Processing

**What happens**:
1. PIN is hashed with bcrypt (10 rounds)
2. Guard record created in database
3. `isActive` set to `true` by default
4. Assigned to supervisor
5. No email sent (guards don't have email)

**Backend Code** (`createGuard`):
```javascript
const hashedPin = bcrypt.hashSync(pin, 10)
const guard = await dbCreateGuard({
  name: name.trim(),
  pin: hashedPin,
  supervisorId: normalizedSupervisorId
})
```

#### Step 4: Confirmation
- Guard appears in guards list immediately
- Ready for checkpoint assignments
- Can login with username (name) + PIN

---

## Guard Login Process

### Login URL
- **PWA**: `http://localhost:5173/guard-login` (or deployed URL)
- **Mobile-first**: Optimized for guard's mobile devices

### Login Flow

#### Step 1: Enter Username
- **Field**: Text input
- **Value**: Guard's full name (case-insensitive)
- **Example**: "John Doe" or "john doe"

#### Step 2: Enter 4-Digit PIN
- **UI**: Visual PIN pad with dots
- **Input**: 
  - On-screen numpad (1-9, 0, C, ⌫)
  - Physical keyboard supported
  - Auto-submits when 4 digits entered
- **Display**: Shows filled dots (•) for entered digits

#### Step 3: Authentication

**Frontend** (`GuardLogin.jsx`):
```javascript
POST /auth/guard/login
{
  username: "John Doe",
  pin: "1234"
}
```

**Backend** (`auth.routes.js`):
```javascript
// 1. Find guard by username (case-insensitive)
const allGuards = await getAllGuards()
const guard = allGuards.find(g => 
  g.name.toLowerCase() === username.toLowerCase().trim()
)

// 2. Check if guard exists
if (!guard) return 401 "Invalid username or PIN"

// 3. Check if account is active
if (guard.isActive === false) {
  return 401 "Account removed. Contact administrator"
}

// 4. Verify PIN with bcrypt
const match = await bcrypt.compare(pin, guard.pin)
if (!match) return 401 "Invalid username or PIN"

// 5. Generate JWT token
const token = generateToken(guard)

// 6. Return token + guard info
return { token, role: "guard", guardName: guard.name }
```

#### Step 4: Access Granted
- **Success message**: "Access granted. Opening scanner..."
- **Redirect**: `/scan` (patrol scanner interface)
- **Session**: JWT token stored, guard can scan checkpoints

### Login Security Features
- ✅ Case-insensitive username lookup
- ✅ Bcrypt PIN verification (not plaintext)
- ✅ Account status check (`isActive`)
- ✅ No email disclosure (error messages don't reveal if username exists)
- ✅ Auto-submit after 4 digits (smooth UX)
- ✅ Clear PIN on error

---

## PIN Reset System

### Why PIN Reset?
- Guards forget their PINs
- Security compromises require PIN changes
- Guards have no email for password reset

### Reset Flow Overview
```
Admin/Supervisor → Generate Token → Share Token → Guard → Enter Token + New PIN → Success
```

### Step-by-Step Process

#### Step 1: Admin/Supervisor Generates Reset Token

**Who can generate?**
- Admins (for any guard)
- Supervisors (for their assigned guards only)

**How to generate**:
1. Go to Guards page
2. Click guard's row
3. Click "Reset PIN" or similar action
4. Backend generates 6-digit token

**Backend** (`auth.routes.js`):
```javascript
POST /auth/guard/request-pin-reset
{
  guardId: 5
}

// Generate 6-digit token
const token = String(Math.floor(100000 + Math.random() * 900000))
const expiry = new Date(Date.now() + 30 * 60 * 1000) // 30 minutes

guard.pinResetToken = token
guard.pinResetTokenExpiry = expiry
await guard.save()

// Send token via email to admin who requested it
await sendGuardPinResetEmail(adminEmail, guard.name, token)

return { 
  message: "Token generated for John Doe. Expires in 30 minutes",
  token: "123456",
  guardName: "John Doe",
  expiresAt: "2024-01-01T12:30:00Z"
}
```

**Email to Admin**:
- Subject: "PatrolScan — PIN reset token for John Doe"
- Body: Shows 6-digit token (e.g., "487293")
- Instructions: Share token with guard
- Expiry: 30 minutes

#### Step 2: Admin Shares Token with Guard
- **Method**: In person, phone, secure message
- **Token**: 6 digits (e.g., "487293")
- **Validity**: 30 minutes

#### Step 3: Guard Opens Reset Page
- **URL**: `/guard-reset-pin`
- **Accessible from**: Guard login page ("Forgot PIN?" link)

#### Step 4: Guard Enters Credentials
**Form Fields**:
```javascript
{
  username: "John Doe",   // Guard's username
  token: "487293"         // 6-digit token from admin
}
```

**Frontend validation**:
- Username: Required
- Token: Exactly 6 digits

**Next**: Continue button → Goes to PIN entry screen

#### Step 5: Guard Enters New PIN
- **UI**: Visual PIN pad (same as login)
- **Input**: 4 digits
- **Auto-submit**: When 4 digits entered

**Backend** (`auth.routes.js`):
```javascript
POST /auth/guard/reset-pin
{
  username: "John Doe",
  token: "487293",
  newPin: "5678"
}

// 1. Find guard by username
const guard = allGuards.find(g => 
  g.name.toLowerCase() === username.toLowerCase().trim()
)

// 2. Validate token
if (!guard.pinResetToken || guard.pinResetToken !== token) {
  return 400 "Invalid or expired token"
}

// 3. Check expiry
if (new Date() > new Date(guard.pinResetTokenExpiry)) {
  return 400 "Token expired. Ask supervisor for new one"
}

// 4. Validate PIN format
if (!/^\d{4}$/.test(newPin)) {
  return 400 "PIN must be exactly 4 digits"
}

// 5. Hash new PIN
guard.pin = await bcrypt.hash(newPin, 10)

// 6. Clear token (single-use)
guard.pinResetToken = null
guard.pinResetTokenExpiry = null
await guard.save()

return { message: "PIN updated successfully. You can now sign in" }
```

#### Step 6: Success
- **Message**: "PIN updated. You can now sign in."
- **Action**: "Go to sign in" button → Redirects to `/guard-login`
- **Result**: Guard can login with new PIN

### Reset Security Features
- ✅ 6-digit random token (1,000,000 combinations)
- ✅ 30-minute expiration
- ✅ Single-use tokens (cleared after use)
- ✅ Case-insensitive username matching
- ✅ Bcrypt hashing for new PIN
- ✅ Email notification to admin (not guard)
- ✅ Requires admin/supervisor approval (can't self-reset)

---

## Access Control & Permissions

### Role Hierarchy
```
Super-Admin
  ↓ manages all
Admin  
  ↓ manages supervisors
Supervisor
  ↓ manages guards
Guard (field personnel)
```

### Guard Management Permissions

| Action | Super-Admin | Admin | Supervisor | Guard |
|--------|-------------|-------|------------|-------|
| **Create guard** | ✅ (any supervisor) | ✅ (any supervisor) | ✅ (self only) | ❌ |
| **View guards** | ✅ (all) | ✅ (all) | ✅ (own only) | ❌ |
| **Edit guard** | ✅ (all) | ✅ (all) | ✅ (own only) | ❌ |
| **Delete guard** | ✅ (all) | ✅ (all) | ✅ (own only) | ❌ |
| **Assign checkpoints** | ✅ (all) | ✅ (all) | ✅ (own only) | ❌ |
| **Reset PIN** | ✅ (all) | ✅ (all) | ✅ (own only) | ❌ |
| **Change supervisor** | ✅ | ✅ | ❌ | ❌ |

### Backend Enforcement

**Access Filter** (`utils/access.js`):
```javascript
export function filterGuardsByUser(user, guards = []) {
  const normalized = Array.isArray(guards) 
    ? guards.filter(g => g.isActive !== false) 
    : []
  
  // Supervisors see only their guards
  if (user?.role === 'supervisor') {
    return normalized.filter(g => 
      Number(g.supervisorId) === Number(user.id)
    )
  }
  
  // Admins and super-admins see all
  return normalized
}

export function guardBelongsToUser(user, guard) {
  if (!guard) return false
  
  // Supervisors can only access their own guards
  if (user?.role === 'supervisor') {
    return Number(guard.supervisorId) === Number(user.id)
  }
  
  // Admins and super-admins can access any guard
  return true
}
```

**Controller Usage**:
```javascript
// List guards - filtered by role
const guards = await getGuardsWithCheckpoints()
const accessibleGuards = filterGuardsByUser(req.user, guards)

// Update guard - permission check
const guard = await getGuardById(id)
if (!guardBelongsToUser(req.user, guard)) {
  return 403 "Forbidden"
}
```

---

## Database Schema

### Guard Table
```sql
CREATE TABLE guards (
  id SERIAL PRIMARY KEY,
  name VARCHAR(255) NOT NULL,
  pin VARCHAR(255) NOT NULL,
  role VARCHAR(50) DEFAULT 'guard',
  supervisorId INTEGER,
  isActive BOOLEAN DEFAULT true,
  assignedCheckpoints JSONB DEFAULT '[]'::jsonb,
  checkpointResetDates JSONB DEFAULT '{}'::jsonb,
  pinResetToken VARCHAR(255),
  pinResetTokenExpiry TIMESTAMP
);
```

### Field Details

**name** (VARCHAR):
- Guard's full name
- Used as username for login
- Case-insensitive matching
- Example: "John Doe"

**pin** (VARCHAR):
- Bcrypt hash of 4-digit PIN
- Never stored in plaintext
- Example: `$2b$10$SHfi92cH0P1Cr...`

**role** (VARCHAR):
- Always "guard"
- Used in JWT token for authorization

**supervisorId** (INTEGER):
- Foreign key to Admins table
- Required field
- Determines which supervisor manages this guard

**isActive** (BOOLEAN):
- `true`: Guard can login
- `false`: Guard is "deleted" (soft delete)
- Guards with `isActive=false` cannot login

**assignedCheckpoints** (JSONB):
- Array of checkpoint IDs
- Determines guard's patrol route
- Example: `[1, 2, 3, 5, 8]`

**checkpointResetDates** (JSONB):
- Tracks when each checkpoint resets for this guard
- Format: `{ "1": "2024-01-01T00:00:00Z", "2": "2024-01-02T00:00:00Z" }`
- Used to determine completion status

**pinResetToken** (VARCHAR):
- 6-digit token for PIN resets
- Null when no reset in progress
- Example: "487293"

**pinResetTokenExpiry** (TIMESTAMP):
- When the reset token expires
- 30 minutes from token generation
- Example: "2024-01-01T12:30:00Z"

---

## API Endpoints

### Guard Login
```http
POST /api/auth/guard/login
Content-Type: application/json

{
  "username": "John Doe",
  "pin": "1234"
}
```

**Success (200)**:
```json
{
  "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "role": "guard",
  "guardName": "John Doe"
}
```

**Errors**:
- `400`: Missing username or PIN
- `401`: Invalid username or PIN
- `401`: Account removed (isActive = false)

---

### Create Guard
```http
POST /api/guards
Authorization: Bearer {admin_or_supervisor_token}
Content-Type: application/json

{
  "name": "John Doe",
  "pin": "1234",
  "supervisorId": 2
}
```

**Success (201)**:
```json
{
  "id": 5,
  "name": "John Doe",
  "role": "guard",
  "assignedCheckpoints": []
}
```

**Errors**:
- `400`: Name is required
- `400`: PIN must be 4 digits
- `400`: Supervisor assignment required
- `401`: Unauthorized (no token)
- `403`: Forbidden (supervisor creating for another supervisor)

---

### List Guards
```http
GET /api/guards
Authorization: Bearer {admin_or_supervisor_token}
```

**Success (200)**:
```json
[
  {
    "id": 1,
    "name": "John Doe",
    "role": "guard",
    "supervisorId": 2,
    "assignedCheckpoints": [1, 2, 3],
    "completedCheckpoints": [1, 3]
  },
  {
    "id": 2,
    "name": "Jane Smith",
    "role": "guard",
    "supervisorId": 2,
    "assignedCheckpoints": [2, 4, 5],
    "completedCheckpoints": [2, 4]
  }
]
```

**Note**: 
- Supervisors only see their own guards
- Admins see all guards

---

### Update Guard
```http
PUT /api/guards/{id}
Authorization: Bearer {admin_or_supervisor_token}
Content-Type: application/json

{
  "name": "John Doe Updated",
  "pin": "5678",
  "supervisorId": 3
}
```

**Success (200)**:
```json
{
  "id": 1,
  "name": "John Doe Updated",
  "role": "guard",
  "supervisorId": 3
}
```

**Errors**:
- `400`: Name, PIN or supervisor required
- `403`: Forbidden (supervisor updating another's guard)
- `404`: Guard not found

**Note**: All fields optional, only provided fields updated

---

### Delete Guard (Soft Delete)
```http
DELETE /api/guards/{id}
Authorization: Bearer {admin_or_supervisor_token}
```

**Success (200)**:
```json
{
  "message": "Guard deleted successfully"
}
```

**What happens**:
- Sets `isActive = false`
- Guard cannot login anymore
- Data preserved in database

**Errors**:
- `403`: Forbidden (supervisor deleting another's guard)
- `404`: Guard not found

---

### Request PIN Reset Token
```http
POST /api/auth/guard/request-pin-reset
Authorization: Bearer {admin_or_supervisor_token}
Content-Type: application/json

{
  "guardId": 5
}
```

**Success (200)**:
```json
{
  "message": "PIN reset token generated for John Doe. Expires in 30 minutes",
  "token": "487293",
  "guardName": "John Doe",
  "expiresAt": "2024-01-01T12:30:00Z"
}
```

**What happens**:
- Generates 6-digit random token
- Saves to guard record
- Sets 30-minute expiry
- Sends email to requesting admin
- Returns token (admin shares with guard)

**Errors**:
- `400`: guardId required
- `400`: Guard account inactive
- `401`: Unauthorized
- `403`: Forbidden (supervisor resetting another's guard)
- `404`: Guard not found

---

### Reset PIN (By Guard)
```http
POST /api/auth/guard/reset-pin
Content-Type: application/json

{
  "username": "John Doe",
  "token": "487293",
  "newPin": "5678"
}
```

**Success (200)**:
```json
{
  "message": "PIN updated successfully. You can now sign in."
}
```

**What happens**:
- Validates token matches
- Checks token not expired
- Hashes new PIN
- Updates guard record
- Clears token (single-use)

**Errors**:
- `400`: Username, token and newPin required
- `400`: PIN must be exactly 4 digits
- `400`: Invalid username or token
- `400`: Account inactive
- `400`: Token expired

---

### Assign Checkpoints
```http
PUT /api/guards/{id}/checkpoints
Authorization: Bearer {admin_or_supervisor_token}
Content-Type: application/json

{
  "checkpointIds": [1, 2, 3, 5, 8]
}
```

**Success (200)**:
```json
{
  "message": "Checkpoints assigned successfully"
}
```

**What happens**:
- Replaces guard's `assignedCheckpoints` array
- Guard can now scan these checkpoints
- Clears completion status for new assignment

**Errors**:
- `400`: checkpointIds array required
- `403`: Forbidden (supervisor updating another's guard)
- `404`: Guard not found

---

## Frontend Components

### GuardLogin.jsx
**Purpose**: Guard login page with username + PIN pad

**Features**:
- Username text input
- Visual 4-digit PIN pad with dots
- On-screen numpad (1-9, 0, C, ⌫)
- Keyboard support
- Auto-submit when 4 digits entered
- Error messages
- "Forgot PIN?" link

**Location**: `/guard-login`

**Props**: None (standalone page)

---

### GuardResetPin.jsx
**Purpose**: Guard PIN reset with token

**Features**:
- 2-step process:
  1. Enter username + 6-digit token
  2. Enter new 4-digit PIN
- Visual PIN pad (same as login)
- Token validation
- Success confirmation
- "Back to sign in" navigation

**Location**: `/guard-reset-pin`

**Props**: None (standalone page)

---

### Guards.jsx (Supervisor View)
**Purpose**: Supervisor's guard management interface

**Features**:
- Create new guards (name + PIN)
- List of assigned guards
- Edit guard (name, PIN)
- Delete guard
- Checkpoint assignment (separate UI)

**Location**: `/guards` (when logged in as supervisor)

**UI Layout**:
- Left: Create guard form
- Right: List of guards with actions

---

### Guards.jsx (Admin View)
**Purpose**: Admin's staff management (guards not shown here)

**Features**:
- Invite admins and supervisors
- Manage admin accounts
- Guards are managed through separate interface

**Location**: `/guards` (when logged in as admin/super-admin)

**Note**: Admins manage guards through API calls, not dedicated UI (by design - supervisors do day-to-day guard management)

---

## Security Features

### 1. PIN Security
- ✅ **Bcrypt hashing**: PINs never stored in plaintext
- ✅ **10 rounds**: Strong hashing cost
- ✅ **4-digit validation**: Client and server validation
- ✅ **No PIN in logs**: Only hash printed to console

### 2. Token Security
- ✅ **Random generation**: `crypto.randomBytes()` or `Math.random()`
- ✅ **Time-limited**: 30-minute expiry
- ✅ **Single-use**: Cleared after successful reset
- ✅ **Email to admin**: Token goes to admin, not guard (guard has no email)

### 3. Authentication
- ✅ **JWT tokens**: Stateless session management
- ✅ **8-hour expiry**: Reasonable session length
- ✅ **Role in token**: Authorization checks on every request
- ✅ **Bearer scheme**: Standard HTTP Authorization header

### 4. Access Control
- ✅ **Role-based**: Supervisor vs Admin vs Super-Admin
- ✅ **Guard filtering**: Supervisors see only their guards
- ✅ **Ownership checks**: Can't modify other supervisor's guards
- ✅ **Server-side**: All checks in backend, not just UI

### 5. Account Security
- ✅ **Soft deletes**: `isActive=false`, data preserved
- ✅ **Login blocking**: Inactive guards can't login
- ✅ **Case-insensitive**: Username matching prevents duplicates
- ✅ **No self-service reset**: Guards can't reset PIN without admin approval

---

## Common Workflows

### Workflow 1: Onboarding a New Guard

**Actors**: Supervisor, Guard

**Steps**:
1. **Supervisor logs in** to PatrolScan admin panel
2. **Navigate to Guards** page (`/guards`)
3. **Fill create form**:
   - Name: "John Doe"
   - PIN: "1234"
4. **Click "Create Guard"**
5. **Backend**:
   - Hashes PIN with bcrypt
   - Creates guard record
   - Assigns to supervisor
   - Returns success
6. **Supervisor shares credentials** with guard:
   - Username: "John Doe"
   - PIN: "1234"
7. **Guard downloads PWA** or visits login URL
8. **Guard logs in** with username + PIN
9. **Success**: Guard redirected to scanner

**Time**: ~2 minutes

---

### Workflow 2: Guard Forgets PIN

**Actors**: Guard, Supervisor, System

**Steps**:
1. **Guard contacts supervisor**: "I forgot my PIN"
2. **Supervisor logs in** to admin panel
3. **Navigate to Guards** page
4. **Click guard row** → "Reset PIN" action
5. **Backend**:
   - Generates 6-digit token (e.g., "487293")
   - Sets 30-minute expiry
   - Emails token to supervisor
   - Returns token to UI
6. **Supervisor receives email** with token
7. **Supervisor shares token** with guard:
   - In person: "Your reset code is 487293"
   - Or phone, secure message, etc.
8. **Guard opens reset page** (`/guard-reset-pin`)
9. **Guard enters**:
   - Username: "John Doe"
   - Token: "487293"
10. **Click "Continue"**
11. **Guard enters new PIN** on numpad (e.g., "5678")
12. **Backend**:
    - Validates token
    - Checks not expired
    - Hashes new PIN
    - Clears token
    - Returns success
13. **Guard sees success message**
14. **Guard logs in** with new PIN
15. **Success**: Guard can patrol again

**Time**: ~5 minutes

---

### Workflow 3: Assigning Patrol Route

**Actors**: Supervisor, System

**Steps**:
1. **Supervisor logs in**
2. **Navigate to Guards** or Checkpoints page
3. **Select guard** from list
4. **Choose checkpoints** to assign (e.g., Checkpoint 1, 2, 3, 5, 8)
5. **Click "Assign" or "Save"**
6. **Backend**:
   - Updates `assignedCheckpoints` array
   - Clears completion status
   - Returns success
7. **Guard's next scan**: Can only scan assigned checkpoints
8. **Dashboard updates**: Shows guard's assigned route

**Time**: ~1 minute

---

### Workflow 4: Deactivating a Guard

**Actors**: Supervisor

**Steps**:
1. **Supervisor logs in**
2. **Navigate to Guards** page
3. **Find guard** in list
4. **Click "Delete" or "Remove"**
5. **Confirm deletion**
6. **Backend**:
   - Sets `isActive = false` (soft delete)
   - Preserves all data
   - Returns success
7. **Guard removed from list**
8. **If guard tries to login**: "Account removed. Contact administrator"

**Time**: ~30 seconds

**Note**: Data preserved, can be reactivated by setting `isActive = true` in database

---

## Troubleshooting

### Issue: Guard Can't Login

**Symptoms**: "Invalid username or PIN" error

**Possible Causes**:
1. Wrong username (case matters initially)
2. Wrong PIN
3. Account deactivated (`isActive = false`)
4. Guard doesn't exist in database

**Debugging Steps**:
1. Check backend logs for "Guard found" vs "not found"
2. Verify guard exists in database: `SELECT * FROM guards WHERE name ILIKE '%John%'`
3. Check isActive status
4. Try PIN reset flow

**Solutions**:
- Username: Remind guard of exact name
- PIN: Use PIN reset flow
- Deactivated: Admin reactivates account
- Not found: Recreate guard account

---

### Issue: PIN Reset Token Not Working

**Symptoms**: "Invalid or expired token" or "Token has expired"

**Possible Causes**:
1. Token expired (> 30 minutes old)
2. Wrong token entered
3. Token already used
4. Username mismatch

**Debugging Steps**:
1. Check database: `SELECT pinResetToken, pinResetTokenExpiry FROM guards WHERE name = 'John Doe'`
2. Check current time vs expiry
3. Verify token matches exactly (6 digits)

**Solutions**:
- Expired: Generate new token
- Wrong token: Check email/UI for correct token
- Already used: Generate new token
- Username: Ensure exact name match

---

### Issue: Supervisor Can't See Guards

**Symptoms**: Guards list is empty

**Possible Causes**:
1. No guards created yet
2. Guards assigned to different supervisor
3. All guards deactivated

**Debugging Steps**:
1. Check database: `SELECT * FROM guards WHERE supervisorId = {supervisor_id}`
2. Verify supervisor ID: `SELECT id, email FROM admins WHERE role = 'supervisor'`
3. Check isActive status

**Solutions**:
- No guards: Create first guard
- Wrong supervisor: Admin reassigns guards
- Deactivated: Admin reactivates guards

---

## Best Practices

### For Administrators

1. **Assign meaningful names**: Use guards' real names for easy identification
2. **Secure PIN sharing**: Share PINs in person or via secure channel
3. **Regular audits**: Review guard access periodically
4. **Prompt deactivation**: Deactivate guards immediately when they leave
5. **Clear checkpoint assignments**: Assign logical patrol routes

### For Supervisors

1. **Document PINs securely**: Keep record of guards' PINs (encrypted)
2. **Quick response to resets**: Handle PIN reset requests promptly
3. **Monitor completions**: Check guard patrol completion regularly
4. **Update assignments**: Adjust checkpoint assignments as needed
5. **Training**: Ensure guards know how to use the system

### For Guards

1. **Memorize PIN**: Don't write PIN on device or paper
2. **Report issues quickly**: Contact supervisor if login fails
3. **Understand route**: Know which checkpoints to scan
4. **Keep device charged**: Ensure mobile device has battery
5. **Proper scanning**: Hold steady for QR code recognition

---

## Related Documentation

- **Admin System**: See `PHASE1-SUMMARY.md` for admin/supervisor account management
- **Password Reset**: See `PASSWORD-RESET-VERIFICATION.md` for admin password resets
- **Login**: See `LOGIN-CREDENTIALS.md` for admin login details
- **Profile**: See `PHASE2-SUMMARY.md` for admin profile management

---

## Summary

The Guards system provides a simplified, mobile-friendly authentication flow for field personnel:

✅ **No email required** - Guards use username + 4-digit PIN  
✅ **Supervisor-managed** - Each guard assigned to a supervisor  
✅ **Secure PIN handling** - Bcrypt hashing, never plaintext  
✅ **Easy reset flow** - Admin-approved token-based PIN reset  
✅ **Role-based access** - Guards filtered by supervisor ownership  
✅ **Soft deletes** - Guard data preserved when deactivated  
✅ **Mobile-optimized** - Visual PIN pad, auto-submit, touch-friendly  
✅ **Checkpoint assignments** - Guards limited to assigned patrol routes  

This design balances security (bcrypt, tokens, access control) with usability (no email, simple PIN, visual numpad) for field operations.
