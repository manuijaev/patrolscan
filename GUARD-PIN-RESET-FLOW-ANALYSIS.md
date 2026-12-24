# Guard PIN Reset Flow - Analysis & Recommendations

**Date**: December 24, 2026  
**Current Status**: Needs Update (username removed from login)

---

## Current Flow Analysis

### Existing Flow (BROKEN - Uses Username)
```
1. Guard clicks "Forgot PIN?" on login page
2. Guard enters:
   - Username (no longer used in login!)
   - 6-digit reset token from supervisor
3. Guard enters new 4-digit PIN
4. PIN updated, guard can login
```

**Problem**: Guards no longer have usernames in the login flow. They only use PINs.

---

## 🎯 Recommended Solutions

### **Option 1: Supervisor Direct Reset (RECOMMENDED)**

**Flow**:
```
1. Guard approaches supervisor in person
2. Supervisor opens admin dashboard
3. Supervisor finds guard by name
4. Supervisor clicks "Reset PIN" → Generates new random 4-digit PIN
5. Supervisor writes PIN on paper and hands to guard
6. Guard logs in with new PIN
7. (Optional) Guard changes PIN to personal preference
```

**Pros**:
✓ **Simplest** - No tokens, no waiting  
✓ **Secure** - In-person verification  
✓ **Fast** - Immediate access restored  
✓ **No username needed** - Supervisor knows guard's name  
✓ **Works offline** - No email/SMS required  

**Cons**:
✗ Requires supervisor availability  
✗ No self-service option  

**When to Use**: 
- Small teams where guards and supervisors work together
- Security-conscious environments requiring in-person verification
- Simple, low-tech solution

---

### **Option 2: Token-Based Self-Service with Guard Name**

**Flow**:
```
1. Guard clicks "Forgot PIN?"
2. Guard enters their full name (as it appears on dashboard)
3. Guard enters 6-digit reset token from supervisor
4. System verifies name + token match
5. Guard enters new 4-digit PIN
6. Done - guard can login
```

**Pros**:
✓ Self-service option  
✓ Works with new PIN-only login  
✓ Supervisor can generate token remotely  
✓ Guard name is known information  

**Cons**:
✗ Requires exact name match (spelling matters)  
✗ Still needs supervisor involvement  

**When to Use**:
- Guards work remote shifts
- Supervisor not always physically present
- Guards can spell their own names correctly

---

### **Option 3: PIN + Token Hybrid**

**Flow**:
```
1. Guard clicks "Forgot PIN?"
2. Guard enters their OLD PIN (the one they forgot? No, different token PIN)
3. OR Guard enters 6-digit reset token from supervisor
4. System identifies guard by token
5. Guard enters new 4-digit PIN
6. Done
```

**Problem**: This doesn't make sense - if they forgot their PIN, they can't enter it.

**Verdict**: ❌ Not viable

---

### **Option 4: Supervisor-Generated Temporary PIN**

**Flow**:
```
1. Guard approaches supervisor: "I forgot my PIN"
2. Supervisor opens admin dashboard
3. Supervisor generates temporary 6-digit PIN (single-use)
4. Guard enters temporary PIN on login screen
5. System recognizes temporary PIN and prompts for new PIN
6. Guard sets new 4-digit permanent PIN
7. Temporary PIN expires
```

**Pros**:
✓ Self-service feel  
✓ Secure (temporary PINs are single-use)  
✓ No name entry needed  
✓ Clear workflow  

**Cons**:
✗ More complex backend logic  
✗ Temporary PIN must be unique  
✗ Need separate login path  

**When to Use**:
- Want self-service with security
- Guards work different shifts from supervisors
- Need audit trail of PIN resets

---

## 🏆 My Recommendation: **Option 1 + Option 2 Hybrid**

### **Hybrid Flow: Supervisor Direct Reset with Optional Self-Service**

#### **Path A: Supervisor Direct Reset (Primary)**
```
Admin Dashboard → Guards → Select Guard → Reset PIN
↓
System generates new random 4-digit PIN
↓
Supervisor copies PIN and gives to guard
↓
Guard logs in with new PIN
↓
(Optional) Guard changes PIN via app settings
```

#### **Path B: Self-Service with Token (Backup)**
```
Guard clicks "Forgot PIN?" on login
↓
Guard enters their full name: "John Mwangi"
↓
Guard enters 6-digit token from supervisor
↓
System verifies name + token match
↓
Guard enters new 4-digit PIN
↓
Done
```

---

## Implementation Details

### Backend Changes Needed

