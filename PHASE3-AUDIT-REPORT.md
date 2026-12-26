# Phase 3 Code Audit Report

**Date**: December 26, 2026  
**Auditor**: Code Review  
**Status**: Issues found requiring fixes

---

## 1. Timezone Conversion: ⚠️ CRITICAL ISSUE

### Problem
**Shift times are NOT properly converted between user input and database storage.**

### Current Flow
1. **Frontend form** (`CreateAssignmentModal.jsx`):
   - Uses `<input type="datetime-local">` 
   - Sends value directly to API (e.g., `"2026-12-26T06:00"`)
   - **This is LOCAL browser time, not Nairobi time!**

2. **Backend** (`assignments.controller.js`):
   - Receives: `startsAt: "2026-12-26T06:00"`
   - Creates: `const start = new Date(startsAt)`
   - **Interprets this as server local time (which may not be Nairobi)**

3. **Round generation** (`slot-to-round.js`):
   ```javascript
   currentDate.setHours(startH, startM, 0, 0)
   ```
   - **Uses local `setHours()` instead of `setUTCHours()`**
   - Slots are HH:MM Nairobi time, but `setHours()` applies them in server local time

### Impact
- ❌ **A guard in London creating a shift for 06:00 would create different UTC time than intended**
- ❌ **Round times don't match schedule slots correctly if server isn't in Nairobi TZ**
- ❌ **Grace period calculations could be wrong**

### Expected Behavior
- Frontend should send ISO 8601 with explicit timezone: `"2026-12-26T06:00:00+03:00"`
- Backend should convert to UTC for storage
- Round generation should use UTC timestamps consistently
- Display should convert back to Nairobi time

### Recommendation
**HIGH PRIORITY FIX NEEDED**
1. Add timezone handling to form submission
2. Store all timestamps as UTC in database
3. Use `setUTCHours()` in `slot-to-round.js`
4. Add timezone conversion utilities

---

## 2. Grace Period Scan Matching: ✅ CORRECT

### Question
"With 10-minute grace, which round gets a 07:05 scan if both 06:00 and 07:00 rounds need that checkpoint?"

### Answer: **06:00 round, marked late** ✅

### Code Analysis (`scan-matcher.js`, lines 55-108)

```javascript
// Check if scan time is within window (including grace)
const graceEnd = new Date(roundEnd.getTime() + round.graceMinutes * 60000)
if (scanTime < roundStart || scanTime >= graceEnd) {
  continue // Skip this round
}

// Mark as on-time or late
const isOnTime = scanTime < roundEnd

candidates.push({
  round,
  isOnTime,
  endsAt: roundEnd
})

// Sort by earliest endsAt
candidates.sort((a, b) => {
  if (a.isOwnRound !== b.isOwnRound) {
    return a.isOwnRound ? -1 : 1
  }
  return a.endsAt.getTime() - b.endsAt.getTime() // Earliest first
})
```

### Scenario Walkthrough
**Setup**:
- Round 1: 06:00-07:00 (grace until 07:10)
- Round 2: 07:00-08:00 (grace until 08:10)
- Scan at: 07:05

**Candidates found**:
1. Round 1 (06:00-07:00):
   - `scanTime (07:05) >= roundStart (06:00)` ✓
   - `scanTime (07:05) < graceEnd (07:10)` ✓
   - `isOnTime = scanTime (07:05) < roundEnd (07:00)` = FALSE (late)
   - `endsAt = 07:00`

2. Round 2 (07:00-08:00):
   - `scanTime (07:05) >= roundStart (07:00)` ✓
   - `scanTime (07:05) < graceEnd (08:10)` ✓
   - `isOnTime = scanTime (07:05) < roundEnd (08:00)` = TRUE (on-time)
   - `endsAt = 08:00`

**Sorting**:
- Both are own rounds (or both are open)
- Sort by `endsAt`: 07:00 < 08:00
- **Winner: Round 1 (06:00-07:00), marked LATE** ✅

### Verdict
**CORRECT IMPLEMENTATION** - Grace period behavior matches spec exactly.

---

## 3. Open Rounds & Expired Rounds: ⚠️ NOT IMPLEMENTED

### Open Rounds Generation

**Code exists** (`rounds.js`, line 97):
```javascript
export async function generateOpenRounds(adminId, scheduleConfig, startDate, endDate, transaction)
```

**BUT**: ❌ **Never called anywhere**

```bash
$ grep -r "generateOpenRounds" --include="*.js" --exclude-dir=node_modules
# Only definition found, no usage
```

### Expected Usage
According to spec:
> "A job running every few minutes closes expired rounds. 
> A daily job creates open rounds for today and tomorrow."

