import { useEffect, useMemo, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { toast } from 'react-hot-toast'
import api from '../../api/axios'
import { getToken } from '../../auth/authStore'

const CACHE_KEY = 'admin_notifications_cache_v3'
const STATE_KEY = 'admin_notifications_state_v3'
const QUEUE_KEY = 'admin_notifications_sync_queue_v3'
const CRITICAL_SOUND_URL = '/sounds/public/alert.mp3'
const STANDARD_SOUND_URL = '/sounds/public/notification-soft.mp3'

function readJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key)
    return raw ? JSON.parse(raw) : fallback
  } catch {
    return fallback
  }
}

function writeJson(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // ignore
  }
}

function formatTimeAgo(timeAgoMinutes) {
  if (timeAgoMinutes <= 0) return 'Just now'
  if (timeAgoMinutes < 60) return `${timeAgoMinutes}m ago`
  const hours = Math.floor(timeAgoMinutes / 60)
  if (hours < 24) return `${hours}h ago`
  const days = Math.floor(hours / 24)
  return `${days}d ago`
}

function canUseBrowserNotifications() {
  return typeof window !== 'undefined' && 'Notification' in window
}

export default function NotificationBell() {
  const navigate = useNavigate()
  const location = useLocation()
  const [open, setOpen] = useState(false)
  const [items, setItems] = useState(() => readJson(CACHE_KEY, []))
  const [filter, setFilter] = useState('all')
  const [lastUpdatedAt, setLastUpdatedAt] = useState(null)
  const panelRef = useRef(null)
  const previousUnreadIdsRef = useRef(new Set())
  const hasLoadedNotificationsRef = useRef(false)
  const popupQueueRef = useRef([])
  const popupQueueRunningRef = useRef(false)
  const criticalAudioRef = useRef(null)
  const standardAudioRef = useRef(null)

  const unreadCount = useMemo(
    () => items.filter(item => item.unread).length,
    [items]
  )

  const unreadBySeverity = useMemo(() => {
    return {
      critical: items.filter(i => i.unread && i.severity === 'critical').length,
      warning: items.filter(i => i.unread && i.severity === 'warning').length,
      other: items.filter(i => i.unread && i.severity === 'other').length,
    }
  }, [items])

  const filteredItems = useMemo(() => {
    if (filter === 'unread') return items.filter(item => item.unread)
    if (filter === 'critical') return items.filter(item => item.severity === 'critical')
    if (filter === 'warning') return items.filter(item => item.severity === 'warning')
    if (filter === 'other') return items.filter(item => item.severity === 'other')
    return items
  }, [items, filter])

  function getTypeLabel(type) {
    if (type === 'incident_reported') return 'Incident'
    if (type === 'repeated_location_failures') return 'Location'
    if (type === 'unauthorized_attempt') return 'Access'
    if (type === 'reassign_needed') return 'Assign'
    if (type === 'successful_scan') return 'Scan'
    return 'Alert'
  }

  function buildActionPath(item) {
    const action = item.action
    if (!action?.path) return null
    const params = action.params || {}
    const query = new URLSearchParams()

    if (params.guardId) query.set('highlightGuard', String(params.guardId))
    if (params.checkpointId) query.set('highlightCheckpoint', String(params.checkpointId))
    if (params.incidentId) query.set('incidentId', String(params.incidentId))

    const queryString = query.toString()
    if (queryString) {
      return `${action.path}?${queryString}`
    }
    return action.path
  }

  function getGroupKey(item) {
    const action = item.action || {}
    const guardId = action.params?.guardId || ''
    const checkpointId = action.params?.checkpointId || ''
    const incidentId = action.params?.incidentId || ''
    return `${item.type}::${item.title}::${item.severity}::${guardId}::${checkpointId}::${incidentId}`
  }

  function groupNotifications(notifications) {
    const groups = new Map()
    for (const item of notifications) {
      const key = getGroupKey(item)
      const existing = groups.get(key)
      if (!existing) {
        groups.set(key, { ...item, aggregateCount: 1 })
      } else {
        const latestTime = new Date(existing.time) > new Date(item.time) ? existing.time : item.time
        groups.set(key, {
          ...existing,
          unread: existing.unread || item.unread,
          acknowledged: existing.acknowledged && item.acknowledged,
          time: latestTime,
          timeAgoMinutes: Math.min(existing.timeAgoMinutes || 0, item.timeAgoMinutes || 0),
          aggregateCount: existing.aggregateCount + 1,
          detail:
            item.type === 'repeated_location_failures'
              ? existing.detail
              : `${existing.detail.split(' (x')[0]} (x${existing.aggregateCount + 1})`,
        })
      }
    }
    return [...groups.values()].sort((a, b) => new Date(b.time) - new Date(a.time))
  }

  function playCriticalFallbackTone() {
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext
      if (!AudioCtx) return
      const ctx = new AudioCtx()
      const now = ctx.currentTime
      const tone = (frequency, start, duration, gainValue) => {
        const osc = ctx.createOscillator()
        const gain = ctx.createGain()
        osc.type = 'triangle'
        osc.frequency.value = frequency
        gain.gain.value = 0.0001
        osc.connect(gain)
        gain.connect(ctx.destination)
        gain.gain.exponentialRampToValueAtTime(gainValue, start + 0.015)
        gain.gain.exponentialRampToValueAtTime(0.0001, start + duration)
        osc.start(start)
        osc.stop(start + duration + 0.02)
      }
      tone(880, now + 0.01, 0.12, 0.08)
      tone(1175, now + 0.16, 0.14, 0.07)
      setTimeout(() => ctx.close().catch(() => {}), 550)
    } catch {
      // no-op
    }
  }

  function playStandardFallbackTone() {
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext
      if (!AudioCtx) return
      const ctx = new AudioCtx()
      const now = ctx.currentTime
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.type = 'sine'
      osc.frequency.value = 720
      gain.gain.value = 0.0001
      osc.connect(gain)
      gain.connect(ctx.destination)
      gain.gain.exponentialRampToValueAtTime(0.05, now + 0.01)
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.1)
      osc.start(now + 0.01)
      osc.stop(now + 0.11)
      setTimeout(() => ctx.close().catch(() => {}), 250)
    } catch {
      // no-op
    }
  }

  function playCriticalNotificationSound() {
    try {
      const audio = criticalAudioRef.current
      if (!audio) return playCriticalFallbackTone()
      audio.currentTime = 0
      audio.volume = 0.8
      audio.play().catch(() => playCriticalFallbackTone())
    } catch {
      playCriticalFallbackTone()
    }
  }

  function playStandardNotificationSound() {
    try {
      const audio = standardAudioRef.current
      if (!audio) return playStandardFallbackTone()
      audio.currentTime = 0
      audio.volume = 0.55
      audio.play().catch(() => playStandardFallbackTone())
    } catch {
      playStandardFallbackTone()
    }
  }

  function getLocalState() {
    return readJson(STATE_KEY, { reads: [], acks: [], deletedIds: [], resetAt: null })
  }

  function saveLocalState(state) {
    writeJson(STATE_KEY, state)
  }

  function queueSyncAction(action) {
    const queue = readJson(QUEUE_KEY, [])
    queue.push(action)
    writeJson(QUEUE_KEY, queue)
  }

  async function flushSyncQueue() {
    const queue = readJson(QUEUE_KEY, [])
    if (!queue.length || !navigator.onLine) return

    const reads = []
    const acks = []
    const deletes = []
    let shouldResetAll = false
    for (const action of queue) {
      if (action.type === 'read' && action.id) reads.push(action.id)
      if (action.type === 'ack' && action.id) acks.push(action.id)
       if (action.type === 'delete' && action.id) deletes.push(action.id)
      if (action.type === 'read_all' && Array.isArray(action.ids)) {
        reads.push(...action.ids)
      }
      if (action.type === 'delete_all' && Array.isArray(action.ids)) {
        deletes.push(...action.ids)
      }
      if (action.type === 'reset_all') shouldResetAll = true
    }

    try {
      const token = getToken()
      await api.post(
        '/dashboard/notifications/state',
        { reads, acks, deletes, resetAll: shouldResetAll },
        { headers: { Authorization: `Bearer ${token}` } }
      )
      writeJson(QUEUE_KEY, [])
    } catch {
      // keep queue for retry
    }
  }

  function applyLocalStateToItems(serverItems) {
    const localState = getLocalState()
    const readSet = new Set(localState.reads || [])
    const ackSet = new Set(localState.acks || [])
    const deletedSet = new Set(localState.deletedIds || [])
    const resetAt = localState.resetAt ? new Date(localState.resetAt) : null
    return serverItems
      .filter(item => {
        if (deletedSet.has(item.id)) return false
        if (resetAt && new Date(item.time) <= resetAt) return false
        return true
      })
      .map(item => ({
        ...item,
        unread: !readSet.has(item.id) && item.unread !== false,
        acknowledged: ackSet.has(item.id) || !!item.acknowledged,
      }))
  }

  function markIdsRead(ids, syncNow = false) {
    if (!ids.length) return
    setItems(prev => prev.map(item => (ids.includes(item.id) ? { ...item, unread: false } : item)))
    const state = getLocalState()
    const reads = new Set(state.reads || [])
    ids.forEach(id => reads.add(id))
    saveLocalState({ ...state, reads: [...reads] })
    queueSyncAction({ type: 'read_all', ids })
    if (syncNow) {
      flushSyncQueue()
    }
  }

  function acknowledge(itemId) {
    const item = items.find(n => n.id === itemId)
    setItems(prev =>
      prev.map(n => (n.id === itemId ? { ...n, unread: false, acknowledged: true } : n))
    )
    const state = getLocalState()
    const reads = new Set(state.reads || [])
    const acks = new Set(state.acks || [])
    reads.add(itemId)
    acks.add(itemId)
    saveLocalState({ ...state, reads: [...reads], acks: [...acks] })
    queueSyncAction({ type: 'read', id: itemId })
    queueSyncAction({ type: 'ack', id: itemId })
    setOpen(false)
    flushSyncQueue()
    
    // For emergency alerts: write alertAcknowledged=true to DB
    // This persists the ack so it survives server restarts
    if (item?.type === 'emergency_alert') {
      // The notification id is in format "alert-{scanId}"
      const scanId = itemId.replace(/^alert-/, '')
      const token = getToken()
      api.post(`/scans/alerts/${scanId}/acknowledge`, {}, {
        headers: { Authorization: `Bearer ${token}` }
      }).catch(err => console.warn('Failed to persist alert ack:', err))
      
      const params = item.action?.params || {}
      const queryParams = new URLSearchParams({
        alertId: itemId,
        guardId: params.guardId || '',
        guardName: params.guardName || '',
        checkpointNames: params.checkpointNames || '',
        message: params.message || '',
        view: 'incidents'
      }).toString()
      navigate(`/reports?${queryParams}`)
    }
  }

  function deleteNotification(itemId) {
    setItems(prev => prev.filter(item => item.id !== itemId))
    const state = getLocalState()
    const reads = new Set(state.reads || [])
    const acks = new Set(state.acks || [])
    const deletedIds = new Set(state.deletedIds || [])
    reads.add(itemId)
    acks.add(itemId)
    deletedIds.add(itemId)
    saveLocalState({
      ...state,
      reads: [...reads],
      acks: [...acks],
      deletedIds: [...deletedIds],
    })
    queueSyncAction({ type: 'delete', id: itemId })
    flushSyncQueue()
  }

  function resetNotifications() {
    const nowIso = new Date().toISOString()
    setItems([])
    const state = getLocalState()
    saveLocalState({
      ...state,
      reads: [],
      acks: [],
      deletedIds: [],
      resetAt: nowIso,
    })
    queueSyncAction({ type: 'reset_all' })
    setOpen(false)
    flushSyncQueue()
    toast.success('Notifications reset')
  }

  function openNotification(item) {
    markIdsRead([item.id], true)
    
    // If this is an alert, navigate to /reports with incidents tab active
    if (item.type === 'emergency_alert') {
      const params = item.action?.params || {}
      const queryParams = new URLSearchParams({
        alertId: item.id,
        guardId: params.guardId || '',
        guardName: params.guardName || '',
        checkpointNames: params.checkpointNames || '',
        message: params.message || '',
        view: 'incidents'
      }).toString()
      setOpen(false)
      navigate(`/reports?${queryParams}`)
      return
    }
    
    // For incident notifications, go to /reports with incidents tab
    if (item.type === 'incident_reported') {
      const path = buildActionPath(item)
      setOpen(false)
      navigate(path?.replace('/reports', '/reports') || '/reports')
      return
    }
    
    const path = buildActionPath(item)
    if (path) {
      setOpen(false)
      navigate(path)
    }
  }

  function showIncomingPopup(item) {
    const toastId = `incoming-${item.id}`
    toast.custom(
      () => (
        <button
          onClick={() => {
            toast.dismiss(toastId)
            markIdsRead([item.id], true)
            // Emergency alerts go to /reports incidents tab
            if (item.type === 'emergency_alert') {
              const params = item.action?.params || {}
              const queryParams = new URLSearchParams({
                alertId: item.id,
                guardId: params.guardId || '',
                guardName: params.guardName || '',
                checkpointNames: params.checkpointNames || '',
                message: params.message || '',
                view: 'incidents'
              }).toString()
              navigate(`/reports?${queryParams}`)
              return
            }
            const path = buildActionPath(item)
            if (path) {
              navigate(path)
              return
            }
            setOpen(true)
            setFilter('all')
          }}
          className="notch-popup w-[min(92vw,420px)] rounded-xl bg-[color:var(--panel)] border border-[color:var(--border)] shadow-lg p-3 text-left transition-all hover:border-[color:var(--accent)]"
          style={{
            animation: 'notch-slide-down 0.4s cubic-bezier(0.16, 1, 0.3, 1)',
          }}
        >
          <div className="flex items-start gap-3">
            <div className="relative flex-shrink-0">
              <div className={`w-10 h-10 rounded-full flex items-center justify-center text-sm font-semibold ${
                item.severity === 'critical' 
                  ? 'bg-[color:var(--danger)] text-white' 
                  : item.severity === 'warning'
                  ? 'bg-amber-500 text-white'
                  : 'bg-[color:var(--accent)] text-white'
              }`}>
                {getTypeLabel(item.type).charAt(0)}
              </div>
              {item.severity === 'critical' && (
                <span className="absolute bottom-0 right-0 w-3 h-3 bg-[#00ff00] rounded-full border-2 border-[color:var(--panel)]" />
              )}
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-start justify-between gap-2">
                <p className="text-sm font-semibold text-[color:var(--text)]">{getTypeLabel(item.type)}</p>
                <span className="text-xs text-[color:var(--text-muted)] whitespace-nowrap">
                  {formatTimeAgo(item.timeAgoMinutes || 0)}
                </span>
              </div>
              <p className="text-xs text-[color:var(--text)] font-medium mt-0.5">
                {item.title}
              </p>
              <p className="text-xs text-[color:var(--text-muted)] mt-1 line-clamp-2 leading-relaxed">
                {item.detail}
              </p>
            </div>
          </div>
        </button>
      ),
      { id: toastId, duration: 5000, position: 'top-center' }
    )
  }

  function runPopupQueue() {
    if (popupQueueRunningRef.current) return

    const nextItem = popupQueueRef.current.shift()
    if (!nextItem) return

    popupQueueRunningRef.current = true
    showIncomingPopup(nextItem)

    window.setTimeout(() => {
      popupQueueRunningRef.current = false
      runPopupQueue()
    }, 5200)
  }

  function enqueueIncomingPopups(nextItems) {
    if (!nextItems.length) return
    popupQueueRef.current.push(...nextItems)
    runPopupQueue()
  }

  function showSystemNotification(item) {
    if (!canUseBrowserNotifications()) return
    if (Notification.permission !== 'granted') return

    try {
      const notification = new Notification(item.title, {
        body: item.detail,
        tag: item.id,
        renotify: true,
      })

      notification.onclick = () => {
        window.focus()
        const path = buildActionPath(item)
        if (path) navigate(path)
        notification.close()
      }
    } catch {
      // ignore browser notification errors
    }
  }

  async function loadNotifications() {
    try {
      const token = getToken()
      const [stateRes, notificationsRes] = await Promise.all([
        api.get('/dashboard/notifications/state', {
          headers: { Authorization: `Bearer ${token}` },
        }),
        api.get('/dashboard/notifications', {
          headers: { Authorization: `Bearer ${token}` },
        }),
      ])

      const serverState = {
        reads: stateRes.data?.readIds || [],
        acks: stateRes.data?.ackIds || [],
        deletedIds: stateRes.data?.deletedIds || [],
        resetAt: stateRes.data?.resetAt || null,
      }
      const localState = getLocalState()
      const serverReset = serverState.resetAt ? new Date(serverState.resetAt).getTime() : 0
      const localReset = localState.resetAt ? new Date(localState.resetAt).getTime() : 0
      const mergedResetAt = serverReset >= localReset ? serverState.resetAt : localState.resetAt
      const mergedState = {
        reads: [...new Set([...(serverState.reads || []), ...(localState.reads || [])])],
        acks: [...new Set([...(serverState.acks || []), ...(localState.acks || [])])],
        deletedIds: [...new Set([...(serverState.deletedIds || []), ...(localState.deletedIds || [])])],
        resetAt: mergedResetAt || null,
      }
      saveLocalState(mergedState)

      const mergedItems = applyLocalStateToItems(notificationsRes.data || [])
      
      // Filter out SOS/emergency alerts (disabled feature)
      const filteredItems = mergedItems.filter(item => item.type !== 'emergency_alert')
      
      const groupedItems = groupNotifications(filteredItems)
      setItems(groupedItems)
      writeJson(CACHE_KEY, groupedItems)
      setLastUpdatedAt(new Date().toISOString())

      const unreadIds = new Set(groupedItems.filter(item => item.unread).map(item => item.id))
      const previousUnread = previousUnreadIdsRef.current
      const newItems = groupedItems.filter(item => item.unread && !previousUnread.has(item.id))
      if (!hasLoadedNotificationsRef.current) {
        hasLoadedNotificationsRef.current = true
        previousUnreadIdsRef.current = unreadIds
        return
      }

      if (newItems.length > 0) {
        const hasNewCritical = newItems.some(item => item.severity === 'critical')
        const hasNewNonCritical = newItems.some(item => item.severity !== 'critical')

        if (hasNewCritical) {
          playCriticalNotificationSound()
        } else if (hasNewNonCritical) {
          playStandardNotificationSound()
        }

        if (document.visibilityState === 'visible') {
          enqueueIncomingPopups(newItems)
        } else {
          const latestItem = newItems[0]
          if (latestItem) showSystemNotification(latestItem)
        }
      }
      previousUnreadIdsRef.current = unreadIds
    } catch (err) {
      console.error('Failed to load notifications', err)
      const cached = readJson(CACHE_KEY, [])
      setItems(cached)
    }
  }

  useEffect(() => {
    criticalAudioRef.current = new Audio(CRITICAL_SOUND_URL)
    standardAudioRef.current = new Audio(STANDARD_SOUND_URL)
    criticalAudioRef.current.preload = 'auto'
    standardAudioRef.current.preload = 'auto'
    criticalAudioRef.current.load()
    standardAudioRef.current.load()

    const unlockAudio = () => {
      const attempt = audio => {
        if (!audio) return
        const wasMuted = audio.muted
        audio.muted = true
        audio.play()
          .then(() => {
            audio.pause()
            audio.currentTime = 0
            audio.muted = wasMuted
          })
          .catch(() => {
            audio.muted = wasMuted
          })
      }
      attempt(criticalAudioRef.current)
      attempt(standardAudioRef.current)
      window.removeEventListener('touchstart', unlockAudio)
      window.removeEventListener('pointerdown', unlockAudio)
      window.removeEventListener('keydown', unlockAudio)
    }

    window.addEventListener('touchstart', unlockAudio, { once: true })
    window.addEventListener('pointerdown', unlockAudio, { once: true })
    window.addEventListener('keydown', unlockAudio, { once: true })

    return () => {
      window.removeEventListener('touchstart', unlockAudio)
      window.removeEventListener('pointerdown', unlockAudio)
      window.removeEventListener('keydown', unlockAudio)
    }
  }, [])

  useEffect(() => {
    if (!canUseBrowserNotifications()) return undefined

    const requestPermission = () => {
      if (Notification.permission === 'default') {
        Notification.requestPermission().catch(() => {})
      }
      window.removeEventListener('pointerdown', requestPermission)
      window.removeEventListener('keydown', requestPermission)
      window.removeEventListener('touchstart', requestPermission)
    }

    window.addEventListener('pointerdown', requestPermission, { once: true })
    window.addEventListener('keydown', requestPermission, { once: true })
    window.addEventListener('touchstart', requestPermission, { once: true })

    return () => {
      window.removeEventListener('pointerdown', requestPermission)
      window.removeEventListener('keydown', requestPermission)
      window.removeEventListener('touchstart', requestPermission)
    }
  }, [])

  useEffect(() => {
    const onClickOutside = event => {
      if (!panelRef.current) return
      if (!panelRef.current.contains(event.target)) {
        setOpen(false)
      }
    }

    const onOnline = async () => {
      await flushSyncQueue()
      await loadNotifications()
    }

    document.addEventListener('mousedown', onClickOutside)
    window.addEventListener('online', onOnline)
    loadNotifications()

    const intervalId = setInterval(async () => {
      await flushSyncQueue()
      await loadNotifications()
    }, 30000)

    return () => {
      document.removeEventListener('mousedown', onClickOutside)
      window.removeEventListener('online', onOnline)
      clearInterval(intervalId)
    }
  }, [location.pathname])

  useEffect(() => {
    if (!open) return
    const unreadVisibleIds = filteredItems.filter(item => item.unread).map(item => item.id)
    if (unreadVisibleIds.length > 0) {
      markIdsRead(unreadVisibleIds, true)
    }
  }, [open, filter, filteredItems])

  async function markAllRead() {
    const ids = items.map(i => i.id)
    if (!ids.length) {
      setOpen(false)
      return
    }
    setItems([])
    const state = getLocalState()
    const reads = new Set(state.reads || [])
    const acks = new Set(state.acks || [])
    const deletedIds = new Set(state.deletedIds || [])
    ids.forEach(id => {
      reads.add(id)
      acks.add(id)
      deletedIds.add(id)
    })
    saveLocalState({
      ...state,
      reads: [...reads],
      acks: [...acks],
      deletedIds: [...deletedIds],
    })
    queueSyncAction({ type: 'read_all', ids })
    queueSyncAction({ type: 'delete_all', ids })
    setOpen(false)
    flushSyncQueue()
    toast.success('All notifications cleared')
  }

  return (
    <div className="relative" ref={panelRef}>
      <button
        className="relative p-2 rounded-lg hover:bg-[color:var(--bg-muted)] transition"
        onClick={() => setOpen(prev => !prev)}
        aria-label="Notifications"
      >
        <span className="text-xs font-semibold text-[color:var(--text)]">Alerts</span>
        {unreadCount > 0 && (
          <span className="absolute -top-1 -right-1 h-2.5 w-2.5 rounded-full bg-[color:var(--danger)]" />
        )}
      </button>

      {(unreadBySeverity.critical > 0 || unreadBySeverity.warning > 0 || unreadBySeverity.other > 0) && (
        <div className="absolute -bottom-1 left-1/2 -translate-x-1/2 flex items-center gap-1">
          {unreadBySeverity.critical > 0 && (
            <span className="px-1.5 py-0.5 bg-[color:var(--danger)] text-white text-[10px] leading-none font-semibold">
              C{unreadBySeverity.critical}
            </span>
          )}
          {unreadBySeverity.warning > 0 && (
            <span className="px-1.5 py-0.5 bg-[color:var(--text)] text-[color:var(--panel)] text-[10px] leading-none font-semibold">
              W{unreadBySeverity.warning}
            </span>
          )}
          {unreadBySeverity.other > 0 && (
            <span className="px-1.5 py-0.5 rounded-full bg-[color:var(--accent)] text-white text-[10px] leading-none font-semibold">
              O{unreadBySeverity.other}
            </span>
          )}
        </div>
      )}

      {open && (
        <div
          className="fixed left-3 right-3 top-16 max-h-[78vh] rounded-xl border border-[color:var(--border)]
            bg-[color:var(--panel)] overflow-hidden z-[100] shadow-xl
            sm:absolute sm:left-auto sm:right-0 sm:top-auto sm:mt-2 sm:w-[480px] sm:max-h-none"
        >
          <div className="px-6 py-4 border-b border-[color:var(--border)]">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-semibold text-[color:var(--text)]">Notifications</h2>
              <div className="flex items-center gap-2">
                <button
                  className="text-xs text-[color:var(--accent)] hover:text-[color:var(--accent-strong)] transition font-medium"
                  onClick={markAllRead}
                >
                  Clear all
                </button>
                <button
                  className="text-xs text-[color:var(--danger)] hover:text-[color:var(--accent-strong)] transition font-medium"
                  onClick={resetNotifications}
                >
                  Reset
                </button>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <button
                onClick={() => setFilter('all')}
                className={`text-sm font-medium transition-colors ${
                  filter === 'all'
                    ? 'text-[color:var(--text)]'
                    : 'text-[color:var(--text-muted)] hover:text-[color:var(--text)]'
                }`}
              >
                All
              </button>
              <button
                onClick={() => setFilter('unread')}
                className={`text-sm font-medium transition-colors ${
                  filter === 'unread'
                    ? 'text-[color:var(--text)]'
                    : 'text-[color:var(--text-muted)] hover:text-[color:var(--text)]'
                }`}
              >
                Unread
              </button>
              
              <div className="ml-auto flex items-center gap-2">
                <button
                  onClick={() => setFilter('critical')}
                  className={`px-2 py-1 rounded text-xs font-semibold transition ${
                    filter === 'critical'
                      ? 'bg-[color:var(--danger)] text-white'
                      : 'bg-[color:var(--bg-muted)] text-[color:var(--text-muted)] hover:bg-[color:var(--danger)]/20'
                  }`}
                >
                  Critical {unreadBySeverity.critical > 0 && `(${unreadBySeverity.critical})`}
                </button>
                <button
                  onClick={() => setFilter('warning')}
                  className={`px-2 py-1 rounded text-xs font-semibold transition ${
                    filter === 'warning'
                      ? 'bg-amber-500 text-white'
                      : 'bg-[color:var(--bg-muted)] text-[color:var(--text-muted)] hover:bg-amber-500/20'
                  }`}
                >
                  Warning {unreadBySeverity.warning > 0 && `(${unreadBySeverity.warning})`}
                </button>
                <button
                  onClick={() => setFilter('other')}
                  className={`px-2 py-1 rounded text-xs font-semibold transition ${
                    filter === 'other'
                      ? 'bg-[color:var(--accent)] text-white'
                      : 'bg-[color:var(--bg-muted)] text-[color:var(--text-muted)] hover:bg-[color:var(--accent)]/20'
                  }`}
                >
                  Other {unreadBySeverity.other > 0 && `(${unreadBySeverity.other})`}
                </button>
              </div>
            </div>
          </div>

          <div className="max-h-[calc(78vh-140px)] overflow-y-auto sm:max-h-[500px]">
            {filteredItems.length === 0 && (
              <div className="px-6 py-12 text-center text-[color:var(--text-muted)] text-sm">
                No notifications in this view.
              </div>
            )}

            {filteredItems.map(item => (
              <div
                key={item.id}
                className={`px-6 py-4 border-b border-[color:var(--border)] transition hover:bg-[color:var(--bg-muted)] cursor-pointer ${
                  item.unread ? 'bg-[color:var(--accent-soft)]' : ''
                }`}
                onClick={() => openNotification(item)}
              >
                <div className="flex items-start gap-3">
                  <div className="relative flex-shrink-0">
                    <div className={`w-10 h-10 rounded-full flex items-center justify-center text-sm font-semibold ${
                      item.severity === 'critical' 
                        ? 'bg-[color:var(--danger)] text-white' 
                        : item.severity === 'warning'
                        ? 'bg-amber-500 text-white'
                        : 'bg-[color:var(--accent)] text-white'
                    }`}>
                      {getTypeLabel(item.type).charAt(0)}
                    </div>
                    {item.severity === 'critical' && (
                      <span className="absolute bottom-0 right-0 w-3 h-3 bg-[#00ff00] rounded-full border-2 border-[color:var(--panel)]" />
                    )}
                  </div>

                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-2 mb-1">
                      <p className="text-sm font-semibold text-[color:var(--text)]">
                        {getTypeLabel(item.type)}
                        {item.aggregateCount > 1 && (
                          <span className="ml-2 text-xs font-normal text-[color:var(--text-muted)]">
                            ({item.aggregateCount} similar)
                          </span>
                        )}
                      </p>
                      <span className="text-xs text-[color:var(--text-muted)] whitespace-nowrap">
                        {formatTimeAgo(item.timeAgoMinutes || 0)}
                      </span>
                    </div>

                    <p className="text-xs font-medium text-[color:var(--text)] mb-1">
                      {item.title}
                    </p>

                    <p className="text-xs text-[color:var(--text-muted)] leading-relaxed line-clamp-2">
                      {item.detail}
                    </p>

                    {(!item.acknowledged || item.action?.path) && (
                      <div className="mt-3 flex items-center gap-2">
                        {!item.acknowledged && (
                          <button
                            onClick={(e) => {
                              e.stopPropagation()
                              acknowledge(item.id)
                            }}
                            className="text-xs px-3 py-1.5 rounded-lg
                              bg-[color:var(--panel)] border border-[color:var(--border)] hover:border-[color:var(--accent)]
                              text-[color:var(--text)] hover:text-[color:var(--accent)] transition font-medium"
                          >
                            Acknowledge
                          </button>
                        )}

                        <button
                          onClick={(e) => {
                            e.stopPropagation()
                            deleteNotification(item.id)
                          }}
                          className="text-xs px-3 py-1.5 rounded-lg
                            bg-[color:var(--panel)] border border-[color:var(--border)] hover:border-[color:var(--danger)]
                            text-[color:var(--text)] hover:text-[color:var(--danger)] transition font-medium"
                        >
                          Dismiss
                        </button>

                        {item.action?.path && (
                          <button
                            onClick={(e) => {
                              e.stopPropagation()
                              openNotification(item)
                            }}
                            className="text-xs px-3 py-1.5 rounded-lg
                              bg-[color:var(--accent)] hover:bg-[color:var(--accent-strong)]
                              text-white transition font-medium"
                          >
                            {item.action?.label || 'View'}
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