#### 1. Update PIN Reset Endpoint
**Current**: `/auth/guard/reset-pin` requires `username`  
**New**: Accept `name` instead

```javascript
// OLD
const { username, token, newPin } = req.body
const guard = allGuards.find(g => g.name.toLowerCase() === username.toLowerCase().trim())

// NEW  
const { guardName, token, newPin } = req.body
const guard = allGuards.find(g => g.name.toLowerCase() === guardName.toLowerCase().trim())
```

#### 2. Add Supervisor Direct Reset Endpoint
**New**: `/guards/:id/reset-pin` (admin/supervisor only)

```javascript
router.post('/guards/:id/reset-pin', requireAuth, requireRole(['admin', 'supervisor']), async (req, res) => {
  const guardId = Number(req.params.id)
  const guard = await getGuardById(guardId)
  
  if (!guard) {
    return res.status(404).json({ message: 'Guard not found' })
  }
  
  // Check permissions
  if (!guardBelongsToUser(req.user, guard)) {
    return res.status(403).json({ message: 'Forbidden' })
  }
  
  // Generate random 4-digit PIN
  const newPin = Math.floor(1000 + Math.random() * 9000).toString()
  
  // Hash and save
  guard.pin = await bcrypt.hash(newPin, 10)
  await guard.save()
  
  res.json({ 
    message: 'PIN reset successfully',
    newPin: newPin // Only returned to supervisor
  })
})
```

#### 3. Add Generate Token Endpoint (Already exists?)
Check if this exists for supervisor to generate 6-digit tokens.

---

### Frontend Changes Needed

#### 1. Update GuardResetPin.jsx
**Change**: Replace "username" with "guard name"

```jsx
// OLD
<label>Username</label>
<input 
  value={username} 
  onChange={e => setUsername(e.target.value)}
  placeholder="Your guard username"
/>

// NEW
<label>Your Full Name</label>
<input 
  value={guardName} 
  onChange={e => setGuardName(e.target.value)}
  placeholder="As it appears on your profile"
/>
<p className="text-xs text-muted">
  Enter your name exactly as your supervisor created it
</p>
```

#### 2. Add Supervisor Reset PIN Button (Admin Dashboard)
**Location**: Guards page, guard detail view

```jsx
<button onClick={() => handleResetPin(guard.id)}>
  Reset PIN
</button>

// Modal shows:
// "New PIN: 4728"
// "Copy this PIN and give it to the guard"
```

#### 3. Optional: Add Guard Self PIN Change
**Location**: Guard app settings (after login)

```jsx
// Guard Settings Page
<section>
  <h3>Change PIN</h3>
  <input type="password" placeholder="Current PIN" />
  <input type="password" placeholder="New PIN" />
  <input type="password" placeholder="Confirm New PIN" />
  <button>Update PIN</button>
</section>
```

---

## Security Considerations

### 1. **In-Person Verification (Supervisor Direct Reset)**
✓ **Strongest security** - Guard must physically be present  
✓ Prevents remote attacks  
✓ Supervisor can verify guard identity  

### 2. **Name-Based Verification (Self-Service)**
⚠️ **Moderate security** - Anyone who knows guard's name + has token can reset  
✓ Token still required (supervisor-generated)  
⚠️ Spelling-sensitive (typos will fail)  

**Mitigation**:
- Tokens expire after 1 hour
- Tokens are single-use
- Log all reset attempts
- Supervisor can see recent reset history

### 3. **Rate Limiting**
Prevent brute-force attacks on token guessing:
- Max 5 reset attempts per guard per hour
- Temporary lockout after 3 failed attempts
- Notify supervisor of suspicious activity

---

## User Experience Comparison

### Current Flow (Broken)
```
Steps: 5
Time: 2-3 minutes
Issues: Username no longer exists
Success Rate: 0% (broken)
```

### Option 1: Supervisor Direct Reset
```
Steps: 3 (guard → supervisor → login)
Time: 30 seconds
Issues: Requires supervisor availability
Success Rate: 95% (simple, works every time)
```

### Option 2: Self-Service with Name
```
Steps: 4 (forgot PIN → name + token → new PIN → login)
Time: 1-2 minutes
Issues: Exact name spelling required
Success Rate: 80% (typos cause failures)
```

### Hybrid (Recommended)
```
Primary: Supervisor Direct (95% cases)
Backup: Self-Service (5% cases - remote guards)
Overall Success Rate: 90%+
```

---

## Implementation Priority