**Missing**: 
- ❌ No cron job setup
- ❌ No endpoint to trigger generation
- ❌ No automatic generation on schedule change

### Expired Rounds Closure

**Code exists** (`rounds.js`, line 246):
```javascript
export async function closeExpiredRounds() {
  const now = new Date()
  const expiredRounds = await PatrolRound.findAll({
    where: {
      status: 'pending',
      endsAt: { [Op.lt]: new Date(now.getTime() - 60 * 60000) }
    }
  })
  // ... updates to 'partial' or 'missed'
}
```

**BUT**: ❌ **Never called anywhere**

### Impact
- ❌ Open rounds (for SCHEDULED mode) don't exist
- ❌ Rounds stay "pending" forever after expiring
- ❌ Assignment status never updates to "partial" or "missed"
- ❌ Guards can't see expired rounds in their history

### Recommendation
**HIGH PRIORITY** - Implement background jobs:

1. **Cron job**: Close expired rounds every 5 minutes
2. **Cron job**: Generate open rounds daily at midnight
3. **Alternative**: Call `closeExpiredRounds()` on each scan or assignment query
4. **Alternative**: Manual endpoint for admin to trigger

---

## 4. Test Coverage: ❌ MISSING

### Requested Tests

#### A. Overlap Rejection ⚠️ Partially Implemented

**Code exists** (`assignments.controller.js`, line 70):
```javascript
const overlapping = await Assignment.findOne({
  where: {
    guardId,
    status: { [Op.ne]: 'cancelled' },
    [Op.or]: [{
      startsAt: { [Op.lt]: end },
      endsAt: { [Op.gt]: start }
    }]
  }
})

if (overlapping) {
  return res.status(400).json({
    error: 'Guard has an overlapping assignment',
    overlapping: { ... }
  })
}
```

**But**: ❌ **No automated test**

**Recommended Test**:
```javascript
test('Reject overlapping assignments', async () => {
  // Create assignment: Guard 1, 06:00-14:00
  const first = await createAssignment({
    guardId: 1,
    startsAt: '2026-12-26T06:00:00Z',
    endsAt: '2026-12-26T14:00:00Z'
  })
  
  // Try to create overlapping: Guard 1, 12:00-20:00
  const response = await createAssignment({
    guardId: 1,
    startsAt: '2026-12-26T12:00:00Z',
    endsAt: '2026-12-26T20:00:00Z'
  })
  
  expect(response.status).toBe(400)
  expect(response.body.error).toContain('overlapping')
})
```

#### B. Reassignment ❌ NO TESTS

**Code exists** (`assignments.controller.js`, line 357):
```javascript
export async function reassignAssignment(req, res) {
  // Ends current assignment at boundary
  // Creates new assignment for replacement guard
}
```

**Recommended Tests**:

**Test 1: Reassign before shift starts**
```javascript
test('Reassign upcoming assignment', async () => {
  // Create assignment for Guard 1, starts tomorrow
  const assignment = await createAssignment({
    guardId: 1,
    startsAt: tomorrow,
    status: 'upcoming'
  })
  
  // Reassign to Guard 2
  await reassignAssignment(assignment.id, { newGuardId: 2 })
  
  // Verify: Original cancelled, new created for Guard 2
  const original = await getAssignment(assignment.id)
  expect(original.status).toBe('cancelled')
  
  const newAssignment = await getAssignments({ guardId: 2 })
  expect(newAssignment[0].replacesAssignmentId).toBe(assignment.id)
})
```

**Test 2: Reassign during shift**
```javascript
test('Reassign in-progress assignment', async () => {
  // Create assignment: Guard 1, 06:00-14:00
  // Scan 2 checkpoints at 07:00
  const assignment = await createAssignmentWithScans()
  
  // Reassign to Guard 2 at 08:00
  await reassignAssignment(assignment.id, { 
    newGuardId: 2,
    notes: 'Guard 1 called in sick'
  })
  
  // Verify:
  // - Original assignment ends at 08:00
  // - Guard 1 keeps 2 completed scans
  // - New assignment for Guard 2 starts at 08:00
  // - Guard 2 gets remaining checkpoints
  
  const original = await getAssignment(assignment.id)
  expect(original.endsAt).toBe('08:00')
  expect(original.progress.completed).toBe(2)
  
  const newAssignment = await getAssignments({ guardId: 2 })
  expect(newAssignment[0].startsAt).toBe('08:00')
})
```

#### C. Grace Boundaries ❌ NO TESTS

**Recommended Tests**:

