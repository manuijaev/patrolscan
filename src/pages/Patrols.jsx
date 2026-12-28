import { useEffect, useState } from 'react'
import api from '../api/axios'
import { getToken } from '../auth/authStore'
import { exportPatrolReport } from '../utils/exportReport'
import PageHeader from '../components/ui/PageHeader'
import StatusBadge from '../components/ui/StatusBadge'
import { TableSkeleton } from '../components/ui/LoadingSkeleton'

function formatTime(iso) {
  if (!iso) return '—'
  const date = new Date(iso)
  return date.toLocaleString()
}

export default function Patrols() {
  const [logs, setLogs] = useState([])
  const [loading, setLoading] = useState(true)
  const [showFailed, setShowFailed] = useState(true) // Show failed scans by default

  function formatDate(isoString) {
    try {
      const date = new Date(isoString)
      return date.toLocaleDateString([], {
        weekday: 'short',
        month: 'short',
        day: 'numeric'
      })
    } catch {
      return 'Invalid date'
    }
  }

  function formatTime(isoString) {
    try {
      const date = new Date(isoString)
      return date.toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit'
      })
    } catch {
      return 'Invalid time'
    }
  }

  function toMetersText(value) {
    if (typeof value !== 'number' || Number.isNaN(value)) return 'N/A'
    return `${value.toFixed(2)}m`
  }

  function getStatusReason(scan) {
    // Check flags first
    if (scan.flag) {
      const flagReasons = {
        'off_route': 'Not assigned to checkpoint',
        'failed_validation': 'Out of range',
        'not_your_assignment': 'Not assigned',
        'duplicate': 'Already scanned',
        'outside_window': 'Outside time window'
      }
      return flagReasons[scan.flag] || scan.flag
    }

    // Check result
    if (scan.result === 'failed') {
      return scan.failureReason || 'Failed validation'
    }

    // Success!
    return 'Success'
  }

  function getAssignmentMode(scan) {
    // If scan is linked to a round, check if the round has slot numbers (SCHEDULED) or not (FREE)
    if (scan.roundId && scan.slotNumber) return 'SCHEDULED'
    if (scan.roundId && !scan.slotNumber) return 'FREE'
    // If not linked to any round, check if it has mode info
    if (scan.assignmentMode) return scan.assignmentMode
    return '—'
  }

  function exportCSV() {
    if (logs.length === 0) return

    const headers = ['Date', 'Time', 'Guard', 'Checkpoint', 'Mode', 'Status', 'Reason', 'Slot', 'GPS Accuracy']
    const rows = logs.map(scanItem => [
      formatDate(scanItem.scannedAt),
      formatTime(scanItem.scannedAt),
      scanItem.guardName || 'Unknown',
      scanItem.checkpointName || 'Unknown',
      getAssignmentMode(scanItem),
      scanItem.result === 'failed' || scanItem.flag ? 'Failed' : 'Passed',
      getStatusReason(scanItem),
      scanItem.roundId && scanItem.slotNumber ? `Slot ${scanItem.slotNumber}` : '—',
      toMetersText(scanItem.location?.accuracy)
    ])

    const csvContent = [
      headers.join(','),
      ...rows.map(row => row.map(cell => `"${cell}"`).join(','))
    ].join('\n')

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.setAttribute('download', `patrol-logs-${new Date().toISOString().split('T')[0]}.csv`)
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    URL.revokeObjectURL(url)
  }

  function exportPDF() {
    if (logs.length === 0) return

    const normalizedLogs = logs.map(scanItem => ({
      ...scanItem,
      guard: scanItem.guardName,
      checkpoint: scanItem.checkpointName,
      Date: formatDate(scanItem.scannedAt),
      Time: formatTime(scanItem.scannedAt),
      Reason: scanItem.failureReason || (scanItem.result === 'failed' ? 'Validation failed' : 'Passed'),
      'GPS Accuracy': scanItem.location?.accuracy,
      Result: scanItem.result === 'failed' ? 'Failed' : 'Passed'
    }))

    exportPatrolReport(normalizedLogs, {
      title: 'Patrol Logs Report',
      dateRange: 'All Time',
      generatedBy: 'PatrolScan Admin',
      filters: []
    })
  }

  useEffect(() => {
    let active = true

    async function loadLogs() {
      try {
        const token = getToken()
        const res = await api.get('/scans', {
          headers: { Authorization: `Bearer ${token}` },
        })
        if (active) setLogs(res.data)
      } catch (err) {
        console.error('Failed to load patrols', err)
      } finally {
        if (active) setLoading(false)
      }
    }

    loadLogs()
    return () => {
      active = false
    }
  }, [])

  return (
    <div className="space-y-6">
      <PageHeader
        title="Patrol Logs"
        subtitle="Review every scan with server-verified timestamps."
        actions={
          <>
            <button
              onClick={exportCSV}
              disabled={!logs.length}
              className="ui-btn ui-btn-secondary disabled:opacity-50 disabled:cursor-not-allowed"
            >
              Export CSV
            </button>
            <button
              onClick={exportPDF}
              disabled={!logs.length}
              className="ui-btn ui-btn-primary disabled:opacity-50 disabled:cursor-not-allowed"
            >
              Export PDF
            </button>
          </>
        }
      />

      <div className="bg-[color:var(--panel)] border border-[color:var(--border)] rounded p-6">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-4">
            <span className="text-sm text-[color:var(--text-muted)]">
              {logs.filter(log => showFailed || (!log.flag && log.result !== 'failed')).length} scans
            </span>
            <label className="flex items-center gap-2 text-sm cursor-pointer">
              <input
                type="checkbox"
                checked={showFailed}
                onChange={(e) => setShowFailed(e.target.checked)}
                className="w-4 h-4 rounded border-zinc-700 bg-zinc-900 text-red-600 focus:ring-red-500 focus:ring-offset-zinc-950"
              />
              <span className="text-[color:var(--text)]">Show failed scans</span>
            </label>
          </div>
          <span className="text-xs text-[color:var(--text-muted)]">
            Updated just now
          </span>
        </div>

        {loading && <TableSkeleton />}

        {!loading && !logs.length && (
          <div className="text-sm text-[color:var(--text-muted)]">
            No scans yet.
          </div>
        )}

        {!!logs.length && (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-[color:var(--text-muted)] border-b border-[color:var(--border)]">
                  <th className="py-2 pr-4 font-medium">Time</th>
                  <th className="py-2 pr-4 font-medium">Guard</th>
                  <th className="py-2 pr-4 font-medium">Checkpoint</th>
                  <th className="py-2 pr-4 font-medium">Mode</th>
                  <th className="py-2 pr-4 font-medium">Status</th>
                  <th className="py-2 pr-4 font-medium">Reason</th>
                  <th className="py-2 pr-4 font-medium">Slot</th>
                </tr>
              </thead>
              <tbody>
                {logs
                  .filter(log => showFailed || (!log.flag && log.result !== 'failed'))
                  .map(log => {
                    const hasFailed = log.result === 'failed' || log.flag
                    return (
                      <tr
                        key={log.id}
                        className="border-b border-[color:var(--border)]/70 text-[color:var(--text)]"
                      >
                        <td className="py-3 pr-4 whitespace-nowrap">
                          <div className="flex flex-col">
                            <span className="font-medium">{formatDate(log.scannedAt)}</span>
                            <span className="text-xs text-[color:var(--text-muted)]">{formatTime(log.scannedAt)}</span>
                          </div>
                        </td>
                        <td className="py-3 pr-4">{log.guardName || '—'}</td>
                        <td className="py-3 pr-4">{log.checkpointName || '—'}</td>
                        <td className="py-3 pr-4">
                          <span className="px-2 py-1 text-xs rounded-full bg-zinc-800 text-zinc-300">
                            {getAssignmentMode(log)}
                          </span>
                        </td>
                        <td className="py-3 pr-4">
                          <StatusBadge>{hasFailed ? 'Failed' : 'Passed'}</StatusBadge>
                        </td>
                        <td className="py-3 pr-4">
                          <span className={hasFailed ? 'text-red-400' : 'text-green-400'}>
                            {getStatusReason(log)}
                          </span>
                        </td>
                        <td className="py-3 pr-4 text-[color:var(--text-muted)]">
                          {log.roundId && log.slotNumber ? `Slot ${log.slotNumber}` : '—'}
                        </td>
                      </tr>
                    )
                  })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}