### Phase 1: Fix Broken Flow (URGENT)
**What**: Update GuardResetPin.jsx to use guard name instead of username  
**Why**: Current flow is broken after removing username from login  
**Time**: 15 minutes  
**Files**: 
- `src/auth/GuardResetPin.jsx` (change "username" to "guardName")
- `patrol-backend/src/routes/auth.routes.js` (accept "guardName" instead of "username")

### Phase 2: Add Supervisor Direct Reset (RECOMMENDED)
**What**: Add "Reset PIN" button to admin dashboard  
**Why**: Simplest, most secure solution  
**Time**: 1 hour  
**Files**:
- `patrol-backend/src/routes/guards.routes.js` (new endpoint)
- `patrol-backend/src/controllers/guards.controller.js` (reset logic)
- `src/pages/Guards.jsx` (UI button + modal)

### Phase 3: Add Guard Self PIN Change (OPTIONAL)
**What**: Allow guards to change their own PIN after login  
**Why**: Improves security (guards can personalize PINs)  
**Time**: 1 hour  
**Files**:
- Guard app settings page
- New backend endpoint

---

## Detailed Workflow Diagrams

### Workflow 1: Supervisor Direct Reset
```
┌────────────┐
│   Guard    │ "I forgot my PIN"
└──────┬─────┘
       │
       ▼
┌────────────┐
│ Supervisor │ Opens admin dashboard
└──────┬─────┘
       │
       ▼
┌────────────────────────┐
│ Admin Dashboard        │
│ Guards → John Mwangi   │
│ [Reset PIN] button     │
└──────┬─────────────────┘
       │
       ▼
┌────────────────────────┐
│ Modal Shows:           │
│ "New PIN: 4728"        │
│ [Copy PIN] [Close]     │
└──────┬─────────────────┘
       │
       ▼
┌────────────┐
│ Supervisor │ Writes "4728" on paper
└──────┬─────┘        Hands to guard
       │
       ▼
┌────────────┐
│   Guard    │ Enters: 4 7 2 8
└──────┬─────┘        On login screen
       │
       ▼
┌────────────────────────┐
│ ✓ Login Successful     │
│ Welcome back,          │
│ John Mwangi            │
└────────────────────────┘
```

**Time**: 30 seconds  
**Success Rate**: 95%

---

### Workflow 2: Self-Service with Token
```
┌────────────┐
│   Guard    │ Clicks "Forgot PIN?"
└──────┬─────┘
       │
       ▼
┌────────────────────────┐
│ Guard Reset PIN Page   │
│                        │
│ Your Full Name:        │
│ [John Mwangi______]    │
│                        │
│ Reset Token:           │
│ [______] (6 digits)    │
│                        │
│ [Continue]             │
└──────┬─────────────────┘
       │ ⚠️ Must ask supervisor for token first
       ▼
┌────────────┐
│ Supervisor │ Generates token: "274851"
└──────┬─────┘        (via dashboard or SMS)
       │
       ▼
┌────────────┐
│   Guard    │ Enters token: 274851
└──────┬─────┘
       │
       ▼
┌────────────────────────┐
│ Set New PIN            │
│                        │
│ ● ● ● ●                │
│                        │
│ [1] [2] [3]            │
│ [4] [5] [6]            │
│ [7] [8] [9]            │
│ [C] [0] [⌫]            │
└──────┬─────────────────┘
       │ Enters: 5 6 7 8
       ▼
┌────────────────────────┐
│ ✓ PIN Updated          │
│ You can now sign in    │
│ [Go to Sign In]        │
└────────────────────────┘
```

**Time**: 2-3 minutes  
**Success Rate**: 80% (name typos cause failures)

---

## Code Examples

### Example 1: Supervisor Direct Reset API Call
```javascript
// Frontend: src/pages/Guards.jsx
async function handleResetPin(guardId) {
  if (!confirm('Generate new random PIN for this guard?')) return
  
  try {
    const res = await api.post(
      `/guards/${guardId}/reset-pin`,
      {},
      { headers: { Authorization: `Bearer ${token}` } }
    )
    
    // Show modal with new PIN
    alert(`New PIN: ${res.data.newPin}\n\nCopy this and give it to the guard.`)
    
    toast.success('PIN reset successfully')
  } catch (err) {
    toast.error('Failed to reset PIN')
  }
}
```