**Test 1: Scan on exact boundary**
```javascript
test('Scan exactly at round end counts for that round (late)', async () => {
  // Round: 07:00-08:00, grace 10 min
  // Scan at exactly 08:00
  
  const scan = await recordScan({
    checkpointId: 'cp-1',
    scannedAt: '2026-12-26T08:00:00Z'
  })
  
  expect(scan.roundInfo.roundId).toBe(round7to8.id)
  expect(scan.roundInfo.countedAs).toBe('late')
})
```

**Test 2: Scan at grace end**
```javascript
test('Scan at grace end is excluded', async () => {
  // Round: 07:00-08:00, grace 10 min
  // Scan at exactly 08:10
  
  const scan = await recordScan({
    scannedAt: '2026-12-26T08:10:00Z'
  })
  
  // Should match next round (08:00-09:00) as on-time
  expect(scan.roundInfo.roundId).toBe(round8to9.id)
  expect(scan.roundInfo.countedAs).toBe('on_time')
})
```

**Test 3: Late offline upload**
```javascript
test('Late offline scan changes round status', async () => {
  // Round closed as "missed" at 08:10
  // Offline scan uploaded at 10:00 with scannedAt=07:30
  
  const round = await getRound(roundId)
  expect(round.status).toBe('missed')
  
  await recordScan({
    scannedAt: '2026-12-26T07:30:00Z', // On-time
    receivedAt: '2026-12-26T10:00:00Z' // Late upload
  })
  
  const updatedRound = await getRound(roundId)
  expect(updatedRound.status).toBe('completed')
})
```

---

## 5. Command Center Integration: 💡 PROPOSAL

### Current State
- Dashboard (`/dashboard`) exists with live metrics
- Upcoming Assignments (`/assignments`) is a separate page
- No integration between them

### Proposed Integration

#### Option A: Add Assignments Panel to Dashboard (Recommended)

**Layout**:
```
┌─────────────────────────────────────────────────────────────┐
│ Command Center                                   [Refresh]   │
├─────────────────────────────────────────────────────────────┤
│ ┌──────┐ ┌──────┐ ┌──────┐ ┌──────┐                        │
│ │ 25   │ │  3   │ │  8   │ │  2   │   ← Metric tiles        │
│ │Patrols│ │Missed│ │Active│ │Incidents│                     │
│ └──────┘ └──────┘ └──────┘ └──────┘                        │
├─────────────────────────────────────────────────────────────┤
│ ┌─────────────────────┐ ┌───────────────────────────────┐  │
│ │ Live Scan Timeline  │ │ Active Assignments        [+] │  │ ← NEW
│ │                     │ │                               │  │
│ │ John • Gate A       │ │ ┌───────────────────────────┐ │  │
│ │ 10:30 Passed        │ │ │● in_progress  John Doe    │ │  │
│ │                     │ │ │  06:00-14:00              │ │  │
│ │ Mary • Lobby        │ │ │  ████████░░ 50% (12/24)   │ │  │
│ │ 10:28 Passed        │ │ └───────────────────────────┘ │  │
│ │                     │ │ ┌───────────────────────────┐ │  │
│ │ ...                 │ │ │● upcoming  Jane Smith     │ │  │
│ └─────────────────────┘ │ │  14:00-22:00              │ │  │
│                         │ │  Not started              │ │  │
│ ┌─────────────────────┐ │ └───────────────────────────┘ │  │
│ │ Attention           │ │                               │  │
│ │ No alerts           │ │ [View All Assignments →]      │  │
│ └─────────────────────┘ └───────────────────────────────┘  │
└─────────────────────────────────────────────────────────────┘
```

**Implementation**:

1. **Reuse AssignmentCard component**:
```jsx
// In Dashboard.jsx
import AssignmentCard from '../components/assignments/AssignmentCard'

// In the grid section
<div className="space-y-4">
  <Panel>
    <div className="mb-4 flex items-center justify-between">
      <h3 className="text-sm font-semibold">Active Assignments</h3>
      <div className="flex gap-2">
        <button onClick={() => navigate('/assignments')} className="text-xs text-[color:var(--accent)]">
          View All
        </button>
        <button onClick={() => setShowCreateModal(true)} className="text-xs text-[color:var(--accent)]">
          + New
        </button>
      </div>
    </div>
    
    {assignments.length === 0 ? (
      <p className="text-sm text-[color:var(--text-muted)]">
        No active assignments
      </p>
    ) : (
      <div className="space-y-3 max-h-96 overflow-y-auto">
        {assignments
          .filter(a => ['in_progress', 'upcoming'].includes(a.status))
          .slice(0, 5)  // Show top 5
          .map(assignment => (
            <AssignmentCard
              key={assignment.id}
              assignment={assignment}
              guards={guards}
              checkpoints={checkpoints}
              mode={patrolMode}
              compact={true}  // Add compact prop
              onCancel={handleCancel}
              onReassign={handleReassign}
              onRefresh={loadDashboardData}
            />
          ))}
      </div>
    )}
  </Panel>
</div>
```

