import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import api from '../api/axios'
import { getToken } from '../auth/authStore'
import PageHeader from '../components/ui/PageHeader'
import Panel from '../components/ui/Panel'
import MetricTile from '../components/ui/MetricTile'
import StatusBadge from '../components/ui/StatusBadge'
import LoadingSkeleton from '../components/ui/LoadingSkeleton'
import {
  AreaChart,
  Area,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from 'recharts'
import { IconRefresh, IconAlertTriangle, IconClock, IconCircleCheck } from '@tabler/icons-react'

export default function Dashboard() {
  const navigate = useNavigate()
  const [timelineData, setTimelineData] = useState([])
  const [guardPerformance, setGuardPerformance] = useState([])
  const [assignments, setAssignments] = useState([])
  const [incidentCount, setIncidentCount] = useState(0)
  const [alerts, setAlerts] = useState([])
  const [loadError, setLoadError] = useState('')
  const [loading, setLoading] = useState(true)
  const [ready, setReady] = useState(false)
  const [lastRefreshTime, setLastRefreshTime] = useState(null)
  const [stats, setStats] = useState({
    patrolsToday: 0,
    missedPatrols: 0,
    activeGuards: 0,
    totalCheckpoints: 0,
    completionRate: 0,
    efficiencyScore: 0,
    onTimeRate: 0,
    qualityRate: 0,
  })
  const [chartPeriod, setChartPeriod] = useState('today') // 'today' | 'week'

  useEffect(() => {
    loadDashboardData()
    const interval = setInterval(loadDashboardData, 10000) // Every 10 seconds
    return () => clearInterval(interval)
  }, [])

  async function loadDashboardData() {
    setLoading(true)
    try {
      const token = getToken()
      const headers = { Authorization: `Bearer ${token}` }

      const [statsRes, timelineRes, guardRes, assignmentsRes, incidentRes, notificationsRes] = await Promise.all([
        api.get('/dashboard/stats', { headers }).catch(() => ({ data: { patrolsToday: 0, missedPatrols: 0, activeGuards: 0, totalCheckpoints: 0, completionRate: 0, efficiencyScore: 0, onTimeRate: 0, qualityRate: 0 } })),
        api.get('/dashboard/timeline', { headers }).catch(() => ({ data: [] })),
        api.get('/dashboard/guard-performance', { headers }).catch(() => ({ data: [] })),
        api.get('/assignments', { headers }).catch(() => ({ data: { assignments: [] } })),
        api.get('/incidents', { headers }).catch(() => ({ data: [] })),
        api.get('/dashboard/notifications', { headers }).catch(() => ({ data: [] })),
      ])

      setStats({
        patrolsToday: Number(statsRes.data.patrolsToday) || 0,
        missedPatrols: Number(statsRes.data.missedPatrols) || 0,
        activeGuards: Number(statsRes.data.activeGuards) || 0,
        totalCheckpoints: Number(statsRes.data.totalCheckpoints) || 0,
        completionRate: Number(statsRes.data.completionRate) || 0,
        efficiencyScore: Number(statsRes.data.efficiencyScore) || 0,
        onTimeRate: Number(statsRes.data.onTimeRate) || 0,
        qualityRate: Number(statsRes.data.qualityRate) || 0,
      })
      setTimelineData(Array.isArray(timelineRes.data) ? timelineRes.data : [])
      setGuardPerformance(Array.isArray(guardRes.data) ? guardRes.data : [])
      
      // Filter assignments to only show active ones
      const allAssignments = assignmentsRes.data.assignments || []
      const activeAssignments = allAssignments.filter(a => a.status === 'in_progress')
      
      // Transform to match old patrol-assignments format
      const transformedAssignments = activeAssignments.map(assignment => {
        // Count completed checkpoints today (would need actual scan data for accuracy)
        // For now, using progress data from assignment
        const completedToday = assignment.progress?.completed || 0
        const totalAssigned = assignment.progress?.total || assignment.checkpointIds?.length || 0
        
        return {
          guardId: assignment.guardId,
          guardName: assignment.guardName,
          completedToday,
          totalAssigned
        }
      })
      
      setAssignments(transformedAssignments)
      setIncidentCount(Array.isArray(incidentRes.data) ? incidentRes.data.length : 0)
      
      // Get critical alerts (high-priority items only - SOS/emergency alerts disabled)
      const criticalAlerts = Array.isArray(notificationsRes.data)
        ? notificationsRes.data
            .filter(n => 
              n.type !== 'emergency_alert' && // Filter out SOS alerts (feature disabled)
              n.severity === 'critical' && 
              !n.acknowledged
            )
            .slice(0, 5)
        : []
      setAlerts(criticalAlerts)
      
      setLoadError('')
      setLastRefreshTime(new Date())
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

  // Prepare chart data
  const performanceMetrics = [
    { name: 'Completion', value: stats.completionRate, color: '#3b82f6' },
    { name: 'On-time', value: stats.onTimeRate, color: '#10b981' },
    { name: 'Quality', value: stats.qualityRate, color: '#8b5cf6' },
    { name: 'Efficiency', value: stats.efficiencyScore, color: '#f59e0b' },
  ]

  const guardActivityData = guardPerformance
    .slice(0, 10)
    .map(guard => ({
      name: guard.name.split(' ')[0], // First name only for compact display
      scans: guard.scansToday,
      checkpoints: guard.uniqueCheckpointsToday,
    }))

  const statusDistribution = [
    { name: 'Completed', value: stats.patrolsToday, color: '#10b981' },
    { name: 'Missed', value: stats.missedPatrols, color: '#ef4444' },
  ]

  return (
    <div className="space-y-5">
      <PageHeader
        title="Command Center"
        subtitle="Live patrol status across assigned guards and checkpoints."
        actions={
          <div className="flex items-center gap-3">
            {lastRefreshTime && (
              <span className="text-xs text-[color:var(--text-muted)] hidden sm:block">
                Last updated: {lastRefreshTime.toLocaleTimeString()}
              </span>
            )}
            <button
              type="button"
              onClick={loadDashboardData}
              disabled={loading}
              className="ui-btn ui-btn-secondary disabled:opacity-50 flex items-center gap-2"
            >
              <IconRefresh className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">{loading ? 'Refreshing' : 'Refresh'}</span>
            </button>
          </div>
        }
      />

      {/* Critical Alerts Banner */}
      {alerts.length > 0 && (
        <div className="rounded-lg border border-[color:var(--danger)]/30 bg-[color:var(--danger-soft)] overflow-hidden">
          <div className="px-4 py-3 border-b border-[color:var(--danger)]/20 flex items-center gap-2">
            <IconAlertTriangle className="w-5 h-5 text-[color:var(--danger)]" />
            <h3 className="text-sm font-semibold text-[color:var(--danger)]">
              Critical Alerts ({alerts.length})
            </h3>
          </div>
          <div className="divide-y divide-[color:var(--danger)]/10">
            {alerts.map((alert) => (
              <button
                key={alert.id}
                onClick={() => navigate(alert.action?.path || '/incidents')}
                className="w-full px-4 py-3 text-left hover:bg-[color:var(--danger)]/5 transition"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex-1">
                    <p className="text-sm font-medium text-[color:var(--text)]">{alert.title}</p>
                    <p className="text-xs text-[color:var(--text-muted)] mt-1">{alert.detail}</p>
                  </div>
                  <span className="text-xs text-[color:var(--text-muted)] whitespace-nowrap">
                    {alert.timeAgoMinutes <= 0 ? 'Just now' : `${alert.timeAgoMinutes}m ago`}
                  </span>
                </div>
              </button>
            ))}
          </div>
        </div>
      )}

      {loadError && (
        <div className="rounded-lg border border-[color:var(--danger)]/30 bg-[color:var(--danger-soft)] px-4 py-3 text-sm text-[color:var(--danger)]">
          {loadError}
        </div>
      )}

      {/* Key Metrics */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <MetricTile 
          label="Patrols today" 
          value={stats.patrolsToday} 
          hint={`${stats.completionRate}% completion`}
        />
        <MetricTile
          label="Missed patrols"
          value={stats.missedPatrols}
          tone={stats.missedPatrols > 0 ? 'danger' : 'success'}
        />
        <MetricTile 
          label="Active guards" 
          value={stats.activeGuards} 
          hint={`${stats.totalCheckpoints} checkpoints`} 
        />
        <MetricTile
          label="Open incidents"
          value={incidentCount}
          tone={incidentCount > 0 ? 'warning' : 'neutral'}
        />
      </div>

      {/* Performance Metrics Chart */}
      <Panel>
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-sm font-semibold">Performance Metrics</h3>
          <div className="flex items-center gap-2">
            <span className="text-xs text-[color:var(--text-muted)]">
              Efficiency Score: <span className="font-semibold text-[color:var(--text)]">{stats.efficiencyScore}%</span>
            </span>
          </div>
        </div>
        <ResponsiveContainer width="100%" height={200}>
          <BarChart data={performanceMetrics}>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" opacity={0.3} />
            <XAxis 
              dataKey="name" 
              stroke="var(--text-muted)" 
              style={{ fontSize: '12px' }}
            />
            <YAxis 
              stroke="var(--text-muted)" 
              style={{ fontSize: '12px' }}
              domain={[0, 100]}
            />
            <Tooltip 
              contentStyle={{
                backgroundColor: 'var(--panel)',
                border: '1px solid var(--border)',
                borderRadius: '8px',
                fontSize: '12px',
              }}
              formatter={(value) => `${value}%`}
            />
            <Bar dataKey="value" radius={[6, 6, 0, 0]}>
              {performanceMetrics.map((entry, index) => (
                <Cell key={`cell-${index}`} fill={entry.color} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </Panel>

      {/* Two Column Layout */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        {/* Left: Activity Timeline & Guard Performance */}
        <div className="xl:col-span-2 space-y-4">
          {/* Guard Performance Chart */}
          <Panel>
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-sm font-semibold">Guard Activity Today</h3>
              <button
                type="button"
                onClick={() => navigate('/guards')}
                className="text-xs font-medium text-[color:var(--accent)]"
              >
                View all
              </button>
            </div>
            {guardActivityData.length === 0 ? (
              <p className="py-8 text-center text-sm text-[color:var(--text-muted)]">
                No guard activity yet today.
              </p>
            ) : (
              <ResponsiveContainer width="100%" height={250}>
                <BarChart data={guardActivityData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" opacity={0.3} />
                  <XAxis 
                    dataKey="name" 
                    stroke="var(--text-muted)" 
                    style={{ fontSize: '11px' }}
                  />
                  <YAxis 
                    stroke="var(--text-muted)" 
                    style={{ fontSize: '11px' }}
                  />
                  <Tooltip 
                    contentStyle={{
                      backgroundColor: 'var(--panel)',
                      border: '1px solid var(--border)',
                      borderRadius: '8px',
                      fontSize: '12px',
                    }}
                  />
                  <Legend 
                    wrapperStyle={{ fontSize: '12px' }}
                  />
                  <Bar dataKey="scans" fill="#3b82f6" name="Scans" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="checkpoints" fill="#10b981" name="Checkpoints" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </Panel>

          {/* Recent Activity Feed */}
          <Panel>
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-sm font-semibold">Recent Activity</h3>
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
                {timelineData.slice(0, 10).map((scan) => {
                  const isFailed = scan.result === 'failed'
                  const scanTime = new Date(scan.scannedAt)
                  const minutesAgo = Math.floor((Date.now() - scanTime) / 60000)
                  const timeDisplay = minutesAgo < 1 
                    ? 'Just now'
                    : minutesAgo < 60
                    ? `${minutesAgo}m ago`
                    : scanTime.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                  
                  return (
                    <div key={scan.id} className="flex items-start justify-between gap-3 py-3">
                      <div className="flex items-start gap-3 flex-1">
                        <div className={`w-2 h-2 rounded-full mt-1.5 flex-shrink-0 ${
                          isFailed ? 'bg-[color:var(--danger)]' : 'bg-[color:var(--success)]'
                        }`} />
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium">{scan.guardName}</p>
                          <p className="mt-0.5 text-xs text-[color:var(--text-muted)]">
                            {isFailed ? 'Failed to scan' : 'Scanned'} {scan.checkpointName}
                          </p>
                          {isFailed && scan.failureReason && (
                            <p className="mt-1 text-xs text-[color:var(--danger)]">{scan.failureReason}</p>
                          )}
                        </div>
                      </div>
                      <div className="text-right flex-shrink-0">
                        <StatusBadge>{isFailed ? 'Failed' : 'Passed'}</StatusBadge>
                        <p className="mt-1 text-xs tabular-nums text-[color:var(--text-muted)]">
                          {timeDisplay}
                        </p>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </Panel>
        </div>

        {/* Right: Sidebar - Status & Attention */}
        <div className="space-y-4">
          {/* Patrol Status Distribution */}
          {stats.patrolsToday + stats.missedPatrols > 0 && (
            <Panel>
              <div className="mb-4">
                <h3 className="text-sm font-semibold">Today's Status</h3>
              </div>
              <ResponsiveContainer width="100%" height={180}>
                <PieChart>
                  <Pie
                    data={statusDistribution}
                    cx="50%"
                    cy="50%"
                    innerRadius={50}
                    outerRadius={70}
                    paddingAngle={2}
                    dataKey="value"
                  >
                    {statusDistribution.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip 
                    contentStyle={{
                      backgroundColor: 'var(--panel)',
                      border: '1px solid var(--border)',
                      borderRadius: '8px',
                      fontSize: '12px',
                    }}
                  />
                  <Legend 
                    wrapperStyle={{ fontSize: '12px' }}
                  />
                </PieChart>
              </ResponsiveContainer>
            </Panel>
          )}

          {/* Active Assignments */}
          <Panel>
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-sm font-semibold">Assignments</h3>
              <button
                type="button"
                onClick={() => navigate('/assignments')}
                className="text-xs font-medium text-[color:var(--accent)]"
              >
                Manage
              </button>
            </div>
            {assignments.length === 0 ? (
              <p className="text-sm text-[color:var(--text-muted)]">No active assignments</p>
            ) : (
              <div className="space-y-3">
                {assignments.slice(0, 5).map((patrol) => {
                  const complete = patrol.completedToday === patrol.totalAssigned
                  const percentage = patrol.totalAssigned > 0
                    ? Math.round((patrol.completedToday / patrol.totalAssigned) * 100)
                    : 0
                  
                  return (
                    <div key={patrol.guardId} className="rounded-lg border border-[color:var(--border)] bg-[color:var(--bg-muted)] p-3">
                      <div className="flex items-center justify-between gap-2 mb-2">
                        <p className="text-sm font-medium">{patrol.guardName}</p>
                        <StatusBadge>{complete ? 'Complete' : 'In Progress'}</StatusBadge>
                      </div>
                      <p className="text-xs text-[color:var(--text-muted)] mb-2">
                        {patrol.completedToday}/{patrol.totalAssigned} checkpoints
                      </p>
                      <div className="w-full bg-[color:var(--border)] rounded-full h-1.5">
                        <div
                          className="bg-[color:var(--accent)] h-1.5 rounded-full transition-all"
                          style={{ width: `${percentage}%` }}
                        />
                      </div>
                    </div>
                  )
                })}
                {assignments.length > 5 && (
                  <button
                    onClick={() => navigate('/assignments')}
                    className="text-xs text-[color:var(--accent)] hover:underline"
                  >
                    +{assignments.length - 5} more
                  </button>
                )}
              </div>
            )}
          </Panel>

          {/* Attention Required */}
          <Panel>
            <div className="mb-4">
              <h3 className="text-sm font-semibold">Attention Required</h3>
            </div>
            {inactiveGuards.length === 0 && stats.missedPatrols === 0 ? (
              <div className="text-center py-6">
                <IconCircleCheck className="w-12 h-12 mx-auto text-[color:var(--success)] mb-2" />
                <p className="text-sm text-[color:var(--text-muted)]">All systems operational</p>
              </div>
            ) : (
              <div className="space-y-2">
                {stats.missedPatrols > 0 && (
                  <div className="rounded-lg border border-[color:var(--danger)]/30 bg-[color:var(--danger-soft)] px-3 py-2 text-sm flex items-center gap-2">
                    <IconAlertTriangle className="w-4 h-4 text-[color:var(--danger)] flex-shrink-0" />
                    <span>{stats.missedPatrols} missed patrol{stats.missedPatrols === 1 ? '' : 's'} today</span>
                  </div>
                )}
                {inactiveGuards.slice(0, 4).map(guard => (
                  <div key={guard.id} className="rounded-lg border border-[color:var(--warning)]/30 bg-[color:var(--warning-soft)] px-3 py-2 text-sm flex items-center gap-2">
                    <IconClock className="w-4 h-4 text-[color:var(--warning)] flex-shrink-0" />
                    <span>No activity: {guard.name}</span>
                  </div>
                ))}
                {inactiveGuards.length > 4 && (
                  <button
                    onClick={() => navigate('/guards')}
                    className="text-xs text-[color:var(--accent)] hover:underline"
                  >
                    +{inactiveGuards.length - 4} more inactive
                  </button>
                )}
              </div>
            )}
          </Panel>
        </div>
      </div>
    </div>
  )
}
