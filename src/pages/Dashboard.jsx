import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import api from '../api/axios'
import { getToken } from '../auth/authStore'
import PageHeader from '../components/ui/PageHeader'
import Panel from '../components/ui/Panel'
import MetricTile from '../components/ui/MetricTile'
import StatusBadge from '../components/ui/StatusBadge'
import LoadingSkeleton from '../components/ui/LoadingSkeleton'

export default function Dashboard() {
  const navigate = useNavigate()
  const [timelineData, setTimelineData] = useState([])
  const [guardPerformance, setGuardPerformance] = useState([])
  const [assignments, setAssignments] = useState([])
  const [incidentCount, setIncidentCount] = useState(0)
  const [loadError, setLoadError] = useState('')
  const [loading, setLoading] = useState(true)
  const [ready, setReady] = useState(false)
  const [stats, setStats] = useState({
    patrolsToday: 0,
    missedPatrols: 0,
    activeGuards: 0,
    totalCheckpoints: 0,
    completionRate: 0,
  })

  useEffect(() => {
    loadDashboardData()
    const interval = setInterval(loadDashboardData, 5000)
    return () => clearInterval(interval)
  }, [])

  async function loadDashboardData() {
    setLoading(true)
    try {
      const token = getToken()
      const headers = { Authorization: `Bearer ${token}` }

      const [statsRes, timelineRes, guardRes, patrolRes, incidentRes] = await Promise.all([
        api.get('/dashboard/stats', { headers }),
        api.get('/dashboard/timeline', { headers }),
        api.get('/dashboard/guard-performance', { headers }),
        api.get('/patrol-assignments', { headers }),
        api.get('/incidents', { headers }),
      ])

      setStats({
        patrolsToday: Number(statsRes.data.patrolsToday) || 0,
        missedPatrols: Number(statsRes.data.missedPatrols) || 0,
        activeGuards: Number(statsRes.data.activeGuards) || 0,
        totalCheckpoints: Number(statsRes.data.totalCheckpoints) || 0,
        completionRate: Number(statsRes.data.completionRate) || 0,
      })
      setTimelineData(Array.isArray(timelineRes.data) ? timelineRes.data : [])
      setGuardPerformance(Array.isArray(guardRes.data) ? guardRes.data : [])
      setAssignments(Array.isArray(patrolRes.data) ? patrolRes.data : [])
      setIncidentCount(Array.isArray(incidentRes.data) ? incidentRes.data.length : 0)
      setLoadError('')
    } catch (err) {
      console.error('Failed to load dashboard data:', err)
      setLoadError('Live dashboard data could not be loaded.')
    } finally {
      setLoading(false)
      setReady(true)
    }
  }

  if (!ready) {
    return <LoadingSkeleton variant="dashboard" />
  }

  const inactiveGuards = guardPerformance.filter(guard => Number(guard.scansToday) === 0)

  return (
    <div className="space-y-5">
      <PageHeader
        title="Command Center"
        subtitle="Live patrol status across assigned guards and checkpoints."
        actions={
          <button
            type="button"
            onClick={loadDashboardData}
            disabled={loading}
            className="ui-btn ui-btn-secondary disabled:opacity-50"
          >
            {loading ? 'Refreshing' : 'Refresh'}
          </button>
        }
      />

      {loadError && (
        <div className="rounded-lg border border-[color:var(--danger)]/30 bg-[color:var(--danger-soft)] px-4 py-3 text-sm text-[color:var(--danger)]">
          {loadError}
        </div>
      )}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <MetricTile label="Patrols today" value={stats.patrolsToday} hint={`${stats.completionRate}% completion`} />
        <MetricTile
          label="Missed patrols"
          value={stats.missedPatrols}
          tone={stats.missedPatrols > 0 ? 'danger' : 'success'}
        />
        <MetricTile label="Active guards" value={stats.activeGuards} hint={`${stats.totalCheckpoints} checkpoints`} />
        <MetricTile
          label="Open incidents"
          value={incidentCount}
          tone={incidentCount > 0 ? 'warning' : 'neutral'}
        />
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <Panel className="xl:col-span-2">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="text-sm font-semibold">Live scan timeline</h3>
            <button
              type="button"
              onClick={() => navigate('/patrols')}
              className="inline-flex items-center gap-1 text-xs font-medium text-[color:var(--accent)]"
            >
              View logs
            </button>
          </div>

          {timelineData.length === 0 ? (
            <p className="py-8 text-center text-sm text-[color:var(--text-muted)]">
              No patrol activity yet. Scans appear here when guards check in.
            </p>
          ) : (
            <div className="divide-y divide-[color:var(--border)]">
              {timelineData.slice(0, 8).map((scan) => {
                const isFailed = scan.result === 'failed'
                const scanTime = new Date(scan.scannedAt)
                return (
                  <div key={scan.id} className="flex items-start justify-between gap-3 py-3">
                    <div>
                      <p className="text-sm font-medium">{scan.guardName}</p>
                      <p className="mt-1 text-xs text-[color:var(--text-muted)]">
                        {scan.checkpointName}
                      </p>
                      {isFailed && scan.failureReason && (
                        <p className="mt-1 text-xs text-[color:var(--danger)]">{scan.failureReason}</p>
                      )}
                    </div>
                    <div className="text-right">
                      <StatusBadge>{isFailed ? 'Failed' : 'Passed'}</StatusBadge>
                      <p className="mt-1 text-xs tabular-nums text-[color:var(--text-muted)]">
                        {scanTime.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </p>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </Panel>

        <div className="space-y-4">
          <Panel>
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-sm font-semibold">Assignments</h3>
              <button
                type="button"
                onClick={() => navigate('/upcoming-patrols')}
                className="text-xs font-medium text-[color:var(--accent)]"
              >
                Manage
              </button>
            </div>
            {assignments.length === 0 ? (
              <p className="text-sm text-[color:var(--text-muted)]">No checkpoints assigned.</p>
            ) : (
              <div className="space-y-3">
                {assignments.map((patrol) => {
                  const complete = patrol.completedToday === patrol.totalAssigned
                  return (
                    <div key={patrol.guardId} className="rounded-lg border border-[color:var(--border)] bg-[color:var(--bg-muted)] p-3">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-sm font-medium">{patrol.guardName}</p>
                        <StatusBadge>{complete ? 'Complete' : 'In Progress'}</StatusBadge>
                      </div>
                      <p className="mt-1 text-xs text-[color:var(--text-muted)]">
                        {patrol.completedToday}/{patrol.totalAssigned} checkpoints
                      </p>
                    </div>
                  )
                })}
              </div>
            )}
          </Panel>

          <Panel>
            <div className="mb-4">
              <h3 className="text-sm font-semibold">Attention</h3>
            </div>
            {inactiveGuards.length === 0 && stats.missedPatrols === 0 ? (
              <p className="text-sm text-[color:var(--text-muted)]">No outstanding alerts.</p>
            ) : (
              <div className="space-y-2">
                {stats.missedPatrols > 0 && (
                  <div className="rounded-lg border border-[color:var(--danger)]/30 bg-[color:var(--danger-soft)] px-3 py-2 text-sm">
                    {stats.missedPatrols} missed patrol{stats.missedPatrols === 1 ? '' : 's'} today
                  </div>
                )}
                {inactiveGuards.slice(0, 4).map(guard => (
                  <div key={guard.id} className="rounded-lg border border-[color:var(--warning)]/30 bg-[color:var(--warning-soft)] px-3 py-2 text-sm">
                    No activity: {guard.name}
                  </div>
                ))}
              </div>
            )}
          </Panel>
        </div>
      </div>

      <Panel>
        <h3 className="mb-3 text-sm font-semibold">Guard activity today</h3>
        {guardPerformance.length === 0 ? (
          <p className="text-sm text-[color:var(--text-muted)]">No guard performance data yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[color:var(--border)] text-left text-xs uppercase tracking-wide text-[color:var(--text-muted)]">
                  <th className="py-2 pr-4 font-medium">Guard</th>
                  <th className="py-2 pr-4 font-medium">Scans</th>
                  <th className="py-2 pr-4 font-medium">Checkpoints</th>
                  <th className="py-2 font-medium">Last scan</th>
                </tr>
              </thead>
              <tbody>
                {guardPerformance.map(guard => (
                  <tr key={guard.id} className="border-b border-[color:var(--border)]/70">
                    <td className="py-2.5 pr-4 font-medium">{guard.name}</td>
                    <td className="py-2.5 pr-4 tabular-nums">{guard.scansToday}</td>
                    <td className="py-2.5 pr-4 tabular-nums">{guard.uniqueCheckpointsToday}</td>
                    <td className="py-2.5 text-[color:var(--text-muted)]">
                      {guard.lastScan ? new Date(guard.lastScan).toLocaleString() : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </div>
  )
}