2. **Add compact mode to AssignmentCard**:
```jsx
// In AssignmentCard.jsx
export default function AssignmentCard({ assignment, compact = false, ... }) {
  if (compact) {
    return (
      <div className="rounded-lg border border-[color:var(--border)] p-3">
        <div className="flex items-center justify-between mb-2">
          <span className="font-medium text-sm">{guardName}</span>
          <StatusBadge>{assignment.status}</StatusBadge>
        </div>
        <div className="text-xs text-[color:var(--text-muted)] mb-2">
          {formatTime(startDate)} - {formatTime(endDate)}
        </div>
        <div className="flex items-center gap-2">
          <div className="flex-1 bg-[color:var(--bg-muted)] rounded-full h-1.5">
            <div
              className={`h-1.5 rounded-full ${getStatusColor()}`}
              style={{ width: `${progress.percentage}%` }}
            />
          </div>
          <span className="text-xs font-medium">{progress.percentage}%</span>
        </div>
      </div>
    )
  }
  
  // Full card rendering...
}
```

3. **Share state management**:
```jsx
// Create shared hook
// src/hooks/useAssignments.js
export function useAssignments(autoRefresh = false) {
  const [assignments, setAssignments] = useState([])
  const [loading, setLoading] = useState(true)
  
  async function loadAssignments() {
    const token = getToken()
    const res = await api.get('/assignments', {
      headers: { Authorization: `Bearer ${token}` }
    })
    setAssignments(res.data.assignments || [])
    setLoading(false)
  }
  
  useEffect(() => {
    loadAssignments()
    if (autoRefresh) {
      const interval = setInterval(loadAssignments, 30000)
      return () => clearInterval(interval)
    }
  }, [autoRefresh])
  
  return { assignments, loading, reload: loadAssignments }
}

// Use in Dashboard.jsx
const { assignments } = useAssignments(true)

// Use in UpcomingAssignments.jsx
const { assignments, reload } = useAssignments(true)
```

#### Option B: Dashboard Tab System

Add tabs to Dashboard to switch between Overview and Assignments views:
```
┌─────────────────────────────────────────┐
│ [Overview] [Assignments] [Analytics]    │
└─────────────────────────────────────────┘
```

**Less recommended** - adds complexity and hides information.

#### Option C: Keep Separate (Current)

Dashboard shows metrics, Assignments page shows assignments.

**Pros**: Clean separation  
**Cons**: Requires extra click to see assignments

---

## Summary of Issues

| Issue | Severity | Status | Action Required |
|-------|----------|--------|-----------------|
| **Timezone conversion** | 🔴 CRITICAL | Broken | Fix immediately |
| **Grace period matching** | ✅ OK | Working | None |
| **Open rounds not generated** | 🟡 HIGH | Missing | Implement cron jobs |
| **Expired rounds not closed** | 🟡 HIGH | Missing | Implement cron jobs |
| **Missing tests** | 🟡 MEDIUM | None | Write test suite |
| **Dashboard integration** | 🔵 LOW | Proposal | Design decision |

---

## Recommendations

### Immediate (Before Phase 4)

1. **FIX TIMEZONE HANDLING** 🔴
   - Add timezone library (date-fns-tz or luxon)
   - Convert form times to UTC
   - Use UTC throughout backend
   - Display in Nairobi time on frontend

2. **IMPLEMENT BACKGROUND JOBS** 🟡
   - Option A: Use node-cron package
   - Option B: Separate cron script
   - Option C: Call on-demand (less ideal)

3. **ADD BASIC TESTS** 🟡
   - Overlap rejection
   - Grace boundaries
   - Reassignment flow

### Nice to Have (Phase 4)

4. **DASHBOARD INTEGRATION** 🔵
   - Implement Option A (add panel to dashboard)
   - Use compact AssignmentCard mode
   - Share data loading logic

---

## Code Quality Notes

✅ **Good**:
- Scan matching logic is correct and well-structured
- Assignment card UI is reusable
- Database schema is solid
- Transaction safety in place

⚠️ **Needs Improvement**:
- Timezone handling throughout
- Background job infrastructure
- Test coverage
- Error handling in some places

---

**Next Steps**: Address critical timezone issue before continuing Phase 3 or 4.
