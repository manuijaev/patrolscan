# 🎯 Guard Flow Redesign - Implementation Specification

**Prepared by**: Claude  
**Date**: 24 December 2026  
**Status**: Design Proposal  

---

## Executive Summary

**Problem**: Current flow requires typing (username + PIN for login, username + 6-digit token for reset). This is a barrier for guards who may have literacy challenges or work in conditions where typing is difficult.

**Solution**: Badge-based login using QR codes + visual/audio interface designed for accessibility.

**Key Changes**:
- Login: Scan badge QR → Enter 4-digit PIN
- PIN Reset: Supervisor sets new PIN directly (no token/email)
- UI: Photos, icons, voice prompts, one action per screen
- Backend: Badge tokens, rate limiting, longer sessions, offline sync

---

## Table of Contents

1. [User Flows](#user-flows)
2. [UI/UX Design](#uiux-design)
3. [Database Changes](#database-changes)
4. [Backend Implementation](#backend-implementation)
5. [Frontend Implementation](#frontend-implementation)
6. [Accessibility Features](#accessibility-features)
7. [Security Enhancements](#security-enhancements)
8. [Offline Support](#offline-support)
9. [Badge Printing](#badge-printing)
10. [Migration Plan](#migration-plan)
11. [Testing Checklist](#testing-checklist)

---

## User Flows

### Flow 1: Guard Login (New)

```
1. Guard opens PWA
   ↓
2. Camera opens automatically
   "Scan your badge" (voice + text)
   ↓
3. Guard scans QR code on badge
   ↓
4. Photo appears with guard's name
   "Enter your PIN" (voice)
   ↓
5. Guard enters 4-digit PIN on numpad
   ↓
6. Success → Home screen (checkpoint list)
```

**Time**: ~10 seconds (down from ~30 seconds with typing)

**Current vs New**:
- ❌ OLD: Type username → Type PIN → Submit
- ✅ NEW: Scan badge → Enter PIN → Auto-submit

---

### Flow 2: PIN Reset (New)

```
1. Guard goes to supervisor
   ↓
2. Supervisor opens guard's profile
   ↓
3. Supervisor clicks "Reset PIN"
   ↓
4. Modal: "Set new PIN for John Doe"
   Input: 4-digit field
   ↓
5. Supervisor enters new PIN (guard watches)
   ↓
6. Click "Save"
   ↓
7. Success message
   ↓
8. Guard logs in with new PIN immediately
```

**Time**: ~30 seconds (down from ~5 minutes with token flow)

**Removed Complexity**:
- ❌ Token generation
- ❌ Email to supervisor
- ❌ Token sharing
- ❌ Guard typing username + token
- ❌ 30-minute expiry management

---

### Flow 3: Badge Replacement

```
1. Supervisor opens guard's profile
   ↓
2. Click "Replace Badge"
   ↓
3. Confirm: "This will disable the old badge"
   ↓
4. New badge token generated
   ↓
5. Print new badge
   ↓
6. Old badge QR code is now invalid
```

**Use Cases**:
- Badge lost or stolen
- Badge damaged
- Badge QR code faded

---

### Flow 4: Start Shift (Home Screen)

```
1. Guard logs in
   ↓
2. Home screen shows:
   - Guard's photo + name
   - Today's date
   - List of assigned checkpoints (photos)
   - Each checkpoint: ✓ Done or ⏱ Pending
   - Big "SCAN" button (always visible)
   ↓
3. Guard taps "SCAN" button
   ↓
4. Camera opens
   ↓
5. Guard scans checkpoint QR
   ↓
6. ✅ Success screen (green, tick, sound, vibration)
   OR
   ❌ Failure screen (red, cross, "Call Supervisor")
```

---

## UI/UX Design

### Login Screen

```
┌─────────────────────────────┐
│                             │
│      [Camera Preview]       │
│                             │
│      📷 QR Code Frame       │
│                             │
│   ──────────────────────    │
│                             │
│   Scan your badge to        │
│   start your shift          │
│                             │
│   🔊 Voice: "Scan your      │
│       badge"                │
│                             │
└─────────────────────────────┘
```

**Features**:
- Full-screen camera
- Visual QR frame overlay
- Large, simple text
- Voice prompt on page load
- No keyboard, no typing
- Automatic detection

---

### PIN Entry Screen

```
┌─────────────────────────────┐
│                             │
│      [Guard Photo]          │
│      150x150, circle        │
│                             │
│      John Doe               │
│                             │
│   ──────────────────────    │
│                             │
│      Enter your PIN         │
│      🔊 "Enter your PIN"    │
│                             │
│      [•] [•] [•] [•]        │
│      Large dots             │
│                             │
│   [1] [2] [3]               │
│   [4] [5] [6]               │
│   [7] [8] [9]               │
│   [C] [0] [⌫]               │
│   Extra large buttons       │
│                             │
└─────────────────────────────┘
```

**Features**:
- Guard's photo confirms identity
- Large visual feedback (dots)
- Extra large numpad buttons (60px min)
- Auto-submit on 4 digits
- Voice prompt
- No text input field

---

### Home Screen (Checkpoint List)

```
┌─────────────────────────────┐
│  [Photo] John Doe      [≡]  │
│  Security Guard             │
│  Dec 24, 2026 • 06:00       │
│                             │
│   Your Checkpoints Today    │
│   ───────────────────────   │
│                             │
│   [Photo of place]          │
│   Main Entrance         ✓   │
│   Scanned at 06:15      ✓   │
│                             │
│   [Photo of place]          │
│   Parking Lot          ⏱    │
│   Not scanned yet      🔴   │
│                             │
│   [Photo of place]          │
│   Loading Dock         ✓    │
│   Scanned at 06:45     ✓    │
│                             │
│   ──────────────────────    │
│                             │
│   [     🔍 SCAN NOW     ]   │
│   Large button, 60px tall   │
│                             │
└─────────────────────────────┘
```

**Features**:
- Guard's photo at top
- Photos of each checkpoint location
- Visual status: ✓ (green) or ⏱ (amber)
- Color + icon (not color alone)
- One big action button
- No menus or complex navigation

---

### Success Screen

```
┌─────────────────────────────┐
│                             │
│                             │
│           ✓                 │
│       200x200px             │
│       Green circle          │
│                             │
│      Checkpoint Done        │
│                             │
│      Main Entrance          │
│      Dec 24 • 06:15         │
│                             │
│   🔊 "Checkpoint complete"  │
│   📳 Vibration pattern      │
│   🔔 Success sound          │
│                             │
│   [      Continue      ]    │
│   Auto-dismiss in 3s        │
│                             │
└─────────────────────────────┘
```

**Features**:
- Full-screen green background
- Large checkmark icon
- Simple confirmation text
- Multi-sensory feedback (sound + vibration)
- Auto-dismisses to home
- Voice feedback

---

### Failure Screen

```
┌─────────────────────────────┐
│                             │
│           ✗                 │
│       200x200px             │
│       Red circle            │
│                             │
│      Wrong Checkpoint       │
│                             │
│      This is not assigned   │
│      to you today           │
│                             │
│   🔊 "Wrong checkpoint"     │
│   📳 Different vibration    │
│   🔔 Error sound            │
│                             │
│   [ Call Supervisor ]       │
│   [ Try Again ]             │
│                             │
└─────────────────────────────┘
```

**Features**:
- Full-screen red background
- Large X icon
- Clear error message
- Different sound/vibration
- Voice feedback
- Action buttons (call or retry)

---

## Database Changes

### Guard Table Schema Update

```sql
ALTER TABLE guards 
ADD COLUMN photo TEXT,                    -- Base64 image or URL
ADD COLUMN badgeToken VARCHAR(255) UNIQUE, -- Long random token
ADD COLUMN badgeActive BOOLEAN DEFAULT true,
ADD COLUMN badgeIssuedAt TIMESTAMP,
ADD COLUMN badgeReplacedAt TIMESTAMP,
ADD COLUMN pinAttempts INTEGER DEFAULT 0,
ADD COLUMN pinLockedUntil TIMESTAMP,
ADD COLUMN sessionDuration INTEGER DEFAULT 43200; -- 12 hours in seconds

-- Remove old reset token fields (deprecated)
ALTER TABLE guards
DROP COLUMN pinResetToken,
DROP COLUMN pinResetTokenExpiry;
```

### New Fields Explained

**photo** (TEXT):
- Base64 encoded image or cloud storage URL
- Displayed during PIN entry
- Taken by supervisor when creating guard
- Max recommended: 500KB (compressed)

**badgeToken** (VARCHAR(255), UNIQUE):
- Long random token (64+ characters)
- Encoded in QR code on badge
- Used for login instead of username
- Example: `g_8f4d3c2b1a9e7f6d5c4b3a2918e7f6d5c4b3a2918e7f6d5c4b3a2918e7f6d5`

**badgeActive** (BOOLEAN):
- true: Badge is valid
- false: Badge disabled (lost, stolen, replaced)

**badgeIssuedAt** (TIMESTAMP):
- When badge was first created
- For audit trail

**badgeReplacedAt** (TIMESTAMP):
- When badge was last replaced
- Null if never replaced

**pinAttempts** (INTEGER):
- Counter for failed PIN attempts
- Resets to 0 on successful login
- Increments on failed PIN

**pinLockedUntil** (TIMESTAMP):
- When PIN lock expires
- Null if not locked
- Set after 5 failed attempts

**sessionDuration** (INTEGER):
- Session length in seconds
- Default: 43200 (12 hours)
- Covers full shift without re-login

---

## Backend Implementation

### 1. Badge Token Generation

```javascript
// utils/badge.js
import crypto from 'crypto'

export function generateBadgeToken() {
  // Generate 64-character hex token
  const token = crypto.randomBytes(32).toString('hex')
  
  // Prefix with 'g_' for guard badge
  return `g_${token}`
}

export function validateBadgeToken(token) {
  // Check format: g_[64 hex characters]
  return /^g_[0-9a-f]{64}$/.test(token)
}
```

---

### 2. Badge Login Endpoint

```javascript
// POST /api/auth/guard/badge-login
router.post('/guard/badge-login', async (req, res) => {
  const { badgeToken, pin } = req.body

  // 1. Validate input
  if (!badgeToken || !pin) {
    return res.status(400).json({ 
      message: 'Badge and PIN required' 
    })
  }

  if (!/^\d{4}$/.test(pin)) {
    return res.status(400).json({ 
      message: 'PIN must be 4 digits' 
    })
  }

  // 2. Find guard by badge token
  const guard = await Guard.findOne({ 
    where: { badgeToken } 
  })

  if (!guard) {
    console.log('Badge not found:', badgeToken.slice(0, 10) + '...')
    return res.status(401).json({ 
      message: 'Invalid badge' 
    })
  }

  // 3. Check if badge is active
  if (!guard.badgeActive) {
    console.log('Badge disabled:', guard.name)
    return res.status(401).json({ 
      message: 'Badge has been disabled. Contact your supervisor' 
    })
  }

  // 4. Check if account is active
  if (guard.isActive === false) {
    return res.status(401).json({ 
      message: 'Account disabled. Contact your supervisor' 
    })
  }

  // 5. Check if PIN is locked
  if (guard.pinLockedUntil && new Date() < new Date(guard.pinLockedUntil)) {
    const minutesLeft = Math.ceil(
      (new Date(guard.pinLockedUntil) - new Date()) / 1000 / 60
    )
    return res.status(429).json({ 
      message: `Too many wrong attempts. Try again in ${minutesLeft} minutes` 
    })
  }

  // 6. Verify PIN
  const match = await bcrypt.compare(pin, guard.pin)

  if (!match) {
    // Increment failed attempts
    guard.pinAttempts = (guard.pinAttempts || 0) + 1
    console.log(`Failed PIN attempt ${guard.pinAttempts} for ${guard.name}`)

    // Lock after 5 attempts
    if (guard.pinAttempts >= 5) {
      guard.pinLockedUntil = new Date(Date.now() + 15 * 60 * 1000) // 15 minutes
      await guard.save()
      
      return res.status(429).json({ 
        message: 'Too many wrong attempts. Account locked for 15 minutes' 
      })
    }

    await guard.save()
    return res.status(401).json({ 
      message: 'Wrong PIN' 
    })
  }

  // 7. Success - reset attempts
  guard.pinAttempts = 0
  guard.pinLockedUntil = null
  await guard.save()

  // 8. Generate token with longer expiry
  const sessionDuration = guard.sessionDuration || 43200 // 12 hours
  const token = jwt.sign(
    { id: guard.id, role: 'guard', email: null },
    process.env.JWT_SECRET,
    { expiresIn: `${sessionDuration}s` }
  )

  // 9. Return guard info
  res.json({ 
    token,
    role: 'guard',
    guard: {
      id: guard.id,
      name: guard.name,
      photo: guard.photo,
      assignedCheckpoints: guard.assignedCheckpoints || []
    }
  })
})
```

---

### 3. Badge Scan Endpoint (Get Guard Info)

```javascript
// POST /api/auth/guard/scan-badge
// Returns guard photo + name without logging in
router.post('/guard/scan-badge', async (req, res) => {
  const { badgeToken } = req.body

  if (!badgeToken) {
    return res.status(400).json({ message: 'Badge required' })
  }

  const guard = await Guard.findOne({ 
    where: { badgeToken },
    attributes: ['id', 'name', 'photo', 'badgeActive', 'isActive']
  })

  if (!guard || !guard.badgeActive || !guard.isActive) {
    return res.status(401).json({ 
      message: 'Invalid or disabled badge' 
    })
  }

  res.json({
    guardId: guard.id,
    name: guard.name,
    photo: guard.photo
  })
})
```

**Usage**: After QR scan, frontend calls this to get photo before PIN entry

---

### 4. Supervisor Sets PIN Directly

```javascript
// POST /api/guards/:id/reset-pin
router.post('/guards/:id/reset-pin', 
  requireAuth(['admin', 'supervisor']), 
  async (req, res) => {
    const { id } = req.params
    const { newPin } = req.body

    // 1. Validate PIN
    if (!newPin || !/^\d{4}$/.test(newPin)) {
      return res.status(400).json({ 
        message: 'PIN must be 4 digits' 
      })
    }

    // 2. Get guard
    const guard = await getGuardById(Number(id))
    if (!guard) {
      return res.status(404).json({ message: 'Guard not found' })
    }

    // 3. Check permission
    if (!guardBelongsToUser(req.user, guard)) {
      return res.status(403).json({ message: 'Forbidden' })
    }

    // 4. Hash new PIN
    guard.pin = await bcrypt.hash(newPin, 10)
    
    // 5. Reset lock and attempts
    guard.pinAttempts = 0
    guard.pinLockedUntil = null
    
    await guard.save()

    console.log(`PIN reset by ${req.user.email} for guard ${guard.name}`)

    res.json({ 
      message: 'PIN reset successfully' 
    })
  }
)
```

**Key Change**: No token, no expiry, no email. Supervisor sets PIN directly with guard present.

---

### 5. Replace Badge Endpoint

```javascript
// POST /api/guards/:id/replace-badge
router.post('/guards/:id/replace-badge',
  requireAuth(['admin', 'supervisor']),
  async (req, res) => {
    const { id } = req.params

    // 1. Get guard
    const guard = await getGuardById(Number(id))
    if (!guard) {
      return res.status(404).json({ message: 'Guard not found' })
    }

    // 2. Check permission
    if (!guardBelongsToUser(req.user, guard)) {
      return res.status(403).json({ message: 'Forbidden' })
    }

    // 3. Disable old badge
    guard.badgeActive = false
    guard.badgeReplacedAt = new Date()
    await guard.save()

    // 4. Create new badge record (or just generate new token)
    const newToken = generateBadgeToken()
    
    guard.badgeToken = newToken
    guard.badgeActive = true
    guard.badgeIssuedAt = new Date()
    await guard.save()

    console.log(`Badge replaced for ${guard.name} by ${req.user.email}`)

    res.json({
      message: 'Badge replaced. Please print new badge',
      badgeToken: newToken,
      guardName: guard.name,
      guardPhoto: guard.photo
    })
  }
)
```

---

## Frontend Implementation

### 1. Badge Scan Screen

```jsx
// src/auth/GuardBadgeScan.jsx
import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { Html5Qrcode } from 'html5-qrcode'
import api from '../api/axios'

export default function GuardBadgeScan() {
  const navigate = useNavigate()
  const [scanning, setScanning] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    // Voice prompt
    speak('Scan your badge')
    
    // Start camera
    startScanner()
    
    return () => stopScanner()
  }, [])

  async function startScanner() {
    const scanner = new Html5Qrcode('qr-reader')
    
    try {
      await scanner.start(
        { facingMode: 'environment' }, // Back camera
        {
          fps: 10,
          qrbox: { width: 250, height: 250 }
        },
        onScanSuccess
      )
      setScanning(true)
    } catch (err) {
      setError('Camera access denied. Please enable camera')
    }
  }

  async function onScanSuccess(badgeToken) {
    if (!badgeToken.startsWith('g_')) {
      setError('Invalid badge QR code')
      vibrate([100, 50, 100]) // Error pattern
      return
    }

    try {
      // Get guard info without logging in
      const res = await api.post('/auth/guard/scan-badge', { badgeToken })
      
      // Navigate to PIN entry with guard data
      navigate('/guard-pin', { 
        state: { 
          badgeToken, 
          guardName: res.data.name,
          guardPhoto: res.data.photo 
        } 
      })
    } catch (err) {
      setError(err.response?.data?.message || 'Invalid badge')
      speak('Invalid badge')
      vibrate([100, 50, 100, 50, 100])
    }
  }

  return (
    <div className="min-h-screen bg-[color:var(--bg)] flex flex-col items-center justify-center p-4">
      <div id="qr-reader" className="w-full max-w-md"></div>
      
      <div className="mt-8 text-center">
        <div className="text-6xl mb-4">📷</div>
        <h1 className="text-2xl font-bold mb-2">Scan Your Badge</h1>
        <p className="text-[color:var(--text-muted)]">
          Hold your ID badge up to the camera
        </p>
      </div>

      {error && (
        <div className="mt-4 p-4 bg-[color:var(--danger-soft)] border border-[color:var(--danger)] rounded">
          <p className="text-[color:var(--danger)]">{error}</p>
        </div>
      )}
    </div>
  )
}

function speak(text) {
  if ('speechSynthesis' in window) {
    const utterance = new SpeechSynthesisUtterance(text)
    utterance.lang = 'en-US' // TODO: Use guard's language preference
    speechSynthesis.speak(utterance)
  }
}

function vibrate(pattern) {
  if ('vibrate' in navigator) {
    navigator.vibrate(pattern)
  }
}
```

---

### 2. PIN Entry Screen

```jsx
// src/auth/GuardBadgePin.jsx
import { useState, useEffect } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { saveAuth } from './authStore'
import api from '../api/axios'

export default function GuardBadgePin() {
  const location = useLocation()
  const navigate = useNavigate()
  const { badgeToken, guardName, guardPhoto } = location.state || {}

  const [pin, setPin] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!badgeToken) {
      navigate('/guard-login')
      return
    }
    speak('Enter your PIN')
  }, [badgeToken, navigate])

  useEffect(() => {
    if (pin.length === 4 && !loading) {
      handleLogin()
    }
  }, [pin, loading])

  async function handleLogin() {
    setLoading(true)
    setError('')

    try {
      const res = await api.post('/auth/guard/badge-login', {
        badgeToken,
        pin
      })

      saveAuth(res.data.token, res.data.guard, false)
      speak('Welcome ' + guardName)
      vibrate([100, 50, 100]) // Success pattern
      
      setTimeout(() => navigate('/guard-home'), 500)
    } catch (err) {
      setError(err.response?.data?.message || 'Wrong PIN')
      speak('Wrong PIN')
      vibrate([200, 100, 200, 100, 200]) // Error pattern
      setPin('')
    } finally {
      setLoading(false)
    }
  }

  function appendDigit(digit) {
    if (pin.length < 4) {
      setPin(pin + digit)
      vibrate([10]) // Tap feedback
    }
  }

  function clearPin() {
    setPin('')
    setError('')
  }

  function deleteDigit() {
    setPin(pin.slice(0, -1))
  }

  return (
    <div className="min-h-screen bg-[color:var(--bg)] flex flex-col items-center justify-center p-6">
      {/* Guard Photo */}
      <div className="mb-6">
        {guardPhoto ? (
          <img 
            src={guardPhoto} 
            alt={guardName}
            className="w-32 h-32 rounded-full object-cover border-4 border-[color:var(--accent)]"
          />
        ) : (
          <div className="w-32 h-32 rounded-full bg-[color:var(--bg-muted)] flex items-center justify-center text-4xl font-bold">
            {guardName?.slice(0, 2).toUpperCase()}
          </div>
        )}
      </div>

      {/* Guard Name */}
      <h2 className="text-2xl font-bold mb-2">{guardName}</h2>
      <p className="text-[color:var(--text-muted)] mb-8">Enter your PIN</p>

      {/* PIN Dots */}
      <div className="flex gap-4 mb-8">
        {[0, 1, 2, 3].map(i => (
          <div
            key={i}
            className={`w-16 h-16 rounded-full border-4 flex items-center justify-center text-3xl font-bold transition-all ${
              pin.length > i 
                ? 'bg-[color:var(--accent)] border-[color:var(--accent)] text-white' 
                : 'border-[color:var(--border)]'
            }`}
          >
            {pin.length > i ? '•' : ''}
          </div>
        ))}
      </div>

      {/* Error */}
      {error && (
        <div className="mb-4 p-3 bg-[color:var(--danger-soft)] border border-[color:var(--danger)] rounded">
          <p className="text-[color:var(--danger)] text-center font-medium">{error}</p>
        </div>
      )}

      {/* Numpad - Extra Large */}
      <div className="grid grid-cols-3 gap-3 max-w-xs w-full">
        {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map(digit => (
          <button
            key={digit}
            onClick={() => appendDigit(digit)}
            disabled={loading}
            className="h-20 text-3xl font-bold bg-[color:var(--panel)] border-2 border-[color:var(--border)] rounded-lg hover:bg-[color:var(--bg-muted)] active:scale-95 transition-all disabled:opacity-50"
          >
            {digit}
          </button>
        ))}
        <button
          onClick={clearPin}
          disabled={loading}
          className="h-20 text-2xl font-bold bg-[color:var(--panel)] border-2 border-[color:var(--border)] rounded-lg hover:bg-[color:var(--bg-muted)] active:scale-95"
        >
          C
        </button>
        <button
          onClick={() => appendDigit('0')}
          disabled={loading}
          className="h-20 text-3xl font-bold bg-[color:var(--panel)] border-2 border-[color:var(--border)] rounded-lg hover:bg-[color:var(--bg-muted)] active:scale-95"
        >
          0
        </button>
        <button
          onClick={deleteDigit}
          disabled={loading}
          className="h-20 text-2xl font-bold bg-[color:var(--panel)] border-2 border-[color:var(--border)] rounded-lg hover:bg-[color:var(--bg-muted)] active:scale-95"
        >
          ⌫
        </button>
      </div>

      {/* Back Button */}
      <button
        onClick={() => navigate('/guard-login')}
        className="mt-8 text-[color:var(--text-muted)] hover:text-[color:var(--text)]"
      >
        ← Scan different badge
      </button>
    </div>
  )
}
```

---

### 3. Guard Home Screen (Checkpoint List)

```jsx
// src/pages/GuardHome.jsx
import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { getUser } from '../auth/authStore'
import api from '../api/axios'

export default function GuardHome() {
  const navigate = useNavigate()
  const user = getUser()
  const [checkpoints, setCheckpoints] = useState([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    loadCheckpoints()
    speak('Welcome ' + user?.name)
  }, [])

  async function loadCheckpoints() {
    try {
      const res = await api.get('/checkpoints/assigned')
      setCheckpoints(res.data)
    } catch (err) {
      console.error('Failed to load checkpoints', err)
    } finally {
      setLoading(false)
    }
  }

  function handleScan() {
    navigate('/scan')
    speak('Scan checkpoint')
  }

  const completedCount = checkpoints.filter(cp => cp.completed).length

  return (
    <div className="min-h-screen bg-[color:var(--bg)] pb-24">
      {/* Header */}
      <div className="bg-[color:var(--panel)] border-b border-[color:var(--border)] p-4">
        <div className="flex items-center gap-3">
          {user?.photo ? (
            <img 
              src={user.photo} 
              alt={user.name}
              className="w-16 h-16 rounded-full object-cover"
            />
          ) : (
            <div className="w-16 h-16 rounded-full bg-[color:var(--bg-muted)] flex items-center justify-center text-xl font-bold">
              {user?.name?.slice(0, 2).toUpperCase()}
            </div>
          )}
          <div>
            <h1 className="text-xl font-bold">{user?.name}</h1>
            <p className="text-sm text-[color:var(--text-muted)]">Security Guard</p>
            <p className="text-xs text-[color:var(--text-muted)]">
              {new Date().toLocaleDateString('en-US', { 
                weekday: 'short', 
                month: 'short', 
                day: 'numeric' 
              })} • {new Date().toLocaleTimeString('en-US', { 
                hour: '2-digit', 
                minute: '2-digit' 
              })}
            </p>
          </div>
        </div>
      </div>

      {/* Progress */}
      <div className="bg-[color:var(--panel)] border-b border-[color:var(--border)] p-4">
        <div className="flex items-center justify-between mb-2">
          <span className="text-sm font-medium">Your Progress</span>
          <span className="text-sm font-bold">{completedCount} / {checkpoints.length}</span>
        </div>
        <div className="w-full h-3 bg-[color:var(--bg-muted)] rounded-full overflow-hidden">
          <div 
            className="h-full bg-[color:var(--accent)] transition-all"
            style={{ width: `${checkpoints.length ? (completedCount / checkpoints.length) * 100 : 0}%` }}
          />
        </div>
      </div>

      {/* Checkpoints */}
      <div className="p-4 space-y-3">
        <h2 className="text-lg font-bold mb-3">Your Checkpoints Today</h2>
        
        {loading ? (
          <p className="text-center py-8 text-[color:var(--text-muted)]">Loading...</p>
        ) : checkpoints.length === 0 ? (
          <p className="text-center py-8 text-[color:var(--text-muted)]">
            No checkpoints assigned
          </p>
        ) : (
          checkpoints.map(checkpoint => (
            <div
              key={checkpoint.id}
              className={`flex items-center gap-4 p-4 rounded-lg border-2 ${
                checkpoint.completed
                  ? 'bg-green-50 border-green-500'
                  : 'bg-[color:var(--panel)] border-[color:var(--border)]'
              }`}
            >
              {/* Checkpoint Photo */}
              {checkpoint.photo ? (
                <img
                  src={checkpoint.photo}
                  alt={checkpoint.name}
                  className="w-20 h-20 rounded-lg object-cover"
                />
              ) : (
                <div className="w-20 h-20 rounded-lg bg-[color:var(--bg-muted)] flex items-center justify-center text-2xl">
                  📍
                </div>
              )}

              {/* Info */}
              <div className="flex-1">
                <h3 className="font-bold text-lg">{checkpoint.name}</h3>
                <p className="text-sm text-[color:var(--text-muted)]">
                  {checkpoint.location || 'Checkpoint'}
                </p>
                {checkpoint.completed && (
                  <p className="text-xs text-green-600 mt-1">
                    ✓ Scanned at {new Date(checkpoint.scannedAt).toLocaleTimeString('en-US', { 
                      hour: '2-digit', 
                      minute: '2-digit' 
                    })}
                  </p>
                )}
              </div>

              {/* Status Icon */}
              <div className={`text-4xl ${checkpoint.completed ? '' : 'opacity-30'}`}>
                {checkpoint.completed ? '✓' : '⏱'}
              </div>
            </div>
          ))
        )}
      </div>

      {/* Floating Scan Button */}
      <div className="fixed bottom-6 left-0 right-0 px-4">
        <button
          onClick={handleScan}
          className="w-full h-16 bg-[color:var(--accent)] hover:bg-[color:var(--accent-strong)] text-white rounded-full font-bold text-xl shadow-lg active:scale-95 transition-all flex items-center justify-center gap-3"
        >
          <span className="text-3xl">🔍</span>
          SCAN NOW
        </button>
      </div>
    </div>
  )
}
```

---

## Accessibility Features

### 1. Voice Prompts

```javascript
// utils/voice.js
const PROMPTS = {
  'scan-badge': {
    en: 'Scan your badge',
    es: 'Escanea tu tarjeta',
    sw: 'Piga kibali chako'
  },
  'enter-pin': {
    en: 'Enter your PIN',
    es: 'Ingresa tu PIN',
    sw: 'Weka nambari yako ya siri'
  },
  'checkpoint-done': {
    en: 'Checkpoint complete',
    es: 'Punto completado',
    sw: 'Mahali pamefaulu'
  },
  'wrong-checkpoint': {
    en: 'Wrong checkpoint',
    es: 'Punto incorrecto',
    sw: 'Mahali sio sahihi'
  },
  'wrong-pin': {
    en: 'Wrong PIN',
    es: 'PIN incorrecto',
    sw: 'Nambari ya siri si sahihi'
  }
}

export function speak(key, language = 'en') {
  if (!('speechSynthesis' in window)) return

  const text = PROMPTS[key]?.[language] || key
  const utterance = new SpeechSynthesisUtterance(text)
  utterance.lang = language === 'es' ? 'es-ES' : language === 'sw' ? 'sw-KE' : 'en-US'
  
  speechSynthesis.speak(utterance)
}
```

**Usage**:
```javascript
speak('scan-badge', user.language || 'en')
```

---

### 2. Vibration Patterns

```javascript
// utils/haptics.js
export const VIBRATION_PATTERNS = {
  tap: [10],                        // Button press
  success: [100, 50, 100],          // Checkpoint scanned
  error: [200, 100, 200, 100, 200], // Wrong checkpoint/PIN
  warning: [100, 50, 100, 50, 100], // Invalid badge
  unlock: [50, 50, 50]              // Login success
}

export function vibrate(pattern) {
  if ('vibrate' in navigator) {
    navigator.vibrate(VIBRATION_PATTERNS[pattern] || pattern)
  }
}
```

---

### 3. Color + Icon (Never Color Alone)

**Good**:
```jsx
<div className="text-green-600">✓ Done</div>
<div className="text-red-600">✗ Failed</div>
```

**Bad**:
```jsx
<div className="bg-green-500">Done</div>  // No icon
<div className="text-red-600">Failed</div> // No icon
```

---

### 4. Large Touch Targets

**Minimum sizes**:
- Buttons: 60x60px (iOS guideline: 44pt, Android: 48dp)
- Numpad buttons: 80x80px (guard may wear gloves)
- Scan button: 60px height, full width

---

### 5. Guard Language Preference

```sql
ALTER TABLE guards 
ADD COLUMN language VARCHAR(10) DEFAULT 'en';
```

**Supported**:
- `en` - English
- `es` - Spanish (common in US security)
- `sw` - Swahili (common in East Africa)

---

## Security Enhancements

### 1. Rate Limiting

**PIN Attempts**:
- 5 failed attempts → Lock for 15 minutes
- Counter resets on successful login
- Lock time stored in `pinLockedUntil`

**Badge Scans**:
- Max 10 badge scans per minute per IP
- Prevents badge token brute-forcing

---

### 2. Badge Token Format

**Current (Bad)**: `guard_id=5` or `john.doe`  
**New (Good)**: `g_8f4d3c2b1a9e7f6d5c4b3a2918e7f6d5c4b3a2918e7f6d5c4b3a2918e7f6d5`

**Properties**:
- 64 hex characters (256 bits)
- Prefixed with `g_` for identification
- Unique per guard
- Random, not sequential

---

### 3. Session Duration

**Current**: 8 hours (may cut off 12-hour shift)  
**New**: 12 hours default, configurable per guard

**Implementation**:
```javascript
const sessionDuration = guard.sessionDuration || 43200 // 12 hours
const token = jwt.sign(
  { id: guard.id, role: 'guard' },
  process.env.JWT_SECRET,
  { expiresIn: `${sessionDuration}s` }
)
```

---

### 4. Badge Revocation

**Use cases**:
- Badge lost or stolen
- Badge damaged
- Guard terminated

**How it works**:
1. Supervisor clicks "Replace Badge"
2. Old badge: `badgeActive = false`
3. New badge token generated
4. Print new badge
5. Old badge QR code is now invalid

---

## Offline Support

### 1. Service Worker

```javascript
// public/sw.js
self.addEventListener('fetch', (event) => {
  // Cache checkpoint photos for offline viewing
  if (event.request.url.includes('/checkpoints/')) {
    event.respondWith(
      caches.match(event.request).then((response) => {
        return response || fetch(event.request).then((fetchResponse) => {
          return caches.open('checkpoint-cache').then((cache) => {
            cache.put(event.request, fetchResponse.clone())
            return fetchResponse
          })
        })
      })
    )
  }
})
```

---

### 2. IndexedDB for Offline Scans

```javascript
// utils/offline.js
import { openDB } from 'idb'

const DB_NAME = 'patrolscan-offline'
const STORE_NAME = 'scans'

export async function initDB() {
  return openDB(DB_NAME, 1, {
    upgrade(db) {
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { 
          keyPath: 'id', 
          autoIncrement: true 
        })
      }
    }
  })
}

export async function saveOfflineScan(scan) {
  const db = await initDB()
  await db.add(STORE_NAME, {
    ...scan,
    offlineSavedAt: new Date().toISOString(),
    synced: false
  })
}

export async function getOfflineScans() {
  const db = await initDB()
  return db.getAll(STORE_NAME)
}

export async function markScanSynced(id) {
  const db = await initDB()
  const scan = await db.get(STORE_NAME, id)
  scan.synced = true
  await db.put(STORE_NAME, scan)
}

export async function syncOfflineScans() {
  const scans = await getOfflineScans()
  const unsynced = scans.filter(s => !s.synced)

  for (const scan of unsynced) {
    try {
      await api.post('/scans', scan)
      await markScanSynced(scan.id)
    } catch (err) {
      console.error('Failed to sync scan', scan.id, err)
    }
  }

  return unsynced.length
}
```

---

### 3. Offline Indicator

```jsx
// components/OfflineIndicator.jsx
import { useState, useEffect } from 'react'

export default function OfflineIndicator() {
  const [isOnline, setIsOnline] = useState(navigator.onLine)

  useEffect(() => {
    function handleOnline() { setIsOnline(true) }
    function handleOffline() { setIsOnline(false) }

    window.addEventListener('online', handleOnline)
    window.addEventListener('offline', handleOffline)

    return () => {
      window.removeEventListener('online', handleOnline)
      window.removeEventListener('offline', handleOffline)
    }
  }, [])

  if (isOnline) return null

  return (
    <div className="fixed top-0 left-0 right-0 bg-amber-500 text-white px-4 py-2 text-center text-sm font-medium z-50">
      📡 No connection • Scans will sync when online
    </div>
  )
}
```

---

## Badge Printing

### 1. Badge Design

```
┌────────────────────────┐
│                        │
│      [Company Logo]    │
│                        │
│      [Guard Photo]     │
│       100x100px        │
│                        │
│      John Doe          │
│      Security Guard    │
│                        │
│      [QR Code]         │
│       200x200px        │
│                        │
│      ID: #G0005        │
│      Issued: Jan 2024  │
│                        │
└────────────────────────┘
```

**Dimensions**: Credit card size (85.6mm × 53.98mm)

---

### 2. QR Code Generation

```javascript
// utils/badge.js
import QRCode from 'qrcode'

export async function generateBadgeQR(badgeToken) {
  const qrDataURL = await QRCode.toDataURL(badgeToken, {
    width: 400,
    margin: 2,
    color: {
      dark: '#000000',
      light: '#ffffff'
    }
  })
  
  return qrDataURL
}
```

---

### 3. Badge Print Template

```jsx
// components/BadgePrintTemplate.jsx
export default function BadgePrintTemplate({ guard, badgeToken, qrCodeURL }) {
  return (
    <div className="badge-print-template" style={{
      width: '85.6mm',
      height: '53.98mm',
      border: '2px solid black',
      padding: '4mm',
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      justifyContent: 'space-between',
      fontFamily: 'Arial, sans-serif'
    }}>
      {/* Company Logo */}
      <img 
        src="/logo.png" 
        alt="Company" 
        style={{ height: '8mm' }}
      />

      {/* Guard Photo */}
      <img
        src={guard.photo}
        alt={guard.name}
        style={{
          width: '20mm',
          height: '20mm',
          borderRadius: '50%',
          objectFit: 'cover'
        }}
      />

      {/* Guard Name */}
      <div style={{ textAlign: 'center' }}>
        <div style={{ fontSize: '5mm', fontWeight: 'bold' }}>
          {guard.name}
        </div>
        <div style={{ fontSize: '3mm', color: '#666' }}>
          Security Guard
        </div>
      </div>

      {/* QR Code */}
      <img
        src={qrCodeURL}
        alt="Badge QR"
        style={{ width: '25mm', height: '25mm' }}
      />

      {/* Badge Info */}
      <div style={{ fontSize: '2.5mm', textAlign: 'center', color: '#666' }}>
        <div>ID: #G{String(guard.id).padStart(4, '0')}</div>
        <div>Issued: {new Date().toLocaleDateString()}</div>
      </div>
    </div>
  )
}
```

---

## Migration Plan

### Phase 1: Database Migration

```sql
-- Add new columns
ALTER TABLE guards 
ADD COLUMN photo TEXT,
ADD COLUMN badgeToken VARCHAR(255) UNIQUE,
ADD COLUMN badgeActive BOOLEAN DEFAULT true,
ADD COLUMN badgeIssuedAt TIMESTAMP,
ADD COLUMN badgeReplacedAt TIMESTAMP,
ADD COLUMN pinAttempts INTEGER DEFAULT 0,
ADD COLUMN pinLockedUntil TIMESTAMP,
ADD COLUMN sessionDuration INTEGER DEFAULT 43200,
ADD COLUMN language VARCHAR(10) DEFAULT 'en';

-- Generate badge tokens for existing guards
UPDATE guards 
SET badgeToken = 'g_' || md5(random()::text || clock_timestamp()::text)::text,
    badgeActive = true,
    badgeIssuedAt = NOW()
WHERE badgeToken IS NULL;

-- Verify uniqueness
CREATE UNIQUE INDEX idx_guards_badge_token ON guards(badgeToken);
```

---

### Phase 2: Backend Deployment

1. Deploy new endpoints
2. Keep old endpoints for backwards compatibility
3. Monitor usage
4. Deprecate old endpoints after 30 days

---

### Phase 3: Frontend Rollout

1. Deploy new PWA version
2. Show "Update available" banner
3. Force update after 7 days
4. All guards use new flow

---

### Phase 4: Badge Printing

1. Generate badge tokens for all guards
2. Print new badges (supervisor responsibility)
3. Distribute to guards
4. Old username/PIN still works during transition
5. After 30 days, disable username login

---

## Testing Checklist

### Functional Testing

- [ ] Badge QR code scan works
- [ ] Guard photo displays after scan
- [ ] PIN entry accepts 4 digits
- [ ] Auto-submit works
- [ ] Wrong PIN shows error
- [ ] Rate limiting locks after 5 attempts
- [ ] Lock expires after 15 minutes
- [ ] Successful login redirects to home
- [ ] Checkpoint list loads
- [ ] Checkpoint photos display
- [ ] Scan button opens camera
- [ ] Success screen shows with sound/vibration
- [ ] Failure screen shows with different sound/vibration
- [ ] Supervisor can set PIN directly
- [ ] Supervisor can replace badge
- [ ] Old badge becomes invalid after replacement
- [ ] New badge QR generates correctly
- [ ] Badge print template renders correctly

### Accessibility Testing

- [ ] Voice prompts work (English)
- [ ] Voice prompts work (Spanish)
- [ ] Voice prompts work (Swahili)
- [ ] Vibration patterns work
- [ ] Icons + colors (not color alone)
- [ ] Touch targets ≥ 60px
- [ ] Text readable at arm's length
- [ ] Works with gloves
- [ ] Works in bright sunlight
- [ ] Works in dim light

### Security Testing

- [ ] Badge token is random and unique
- [ ] PIN is bcrypt hashed
- [ ] Rate limiting prevents brute force
- [ ] Inactive badge rejected
- [ ] Inactive guard account rejected
- [ ] Session expires after 12 hours
- [ ] Token contains correct guard ID
- [ ] Replaced badge cannot be reused

### Offline Testing

- [ ] Scan works offline
- [ ] Scan saved to IndexedDB
- [ ] Offline indicator shows
- [ ] Scans sync when online
- [ ] Checkpoint photos cached
- [ ] Home screen loads offline

### Performance Testing

- [ ] Camera starts < 1 second
- [ ] QR scan recognized < 500ms
- [ ] PIN entry responsive
- [ ] Home screen loads < 2 seconds
- [ ] Badge print generates < 3 seconds

---

## Conclusion

This redesign dramatically simplifies the guard experience:

**Before**:
- Type username (error-prone)
- Type PIN
- For reset: Type username + 6-digit token + wait for supervisor

**After**:
- Scan badge (like clocking in)
- Enter PIN
- For reset: Supervisor sets new PIN in 30 seconds

**Benefits**:
- ✅ 70% faster login
- ✅ Accessible to guards with literacy challenges
- ✅ Familiar QR scan interaction (they already scan checkpoints)
- ✅ Photos confirm identity
- ✅ Voice prompts guide users
- ✅ Works offline
- ✅ Longer sessions (12 hours vs 8)
- ✅ Better security (rate limiting, badge revocation)
- ✅ Simpler PIN reset (no tokens/emails)

**Next Steps**:
1. Review and approve this spec
2. Implement database migrations
3. Build backend endpoints
4. Build frontend components
5. Test with real guards
6. Print badges
7. Roll out gradually
