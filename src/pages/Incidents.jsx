import { useCallback, useEffect, useMemo, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { toast } from 'react-hot-toast'
import api from '../api/axios'
import { getToken } from '../auth/authStore'
import { createPortal } from 'react-dom'
import PageHeader from '../components/ui/PageHeader'
import { TableSkeleton } from '../components/ui/LoadingSkeleton'

export default function Incidents({ showHeading = true }) {
  const location = useLocation()
  const [incidents, setIncidents] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [deletingId, setDeletingId] = useState('')
  const [confirmDeleteId, setConfirmDeleteId] = useState(null)
  const [previewImage, setPreviewImage] = useState(null)
  const [previewTitle, setPreviewTitle] = useState('')
  const [previewMeta, setPreviewMeta] = useState(null)
  const [highlightedIncidentId, setHighlightedIncidentId] = useState('')
  const portalTarget = typeof document !== 'undefined' ? document.body : null
  const [downloadingImageKey, setDownloadingImageKey] = useState('')
  const [alertData, setAlertData] = useState(null)

  // Parse alert data from URL params when navigating from notification
  useEffect(() => {
    const params = new URLSearchParams(location.search)
    const alertId = params.get('alertId')
    if (alertId) {
      setAlertData({
        id: alertId,
        guardId: params.get('guardId'),
        guardName: params.get('guardName'),
        checkpointNames: params.get('checkpointNames'),
        message: decodeURIComponent(params.get('message') || ''),
        time: new Date().toISOString(),
      })
    }
  }, [location.search])

  useEffect(() => {
    let active = true

    async function loadIncidents() {
      try {
        const token = getToken()
        const res = await api.get('/incidents', {
          headers: { Authorization: `Bearer ${token}` },
        })
        if (active) {
          const data = Array.isArray(res.data) ? res.data : []
          setIncidents(data)
          window.dispatchEvent(new Event('incidents:changed'))
        }
      } catch (err) {
        console.error('Failed to load incidents', err)
        if (active) {
          setError('Failed to load incidents. Please try again.')
        }
      } finally {
        if (active) setLoading(false)
      }
    }

    loadIncidents()
    return () => {
      active = false
    }
  }, [])

  const closePreview = useCallback(() => {
    setPreviewImage(null)
    setPreviewTitle('')
    setPreviewMeta(null)
  }, [])

  function openPreview(src, incident, idx) {
    setPreviewImage(src)
    setPreviewTitle(`${incident.checkpointName || 'Incident'} · Photo ${idx + 1}`)
    setPreviewMeta({ incidentId: incident.id, idx })
  }

  useEffect(() => {
    if (!previewImage) return undefined

    const onKeyDown = e => {
      if (e.key === 'Escape') {
        closePreview()
      }
    }

    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [previewImage, closePreview])

  useEffect(() => {
    if (!incidents.length) return
    const params = new URLSearchParams(location.search)
    const incidentId = params.get('incidentId')
    if (!incidentId) return

    const target = incidents.find(incident => incident.id === incidentId)
    if (!target) return

    const element = document.getElementById(`incident-${incidentId}`)
    if (!element) return

    element.scrollIntoView({ behavior: 'smooth', block: 'center' })
    setHighlightedIncidentId(incidentId)
    const timer = setTimeout(() => setHighlightedIncidentId(''), 2600)
    return () => clearTimeout(timer)
  }, [incidents, location.search])

  useEffect(() => {
    if (!previewImage) return undefined
    const originalOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = originalOverflow
    }
  }, [previewImage])

  const totalPhotos = useMemo(
    () => incidents.reduce((sum, incident) => sum + (Array.isArray(incident.images) ? incident.images.length : 0), 0),
    [incidents]
  )

  const previewDownloadIncidentId = previewMeta?.incidentId
  const previewDownloadIndex = Number.isFinite(previewMeta?.idx) ? previewMeta.idx : 0
  const previewPortal = previewImage && portalTarget
    ? createPortal(
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/80 backdrop-blur-sm p-3 sm:p-6"
          onClick={closePreview}
        >
          <div
            className="relative z-10 w-full max-w-[min(95vw,980px)] max-h-[90vh]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3 rounded-t-2xl border border-[color:var(--border)] bg-[color:var(--panel)]/95 px-4 py-3 shadow-[0_10px_40px_rgba(0,0,0,0.4)] backdrop-blur-sm">
              <p className="text-xs font-semibold uppercase tracking-[0.35em] text-[color:var(--text-muted)]">
                {previewTitle || 'Incident photo'}
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={(event) => {
                    event.stopPropagation()
                    handleDownloadImage(previewImage, previewDownloadIncidentId, previewDownloadIndex)
                  }}
                  className="flex items-center gap-2 rounded-full border border-black/20 bg-black/10 px-3 py-1 text-[12px] font-semibold uppercase tracking-wide text-[color:var(--text)] transition hover:bg-black/15"
                >
                  Download
                </button>
                <button
                  type="button"
                  onClick={closePreview}
                  className="px-2 py-1 text-xs font-semibold border border-[color:var(--border)] bg-[color:var(--panel)]"
                  aria-label="Close preview"
                >
                  Close
                </button>
              </div>
            </div>
            <div className="relative max-h-[82vh] overflow-hidden rounded-b-2xl border border-[color:var(--border)] bg-black px-4 pb-4 pt-2 shadow-[0_12px_45px_rgba(0,0,0,0.5)]">
              <img
                src={previewImage}
                alt={previewTitle || 'Incident preview'}
                className="max-h-[78vh] w-full rounded object-contain"
              />
            </div>
          </div>
        </div>,
        portalTarget
      )
    : null

  function resolveImageFilename(src, fallbackName) {
    try {
      const parsed = new URL(src)
      const candidate = parsed.pathname.split('/').filter(Boolean).pop()
      if (candidate) {
        return decodeURIComponent(candidate)
      }
    } catch {
      // ignore and fall back
    }
    return fallbackName
  }

  async function handleDownloadImage(src, incidentId, idx) {
    const resolvedId = incidentId ?? 'preview'
    const safeIndex = Number.isFinite(idx) ? idx : 0
    const downloadKey = `${resolvedId}-${safeIndex}`
    const fallbackName = `incident-${resolvedId}-photo-${safeIndex + 1}.jpg`
    setDownloadingImageKey(downloadKey)
    try {
      const response = await fetch(src)
      if (!response.ok) {
        throw new Error('Unexpected response when downloading image')
      }
      const blob = await response.blob()
      const fileName = resolveImageFilename(src, fallbackName)
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.setAttribute('download', fileName)
      document.body.appendChild(link)
      link.click()
      document.body.removeChild(link)
      URL.revokeObjectURL(url)
      toast.success('Image download started')
    } catch (err) {
      console.error('Failed to download incident image', err)
      toast.error('Failed to download image. Please try again.')
    } finally {
      setDownloadingImageKey(prev => (prev === downloadKey ? '' : prev))
    }
  }

  function formatDateTime(iso) {
    if (!iso) return '—'
    const d = new Date(iso)
    return `${d.toLocaleDateString()} ${d.toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
    })}`
  }

  async function handleDeleteIncident(incidentId) {
    setConfirmDeleteId(incidentId)
  }

  async function confirmDelete() {
    const incidentId = confirmDeleteId
    if (!incidentId) return
    setConfirmDeleteId(null)
    try {
      setDeletingId(incidentId)
      const token = getToken()
      await api.delete(`/incidents/${incidentId}`, {
        headers: { Authorization: `Bearer ${token}` },
      })
      setIncidents(prev => prev.filter(incident => incident.id !== incidentId))
      window.dispatchEvent(new Event('incidents:changed'))
      toast.success('Incident deleted')
    } catch (err) {
      console.error('Failed to delete incident', err)
      toast.error('Failed to delete incident. Please try again.')
    } finally {
      setDeletingId('')
    }
  }

  return (
    <div className="space-y-6">
        {showHeading && (
          <PageHeader
            title="Incident Reports"
            subtitle="View incidents reported by guards, including photos and notes."
            actions={
              <div className="inline-flex items-center gap-3 rounded-lg border border-[color:var(--border)] bg-[color:var(--panel)] px-3 py-2 text-xs">
                <span className="font-semibold">{incidents.length}</span>
                <span className="text-[color:var(--text-muted)]">Reports</span>
                <span className="h-4 w-px bg-[color:var(--border)]" />
                <span className="font-semibold">{totalPhotos}</span>
                <span className="text-[color:var(--text-muted)]">Photos</span>
              </div>
            }
          />
        )}

        {error && (
          <div className="rounded border border-[color:var(--danger)] bg-[color:var(--danger-soft)] px-4 py-3 text-sm text-[color:var(--danger)]">
            {error}
          </div>
        )}

        {/* Alert banner - shown when navigating from notification bell */}
        {alertData && (
          <div className="rounded border-2 border-[color:var(--danger)] bg-[color:var(--danger-soft)] dark:bg-red-900/30 p-4 space-y-3">
            <h3 className="text-lg font-bold text-[color:var(--danger)]">Emergency Alert</h3>
            <div className="text-sm text-[color:var(--text)] space-y-1">
              <p><span className="font-semibold">Guard:</span> {alertData.guardName || 'Unknown'}</p>
              <p><span className="font-semibold">Location:</span> {alertData.checkpointNames || 'Unknown'}</p>
              <p><span className="font-semibold">Time:</span> {alertData.time ? new Date(alertData.time).toLocaleString() : 'Recent'}</p>
              {alertData.message && (
                <p><span className="font-semibold">Message:</span> {alertData.message}</p>
              )}
            </div>
            <p className="text-xs text-[color:var(--danger)] dark:text-[color:var(--danger)] mt-2">
              This alert was triggered by a guard. Acknowledge the alert in the notification panel.
            </p>
          </div>
        )}

        <div className="bg-[color:var(--panel)] border border-[color:var(--border)] rounded p-6">
        {loading ? (
          <TableSkeleton />
        ) : incidents.length === 0 ? (
          <div className="text-center py-10 text-[color:var(--text-muted)]">
            <p className="font-medium">No incidents reported yet.</p>
            <p className="text-sm mt-1">
              When guards submit incident reports, they will appear here.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {incidents.map(incident => (
              <div
                key={incident.id}
                id={`incident-${incident.id}`}
                className={`rounded border p-4 space-y-3 transition-all duration-300 hover: hover:-translate-y-0.5 ${
                  highlightedIncidentId === incident.id
                    ? 'border-[color:var(--accent)] ring-2 ring-[color:var(--accent)]/35 bg-[color:var(--accent-soft)]'
                    : 'border-[color:var(--border)] bg-[color:var(--bg-muted)]'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="ui-initials">!</div>
                    <div>
                      <p className="font-semibold">
                        {incident.checkpointName || 'Unknown Checkpoint'}
                      </p>
                      <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-[color:var(--text-muted)] mt-1">
                        <span>{incident.guardName || 'Unknown Guard'}</span>
                        <span>{formatDateTime(incident.createdAt)}</span>
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDeleteIncident(incident.id)}
                    disabled={deletingId === incident.id}
                    className="inline-flex items-center justify-center border border-[color:var(--danger)] bg-[color:var(--danger-soft)] p-2 text-[color:var(--danger)] transition hover:bg-[color:var(--danger-soft)] disabled:opacity-60"
                    aria-label="Delete incident"
                  >
                    {deletingId === incident.id ? '…' : 'Delete'}
                  </button>
                </div>

                <p className="text-sm text-[color:var(--text)] whitespace-pre-line">
                  {incident.comment}
                </p>

                {Array.isArray(incident.images) && incident.images.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-xs font-medium text-[color:var(--text-muted)]">
                      Photos ({incident.images.length})
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {incident.images.map((src, idx) => {
                        const imageKey = `${incident.id ?? 'incident'}-${idx}`
                        const isDownloading = downloadingImageKey === imageKey
                        return (
                          <div
                            key={imageKey}
                            className="relative h-20 w-20 shrink-0 overflow-hidden rounded border border-[color:var(--border)] bg-[color:var(--panel)] transition hover:border-[color:var(--accent)]"
                          >
                            <button
                              type="button"
                              onClick={() => openPreview(src, incident, idx)}
                              className="group relative block h-full w-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--accent)]"
                              aria-label={`Preview incident photo ${idx + 1}`}
                            >
                              <div className="relative h-full w-full overflow-hidden">
                                <img
                                  src={src}
                                  alt={`Incident ${incident.id} photo ${idx + 1}`}
                                  className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                                />
                                <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/70 via-black/30 to-transparent opacity-0 transition-opacity duration-300 group-hover:opacity-100" />
                                <div className="pointer-events-none absolute left-1 bottom-1 flex items-center gap-1 rounded-full bg-black/60 px-1.5 py-0.5 text-[9px] font-semibold text-white">
                                  {idx + 1}
                                </div>
                              </div>
                            </button>
                            <button
                              type="button"
                              disabled={isDownloading}
                              onClick={(event) => {
                                event.stopPropagation()
                                handleDownloadImage(src, incident.id, idx)
                              }}
                              className="absolute top-1 right-1 z-10 flex items-center gap-1 rounded-full border border-white/70 bg-black/60 px-1.5 py-1 text-[8px] font-semibold uppercase tracking-wide text-white transition hover:bg-black/80 disabled:cursor-wait disabled:opacity-70"
                              aria-label={`Download incident photo ${idx + 1}`}
                            >
                              <span>{isDownloading ? 'Saving' : 'Download'}</span>
                            </button>
                          </div>
                        )
                      })}
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
      {previewPortal}

      {/* Delete confirmation modal */}
      {confirmDeleteId && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-[color:var(--panel)] border border-[color:var(--border)] rounded-xl p-6 max-w-sm w-full shadow-2xl">
            <div className="flex items-start gap-4 mb-5">
              <div className="p-2 rounded-full bg-red-100 dark:bg-red-900/20 flex-shrink-0">
                <svg className="w-6 h-6 text-red-600 dark:text-red-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                </svg>
              </div>
              <div>
                <h3 className="font-semibold text-[color:var(--text)] mb-1">Delete Incident</h3>
                <p className="text-sm text-[color:var(--text-muted)]">
                  This incident report and all its photos will be permanently deleted. This cannot be undone.
                </p>
              </div>
            </div>
            <div className="flex gap-3">
              <button
                onClick={() => setConfirmDeleteId(null)}
                className="flex-1 py-2.5 rounded-lg border border-[color:var(--border)] text-[color:var(--text)] hover:bg-[color:var(--bg-muted)] transition font-medium text-sm"
              >
                Cancel
              </button>
              <button
                onClick={confirmDelete}
                disabled={!!deletingId}
                className="flex-1 py-2.5 rounded-lg bg-red-600 hover:bg-red-700 text-white transition font-semibold text-sm disabled:opacity-50"
              >
                {deletingId ? 'Deleting…' : 'Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
