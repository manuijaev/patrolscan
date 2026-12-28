import { useEffect, useState } from 'react'
import { toast } from 'react-hot-toast'
import api from '../api/axios'
import { getToken } from '../auth/authStore'
import LoadingSkeleton from '../components/ui/LoadingSkeleton'

export default function Settings() {
  const [patrolMode, setPatrolMode] = useState('FREE')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  
  // Schedule config
  const [startTime, setStartTime] = useState('06:00')
  const [endTime, setEndTime] = useState('18:00')
  const [frequencyMinutes, setFrequencyMinutes] = useState(60)
  const [graceMinutes, setGraceMinutes] = useState(10)
  const [previewSlots, setPreviewSlots] = useState(null)
  const [previewing, setPreviewing] = useState(false)
  
  // Local state for mode selection (before saving)
  const [selectedMode, setSelectedMode] = useState('FREE')

  useEffect(() => {
    loadSettings()
  }, [])
  
  useEffect(() => {
    // Auto-preview when schedule params change in SCHEDULED mode
    if (selectedMode === 'SCHEDULED') {
      const timer = setTimeout(() => {
        handlePreview()
      }, 500)
      return () => clearTimeout(timer)
    }
  }, [startTime, endTime, frequencyMinutes, selectedMode])

  async function loadSettings() {
    try {
      const token = getToken()
      
      // Load patrol mode
      const modeRes = await api.get('/settings/patrol-mode', {
        headers: { Authorization: `Bearer ${token}` }
      }).catch(() => ({ data: { patrolMode: 'FREE' } }))
      const currentMode = modeRes.data.patrolMode || 'FREE'
      setPatrolMode(currentMode)
      setSelectedMode(currentMode)
      
      // Load schedule config
      const configRes = await api.get('/settings/schedule-config', {
        headers: { Authorization: `Bearer ${token}` }
      })
      
      if (configRes.data.config) {
        setStartTime(configRes.data.config.startTime)
        setEndTime(configRes.data.config.endTime)
        setFrequencyMinutes(configRes.data.config.frequencyMinutes)
        setGraceMinutes(configRes.data.config.graceMinutes || 10)
        
        // Load preview if already in scheduled mode
        if (currentMode === 'SCHEDULED') {
          handlePreview()
        }
      }
    } catch (err) {
      console.error('Failed to load settings:', err)
    } finally {
      setLoading(false)
    }
  }

  async function handlePreview() {
    setPreviewing(true)
    try {
      const token = getToken()
      const res = await api.post('/settings/schedule-preview',
        { startTime, endTime, frequencyMinutes },
        { headers: { Authorization: `Bearer ${token}` }
      })
      setPreviewSlots(res.data)
      return res.data
    } catch (err) {
      const errors = err.response?.data?.errors || err.response?.data?.error
      if (Array.isArray(errors)) {
        errors.forEach(e => toast.error(e))
      } else if (errors) {
        toast.error(errors)
      }
      return null
    } finally {
      setPreviewing(false)
    }
  }

  async function handleSave() {
    setSaving(true)
    
    try {
      const token = getToken()
      
      // Build request payload
      const payload = {
        patrolMode: selectedMode
      }
      
      // Include schedule config if switching to SCHEDULED mode
      if (selectedMode === 'SCHEDULED') {
        payload.scheduleConfig = {
          startTime,
          endTime,
          frequencyMinutes,
          graceMinutes
        }
      }
      
      await api.put('/settings/patrol',
        payload,
        { headers: { Authorization: `Bearer ${token}` }}
      )
      
      setPatrolMode(selectedMode)
      toast.success(`Settings saved successfully`)
      setPreviewSlots(null)
    } catch (err) {
      const error = err.response?.data?.error || err.response?.data?.errors
      if (Array.isArray(error)) {
        error.forEach(e => toast.error(e))
      } else {
        toast.error(error || 'Failed to save settings')
      }
    } finally {
      setSaving(false)
    }
  }
  
  function handleDiscard() {
    // Reset to current saved values
    setSelectedMode(patrolMode)
    setPreviewSlots(null)
  }
  
  const hasUnsavedChanges = selectedMode !== patrolMode

  if (loading) {
    return <LoadingSkeleton variant="form" />
  }

  return (
    <div className="space-y-4 sm:space-y-6 pb-20">
      {/* Header */}
      <div>
        <h1 className="text-xl sm:text-2xl font-semibold mb-1">Settings</h1>
        <p className="text-xs sm:text-sm text-[color:var(--text-muted)]">
          Choose how guards patrol your site.
        </p>
      </div>

      {/* Patrol Mode Selection */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
        {/* Free Mode Card */}
        <label 
          className={`p-3 sm:p-4 rounded border-2 transition cursor-pointer ${
            selectedMode === 'FREE' 
              ? 'border-[color:var(--accent)] bg-[color:var(--accent-soft)]' 
              : 'border-[color:var(--border)] bg-[color:var(--panel)] hover:border-[color:var(--text-muted)]'
          }`}
        >
          <div className="flex items-center gap-2 sm:gap-3">
            <input
              type="radio"
              name="patrolMode"
              value="FREE"
              checked={selectedMode === 'FREE'}
              onChange={() => setSelectedMode('FREE')}
              className="w-4 h-4 accent-[color:var(--accent)] flex-shrink-0"
            />
            <div className="flex-1 min-w-0">
              <div className="font-semibold mb-0.5 text-sm sm:text-base">Free</div>
              <div className="text-xs sm:text-sm text-[color:var(--text-muted)]">
                Scan any time.
              </div>
            </div>
          </div>
        </label>

        {/* Scheduled Mode Card */}
        <label 
          className={`p-3 sm:p-4 rounded border-2 transition cursor-pointer ${
            selectedMode === 'SCHEDULED' 
              ? 'border-[color:var(--accent)] bg-[color:var(--accent-soft)]' 
              : 'border-[color:var(--border)] bg-[color:var(--panel)] hover:border-[color:var(--text-muted)]'
          }`}
        >
          <div className="flex items-center gap-2 sm:gap-3">
            <input
              type="radio"
              name="patrolMode"
              value="SCHEDULED"
              checked={selectedMode === 'SCHEDULED'}
              onChange={() => setSelectedMode('SCHEDULED')}
              className="w-4 h-4 accent-[color:var(--accent)] flex-shrink-0"
            />
            <div className="flex-1 min-w-0">
              <div className="font-semibold mb-0.5 text-sm sm:text-base">Scheduled</div>
              <div className="text-xs sm:text-sm text-[color:var(--text-muted)]">
                Scan in set time slots.
              </div>
            </div>
          </div>
        </label>
      </div>

      {/* Schedule Configuration (only show in Scheduled mode) */}
      {selectedMode === 'SCHEDULED' && (
        <div className="bg-[color:var(--panel)] border border-[color:var(--border)] rounded p-4 sm:p-6">
          {/* Title and slot count with Edit button */}
          <div className="mb-4 flex items-start justify-between gap-3">
            <div className="flex-1">
              <h2 className="text-base sm:text-lg font-semibold mb-1">
                {previewSlots ? `${previewSlots.totalSlots} patrol rounds a day` : 'Loading schedule...'}
              </h2>
            </div>
            <button
              onClick={handlePreview}
              disabled={previewing}
              className="flex-shrink-0 px-3 py-1.5 text-xs sm:text-sm font-medium rounded border border-[color:var(--border)]
                bg-[color:var(--bg)] text-[color:var(--text)] hover:bg-[color:var(--bg-muted)] transition disabled:opacity-50"
            >
              {previewing ? 'Refreshing...' : 'Refresh preview'}
            </button>
          </div>

          {/* Timeline visualization */}
          {previewSlots && (
            <div className="mb-6">
              <ScheduleTimeline 
                slots={previewSlots.slots}
              />
            </div>
          )}

          {/* Schedule inputs */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4 mb-4">
            <div>
              <label className="text-xs sm:text-sm text-[color:var(--text-muted)] mb-1 block">
                Start
              </label>
              <input
                type="time"
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                className="w-full rounded bg-[color:var(--bg-muted)] border border-[color:var(--border)] px-2 sm:px-3 py-2
                  focus:outline-none focus:border-[color:var(--accent)] text-xs sm:text-sm"
              />
            </div>
            <div>
              <label className="text-xs sm:text-sm text-[color:var(--text-muted)] mb-1 block">
                End
              </label>
              <input
                type="time"
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
                className="w-full rounded bg-[color:var(--bg-muted)] border border-[color:var(--border)] px-2 sm:px-3 py-2
                  focus:outline-none focus:border-[color:var(--accent)] text-xs sm:text-sm"
              />
            </div>
            <div>
              <label className="text-xs sm:text-sm text-[color:var(--text-muted)] mb-1 block">
                Round every
              </label>
              <select
                value={frequencyMinutes}
                onChange={(e) => setFrequencyMinutes(Number(e.target.value))}
                className="w-full rounded bg-[color:var(--bg-muted)] border border-[color:var(--border)] px-2 sm:px-3 py-2
                  focus:outline-none focus:border-[color:var(--accent)] text-xs sm:text-sm"
              >
                <option value={15}>15 min</option>
                <option value={30}>30 min</option>
                <option value={60}>60 min</option>
                <option value={90}>90 min</option>
                <option value={120}>2 hours</option>
                <option value={180}>3 hours</option>
                <option value={240}>4 hours</option>
              </select>
            </div>
            <div>
              <label className="text-xs sm:text-sm text-[color:var(--text-muted)] mb-1 block">
                Grace period
              </label>
              <select
                value={graceMinutes}
                onChange={(e) => setGraceMinutes(Number(e.target.value))}
                className="w-full rounded bg-[color:var(--bg-muted)] border border-[color:var(--border)] px-2 sm:px-3 py-2
                  focus:outline-none focus:border-[color:var(--accent)] text-xs sm:text-sm"
              >
                <option value={5}>5 min</option>
                <option value={10}>10 min</option>
                <option value={15}>15 min</option>
                <option value={20}>20 min</option>
                <option value={30}>30 min</option>
              </select>
            </div>
          </div>

          {/* Grace period explanation */}
          <p className="text-xs sm:text-sm text-[color:var(--text-muted)] mb-4">
            A scan up to {graceMinutes} minutes after a round ends counts as late.
          </p>
        </div>
      )}

      {/* Action Bar (only show if changes detected) */}
      {hasUnsavedChanges && (
        <div className="fixed bottom-0 left-0 right-0 bg-[color:var(--nav)] border-t border-[color:var(--border)] p-3 md:p-4 z-50">
          <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
            <p className="text-xs sm:text-sm text-[color:var(--nav-text)]">
              Applies to shifts and rounds that haven't started.
            </p>
            <div className="flex items-center gap-2 sm:gap-3 w-full sm:w-auto">
              <button
                onClick={handleDiscard}
                disabled={saving}
                className="flex-1 sm:flex-none px-3 sm:px-4 py-2 rounded border border-[color:var(--border)] text-[color:var(--nav-text)]
                  hover:bg-[color:var(--nav-hover)] transition text-xs sm:text-sm font-medium disabled:opacity-50"
              >
                Discard
              </button>
              <button
                onClick={handleSave}
                disabled={saving}
                className="flex-1 sm:flex-none px-4 sm:px-6 py-2 rounded bg-[color:var(--accent)] text-white
                  hover:bg-[color:var(--accent-strong)] transition text-xs sm:text-sm font-semibold disabled:opacity-50"
              >
                {saving ? 'Saving...' : (
                  <span className="hidden sm:inline">Save and switch to {selectedMode === 'FREE' ? 'Free' : 'Scheduled'}</span>
                )}
                {saving ? '' : (
                  <span className="sm:hidden">Save</span>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

// Timeline component to visualize schedule slots
function ScheduleTimeline({ slots }) {
  if (!slots || slots.length === 0) return null
  
  // Calculate visual positions (0-100%) based on 24-hour day
  const getPosition = (timeStr) => {
    const [h, m] = timeStr.split(':').map(Number)
    const totalMinutes = h * 60 + m
    return (totalMinutes / (24 * 60)) * 100
  }
  
  return (
    <div className="space-y-2">
      {/* Timeline bar with 24-hour scale */}
      <div className="relative h-8 bg-[color:var(--bg-muted)] rounded flex items-center px-0.5">
        {/* Individual slot blocks - each represents one patrol round */}
        {slots.map((slot, idx) => {
          const startPos = getPosition(slot.startTime)
          
          // Calculate width based on frequency (each slot gets equal visual width)
          // Use a small gap between blocks for visual separation
          const slotDuration = slots.length > 1 
            ? ((getPosition(slots[1].startTime) - getPosition(slots[0].startTime)) * 0.9) 
            : 2
          
          return (
            <div
              key={idx}
              className="absolute h-6 bg-[color:var(--accent)] rounded-sm"
              style={{
                left: `${startPos}%`,
                width: `${slotDuration}%`
              }}
              title={`Round ${idx + 1}: ${slot.startTime} - ${slot.endTime}`}
            />
          )
        })}
      </div>
      
      {/* Time labels - fixed 24-hour scale */}
      <div className="relative">
        <div className="flex justify-between text-xs text-[color:var(--text-muted)]">
          <span>00:00</span>
          <span className="hidden sm:inline">06:00</span>
          <span>12:00</span>
          <span className="hidden sm:inline">18:00</span>
          <span>24:00</span>
        </div>
      </div>
    </div>
  )
}
