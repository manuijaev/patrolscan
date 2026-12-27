import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import api from '../api/axios'
import { getToken } from '../auth/authStore'
import PageHeader from '../components/ui/PageHeader'
import Panel from '../components/ui/Panel'
import LoadingSkeleton from '../components/ui/LoadingSkeleton'
import {
  AreaChart,
  Area,
  BarChart,
  Bar,
  LineChart,
  Line,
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
import { IconDownload, IconCalendar, IconTrendingUp } from '@tabler/icons-react'
import { exportPatrolReport } from '../utils/exportReport'

export default function Analytics() {
  const navigate = useNavigate()
  const [loading, setLoading] = useState(true)
  const [dateRange, setDateRange] = useState('week') // 'today' | 'week' | 'month'
  const [scans, setScans] = useState([])
  const [guards, setGuards] = useState([])
  const [checkpoints, setCheckpoints] = useState([])
  const [incidents, setIncidents] = useState([])

  useEffect(() => {
    loadAnalyticsData()
  }, [dateRange])

  async function loadAnalyticsData() {
    setLoading(true)
    try {
      const token = getToken()
      const headers = { Authorization: `Bearer ${token}` }

      const now = new Date()
      let startDate

      switch (dateRange) {
        case 'today':
          startDate = new Date(now)
          startDate.setHours(0, 0, 0, 0)
          break
        case 'week':
          startDate = new Date(now)
          startDate.setDate(now.getDate() - 7)
          break
        case 'month':
          startDate = new Date(now)
          startDate.setDate(now.getDate() - 30)
          break
        default:
          startDate = new Date(now)
          startDate.setDate(now.getDate() - 7)
      }

      const [scansRes, guardsRes, checkpointsRes, incidentsRes] = await Promise.all([
        api.get(`/scans/date-range?startDate=${startDate.toISOString()}&endDate=${now.toISOString()}`, { headers }).catch(() => ({ data: [] })),
        api.get('/guards', { headers }).catch(() => ({ data: [] })),
        api.get('/checkpoints', { headers }).catch(() => ({ data: [] })),
        api.get('/incidents', { headers }).catch(() => ({ data: [] })),
      ])

      setScans(scansRes.data || [])
      setGuards(guardsRes.data || [])
      setCheckpoints(checkpointsRes.data || [])
      setIncidents(incidentsRes.data || [])
    } catch (error) {
      console.error('Failed to load analytics:', error)
    } finally {
      setLoading(false)
    }
  }

  if (loading) {
    return <LoadingSkeleton variant="dashboard" />
  }

  // Filter scans to exclude alerts
  const regularScans = scans.filter(s => s.isAlert !== true)
  const passedScans = regularScans.filter(s => s.result !== 'failed')
  const failedScans = regularScans.filter(s => s.result === 'failed')

  // Calculate metrics
  const totalScans = regularScans.length
  const passRate = totalScans > 0 ? Math.round((passedScans.length / totalScans) * 100) : 0
  const uniqueGuards = new Set(regularScans.map(s => s.guardId)).size
  const uniqueCheckpoints = new Set(regularScans.map(s => s.checkpointId)).size

  // Guard Performance
  const guardPerformance = guards
    .map(guard => {
      const guardScans = regularScans.filter(s => s.guardId === guard.id)
      const guardPassed = guardScans.filter(s => s.result !== 'failed')
      return {
        name: guard.name.split(' ')[0], // First name only
        scans: guardScans.length,
        passed: guardPassed.length,
        failed: guardScans.length - guardPassed.length,
        rate: guardScans.length > 0 ? Math.round((guardPassed.length / guardScans.length) * 100) : 0,
      }
    })
    .filter(g => g.scans > 0)
    .sort((a, b) => b.scans - a.scans)
    .slice(0, 10)

  // Checkpoint Coverage
  const checkpointCoverage = checkpoints
    .map(cp => {
      const cpScans = regularScans.filter(s => s.checkpointId === cp.id)
      const cpPassed = cpScans.filter(s => s.result !== 'failed')
      return {
        name: cp.name.length > 15 ? cp.name.substring(0, 15) + '...' : cp.name,
        scans: cpScans.length,
        passed: cpPassed.length,
        failed: cpScans.length - cpPassed.length,
      }
    })
    .filter(cp => cp.scans > 0)
    .sort((a, b) => b.scans - a.scans)
    .slice(0, 10)

  // Daily Activity Trend
  const dailyActivity = {}
  regularScans.forEach(scan => {
    const date = new Date(scan.scannedAt).toLocaleDateString('en-US', { 
      month: 'short', 
      day: 'numeric' 
    })
    if (!dailyActivity[date]) {
      dailyActivity[date] = { date, passed: 0, failed: 0 }
    }
    if (scan.result === 'failed') {
      dailyActivity[date].failed++
    } else {
      dailyActivity[date].passed++
    }
  })
  const dailyTrend = Object.values(dailyActivity).slice(-7) // Last 7 days

  // Status Distribution
  const statusData = [
    { name: 'Passed', value: passedScans.length, color: '#10b981' },
    { name: 'Failed', value: failedScans.length, color: '#ef4444' },
  ]

  // Incident Analysis
  const incidentsByType = {}
  incidents.forEach(inc => {
    const type = inc.type || 'Other'
    incidentsByType[type] = (incidentsByType[type] || 0) + 1
  })
  const incidentData = Object.entries(incidentsByType)
    .map(([name, value]) => ({ name, value }))
    .sort((a, b) => b.value - a.value)

  function exportAnalyticsPDF() {
    exportPatrolReport(regularScans, {
      title: 'Analytics Report',
      dateRange: dateRange === 'today' ? 'Today' : dateRange === 'week' ? 'Last 7 Days' : 'Last 30 Days',
      generatedBy: 'PatrolScan Admin',
      includeCharts: false,
    })
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Analytics"
        subtitle="Performance insights and trends across your patrol operations."
        actions={
          <div className="flex items-center gap-3">
            <select
              value={dateRange}
              onChange={(e) => setDateRange(e.target.value)}
              className="ui-input text-sm"
            >
              <option value="today">Today</option>
              <option value="week">Last 7 Days</option>
              <option value="month">Last 30 Days</option>
            </select>
            <button
              onClick={exportAnalyticsPDF}
              className="ui-btn ui-btn-primary flex items-center gap-2"
            >
              <IconDownload className="w-4 h-4" />
              <span className="hidden sm:inline">Export PDF</span>
            </button>
          </div>
        }
      />

      {/* Key Metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Panel className="p-4">
          <p className="text-xs text-[color:var(--text-muted)] mb-1">Total Scans</p>
          <p className="text-2xl font-bold">{totalScans}</p>
          <div className="mt-2 flex items-center gap-1 text-xs text-[color:var(--success)]">
            <IconTrendingUp className="w-3 h-3" />
            <span>{passRate}% pass rate</span>
          </div>
        </Panel>

        <Panel className="p-4">
          <p className="text-xs text-[color:var(--text-muted)] mb-1">Active Guards</p>
          <p className="text-2xl font-bold">{uniqueGuards}</p>
          <p className="text-xs text-[color:var(--text-muted)] mt-2">
            of {guards.length} total
          </p>
        </Panel>

        <Panel className="p-4">
          <p className="text-xs text-[color:var(--text-muted)] mb-1">Checkpoints</p>
          <p className="text-2xl font-bold">{uniqueCheckpoints}</p>
          <p className="text-xs text-[color:var(--text-muted)] mt-2">
            visited this period
          </p>
        </Panel>

        <Panel className="p-4">
          <p className="text-xs text-[color:var(--text-muted)] mb-1">Incidents</p>
          <p className="text-2xl font-bold">{incidents.length}</p>
          <p className="text-xs text-[color:var(--text-muted)] mt-2">
            {incidents.filter(i => !i.resolved).length} pending
          </p>
        </Panel>
      </div>

      {/* Activity Trend */}
      {dailyTrend.length > 0 && (
        <Panel>
          <h3 className="text-sm font-semibold mb-4">Activity Trend</h3>
          <ResponsiveContainer width="100%" height={250}>
            <AreaChart data={dailyTrend}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" opacity={0.3} />
              <XAxis 
                dataKey="date" 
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
              <Legend wrapperStyle={{ fontSize: '12px' }} />
              <Area 
                type="monotone" 
                dataKey="passed" 
                stackId="1"
                stroke="#10b981" 
                fill="#10b981" 
                fillOpacity={0.6}
                name="Passed"
              />
              <Area 
                type="monotone" 
                dataKey="failed" 
                stackId="1"
                stroke="#ef4444" 
                fill="#ef4444" 
                fillOpacity={0.6}
                name="Failed"
              />
            </AreaChart>
          </ResponsiveContainer>
        </Panel>
      )}

      {/* Two Column Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Guard Performance */}
        {guardPerformance.length > 0 && (
          <Panel>
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-sm font-semibold">Guard Performance</h3>
              <button
                onClick={() => navigate('/guards')}
                className="text-xs text-[color:var(--accent)] hover:underline"
              >
                View all
              </button>
            </div>
            <ResponsiveContainer width="100%" height={300}>
              <BarChart data={guardPerformance} layout="horizontal">
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" opacity={0.3} />
                <XAxis type="number" stroke="var(--text-muted)" style={{ fontSize: '11px' }} />
                <YAxis 
                  type="category" 
                  dataKey="name" 
                  stroke="var(--text-muted)" 
                  style={{ fontSize: '11px' }}
                  width={80}
                />
                <Tooltip 
                  contentStyle={{
                    backgroundColor: 'var(--panel)',
                    border: '1px solid var(--border)',
                    borderRadius: '8px',
                    fontSize: '12px',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Bar dataKey="passed" fill="#10b981" name="Passed" radius={[0, 4, 4, 0]} />
                <Bar dataKey="failed" fill="#ef4444" name="Failed" radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </Panel>
        )}

        {/* Checkpoint Coverage */}
        {checkpointCoverage.length > 0 && (
          <Panel>
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-sm font-semibold">Checkpoint Coverage</h3>
              <button
                onClick={() => navigate('/checkpoints')}
                className="text-xs text-[color:var(--accent)] hover:underline"
              >
                View all
              </button>
            </div>
            <ResponsiveContainer width="100%" height={300}>
              <BarChart data={checkpointCoverage}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" opacity={0.3} />
                <XAxis 
                  dataKey="name" 
                  stroke="var(--text-muted)" 
                  style={{ fontSize: '10px' }}
                  angle={-45}
                  textAnchor="end"
                  height={80}
                />
                <YAxis stroke="var(--text-muted)" style={{ fontSize: '11px' }} />
                <Tooltip 
                  contentStyle={{
                    backgroundColor: 'var(--panel)',
                    border: '1px solid var(--border)',
                    borderRadius: '8px',
                    fontSize: '12px',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Bar dataKey="passed" fill="#10b981" name="Passed" radius={[4, 4, 0, 0]} />
                <Bar dataKey="failed" fill="#ef4444" name="Failed" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </Panel>
        )}
      </div>

      {/* Bottom Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Status Distribution */}
        {statusData.some(d => d.value > 0) && (
          <Panel>
            <h3 className="text-sm font-semibold mb-4">Scan Results</h3>
            <ResponsiveContainer width="100%" height={200}>
              <PieChart>
                <Pie
                  data={statusData}
                  cx="50%"
                  cy="50%"
                  innerRadius={50}
                  outerRadius={80}
                  paddingAngle={2}
                  dataKey="value"
                  label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}
                >
                  {statusData.map((entry, index) => (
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
              </PieChart>
            </ResponsiveContainer>
          </Panel>
        )}

        {/* Incident Analysis */}
        {incidentData.length > 0 && (
          <Panel>
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-sm font-semibold">Incidents by Type</h3>
              <button
                onClick={() => navigate('/incidents')}
                className="text-xs text-[color:var(--accent)] hover:underline"
              >
                View all
              </button>
            </div>
            <div className="space-y-3">
              {incidentData.map((item, index) => {
                const total = incidentData.reduce((sum, i) => sum + i.value, 0)
                const percentage = Math.round((item.value / total) * 100)
                return (
                  <div key={index}>
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-sm">{item.name}</span>
                      <span className="text-sm font-semibold">{item.value}</span>
                    </div>
                    <div className="w-full bg-[color:var(--border)] rounded-full h-2">
                      <div
                        className="bg-[color:var(--accent)] h-2 rounded-full transition-all"
                        style={{ width: `${percentage}%` }}
                      />
                    </div>
                  </div>
                )
              })}
            </div>
          </Panel>
        )}
      </div>

      {/* Top Performers */}
      {guardPerformance.length > 0 && (
        <Panel>
          <h3 className="text-sm font-semibold mb-4">Top Performers</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {guardPerformance.slice(0, 6).map((guard, index) => (
              <div
                key={index}
                className="border border-[color:var(--border)] rounded-lg p-3 hover:border-[color:var(--accent)] transition"
              >
                <div className="flex items-center justify-between mb-2">
                  <div className="w-10 h-10 rounded-full bg-gradient-to-br from-blue-500 to-purple-600 flex items-center justify-center text-white font-semibold">
                    {guard.name.charAt(0)}
                  </div>
                  <span className="text-lg font-bold">{guard.rate}%</span>
                </div>
                <p className="text-sm font-medium mb-1">{guard.name}</p>
                <p className="text-xs text-[color:var(--text-muted)]">
                  {guard.scans} scans • {guard.passed} passed
                </p>
              </div>
            ))}
          </div>
        </Panel>
      )}
    </div>
  )
}