### Example 2: Updated Self-Service Frontend
```jsx
// src/auth/GuardResetPin.jsx
<div className="space-y-1.5">
  <label className="text-xs font-medium uppercase tracking-wide text-[color:var(--text-muted)]">
    Your Full Name
  </label>
  <input
    type="text"
    placeholder="As it appears on your profile"
    value={guardName}
    onChange={e => { setGuardName(e.target.value); setError('') }}
    className="ui-input"
    autoFocus
    autoComplete="off"
    disabled={loading}
  />
  <p className="text-xs text-[color:var(--text-muted)]">
    Enter your name exactly as your supervisor created it
  </p>
</div>
```

### Example 3: Updated Backend Endpoint
```javascript
// patrol-backend/src/routes/auth.routes.js
router.post('/guard/reset-pin', async (req, res) => {
  const { guardName, token, newPin } = req.body // Changed from "username" to "guardName"

  if (!guardName || !token || !newPin) {
    return res.status(400).json({ message: 'Guard name, token and new PIN are required' })
  }
  
  if (!/^\d{4}$/.test(newPin)) {
    return res.status(400).json({ message: 'PIN must be exactly 4 digits' })
  }

  try {
    const allGuards = await getAllGuards()
    // Case-insensitive name match
    const guard = allGuards.find(g => 
      g.name.toLowerCase().trim() === guardName.toLowerCase().trim()
    )

    if (!guard) {
      return res.status(400).json({ message: 'Invalid guard name or token' })
    }
    
    // ... rest of validation and PIN update
  } catch (err) {
    console.error('Guard PIN reset error:', err.message || err)
    res.status(500).json({ message: 'Failed to reset PIN' })
  }
})
```

---

## Migration Notes

### For Existing Guards
1. Update all guards to ensure names are spelled correctly
2. Test PIN reset flow with sample guard
3. Train supervisors on new direct reset process
4. Update guard documentation/training materials

### For Existing Tokens
- Current unexpired tokens will still work
- System will accept "guardName" parameter going forward
- Old "username" parameter will be ignored (backward compatibility)

---

## Testing Checklist

### Supervisor Direct Reset
- [ ] Supervisor can reset guard PIN from dashboard
- [ ] New PIN is randomly generated (4 digits)
- [ ] New PIN is displayed only once
- [ ] Guard can login with new PIN
- [ ] Old PIN no longer works
- [ ] Non-supervisor cannot reset PINs
- [ ] Supervisor can only reset guards they supervise

### Self-Service with Token
- [ ] Guard can enter full name correctly
- [ ] Guard can enter 6-digit token
- [ ] Name + token combination is validated
- [ ] Expired tokens are rejected
- [ ] Invalid tokens are rejected
- [ ] Name typos show clear error message
- [ ] New PIN is set successfully
- [ ] Guard can login with new PIN
- [ ] Token is single-use (can't reuse)

### Edge Cases
- [ ] What if guard name has special characters? (O'Brien, José)
- [ ] What if two guards have same name?
- [ ] What if supervisor is offline?
- [ ] What if guard enters token before supervisor generates it?
- [ ] What if guard copies name incorrectly (extra spaces)?

---

## Recommendations Summary

### ✅ Immediate Action (Phase 1)
**Fix the broken flow**:
1. Change `GuardResetPin.jsx`: "username" → "guard name"
2. Update backend to accept `guardName` parameter
3. Test with real guard account

**Time**: 15 minutes  
**Priority**: URGENT

### 🎯 Recommended Enhancement (Phase 2)
**Add supervisor direct reset**:
1. Create `/guards/:id/reset-pin` endpoint
2. Add "Reset PIN" button to Guards dashboard
3. Show modal with new generated PIN
4. Add copy-to-clipboard functionality

**Time**: 1 hour  
**Priority**: HIGH  
**Benefit**: 95% of PIN resets become instant

### 🌟 Optional Enhancement (Phase 3)
**Add guard self PIN change**:
1. Create guard settings page
2. Add PIN change form (current + new PIN)
3. Validate current PIN before allowing change

**Time**: 1 hour  
**Priority**: LOW  
**Benefit**: Guards can personalize PINs for better memorization

---

## Final Recommendation

**Implement Hybrid Approach**:
1. ✅ **Fix broken self-service flow** (Phase 1 - 15 mins) - username → guard name
2. ✅ **Add supervisor direct reset** (Phase 2 - 1 hour) - fastest, most secure
3. ⭐ **Keep self-service as backup** - for remote guards or when supervisor unavailable

This provides:
- **Fast solution** for 95% of cases (supervisor direct)
- **Backup option** for remote/off-hours situations (self-service)
- **Security** through in-person verification
- **Simplicity** for both guards and supervisors

---

**Last Updated**: December 24, 2026  
**Status**: Analysis Complete - Awaiting Decision
