import { useEffect, useState } from 'react'
import { toast } from 'react-hot-toast'
import {
  IconFilter,
  IconDownload,
  IconX,
  IconSearch,
  IconChevronLeft,
  IconChevronRight,
  IconEye,
  IconRefresh
} from '@tabler/icons-react'
import api from '../api/axios'
import { getToken } from '../auth/authStore'

export default function ActivityLog() {
  const [logs, setLogs] = useState([])
  const [stats, setStats] = useState(null)
  const [actionTypes, setActionTypes] = useState([])
  const [loading, setLoading] = useState(true)
  const [exporting, setExporting] = useState(false)
  
  // Filters
  const [filters, setFilters] = useState({
    action: '',
    actorRole: '',
    targetType: '',
    dateFrom: '',
    dateTo: '',
    search: ''
  })
  
  // Pagination
  const [page, setPage] = useState(1)
  const [pagination, setPagination] = useState({ total: 0, pages: 0, limit: 50 })
  
  // Detail modal
  const [selectedLog, setSelectedLog] = useState(null)
  const [showDetailModal, setShowDetailModal] = useState(false)

  useEffect(() => {
    loadLogs()
    loadStats()
    loadActionTypes()
  }, [page, filters])

  async function loadLogs() {
    try {
      setLoading(true)
      const token = getToken()
      
      const params = new URLSearchParams({ page: page.toString() })
      if (filters.action) params.append('action', filters.action)
      if (filters.actorRole) params.append('actorRole', filters.actorRole)
      if (filters.targetType) params.append('targetType', filters.targetType)
      if (filters.dateFrom) params.append('dateFrom', filters.dateFrom)
      if (filters.dateTo) params.append('dateTo', filters.dateTo)
      if (filters.search) params.append('search', filters.search)
      
      const res = await api.get(`/activity-log?${params.toString()}`, {
        headers: { Authorization: `Bearer ${token}` }
      })
      
      setLogs(res.data.logs || [])
      setPagination(res.data.pagination || { total: 0, pages: 0, limit: 50 })
    } catch (error) {
      console.error('Failed to load activity logs:', error)
      toast.error('Failed to load activity logs')
    } finally {
      setLoading(false)
    }
  }

  async function loadStats() {
    try {
      const token = getToken()
      const res = await api.get('/activity-log/stats', {
        headers: { Authorization: `Bearer ${token}` }
      })
      setStats(res.data)
    } catch (error) {
      console.error('Failed to load stats:', error)
    }
  }

  async function loadActionTypes() {
    try {
      const token = getToken()
      const res = await api.get('/activity-log/action-types', {
        headers: { Authorization: `Bearer ${token}` }
      })
      setActionTypes(res.data.actions || [])
    } catch (error) {
      console.error('Failed to load action types:', error)
    }
  }

  async function handleExport() {
    try {
      setExporting(true)
      const token = getToken()
      
      const params = new URLSearchParams()
      if (filters.action) params.append('action', filters.action)
      if (filters.actorRole) params.append('actorRole', filters.actorRole)
      if (filters.targetType) params.append('targetType', filters.targetType)
      if (filters.dateFrom) params.append('dateFrom', filters.dateFrom)
      if (filters.dateTo) params.append('dateTo', filters.dateTo)
      
      const res = await fetch(`http://localhost:5000/api/activity-log/export?${params.toString()}`, {
        headers: { Authorization: `Bearer ${token}` }
      })
      
      const blob = await res.blob()
      const url = window.URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `activity-log-${Date.now()}.csv`
      document.body.appendChild(a)
      a.click()
      a.remove()
      window.URL.revokeObjectURL(url)
      
      toast.success('Activity log exported')
    } catch (error) {
      console.error('Export failed:', error)
      toast.error('Failed to export activity log')
    } finally {
      setExporting(false)
    }
  }

  function handleFilterChange(key, value) {
    setFilters(prev => ({ ...prev, [key]: value }))
    setPage(1) // Reset to first page when filters change
  }

  function clearFilters() {
    setFilters({
      action: '',
      actorRole: '',
      targetType: '',
      dateFrom: '',
      dateTo: '',
      search: ''
    })
    setPage(1)
  }

  function formatDate(isoString) {
    const date = new Date(isoString)
    return date.toLocaleString([], { 
      month: 'short', 
      day: 'numeric', 
      hour: '2-digit', 
      minute: '2-digit'
    })
  }

  function getActionBadgeColor(action) {
    if (action.includes('.create')) return 'bg-green-500/10 text-green-600'
    if (action.includes('.update')) return 'bg-blue-500/10 text-blue-600'
    if (action.includes('.delete') || action.includes('.deactivate')) return 'bg-red-500/10 text-red-600'
    if (action.includes('.cancel')) return 'bg-orange-500/10 text-orange-600'
    if (action.includes('.reassign')) return 'bg-purple-500/10 text-purple-600'
    return 'bg-[color:var(--text-secondary)]/10 text-[color:var(--text-secondary)]'
  }

  function getRoleBadgeColor(role) {
    if (role === 'admin' || role === 'super-admin') return 'bg-indigo-500/10 text-indigo-600'
    if (role === 'supervisor') return 'bg-cyan-500/10 text-cyan-600'
    if (role === 'guard') return 'bg-teal-500/10 text-teal-600'
    return 'bg-[color:var(--text-secondary)]/10 text-[color:var(--text-secondary)]'
  }

  const hasActiveFilters = Object.values(filters).some(v => v !== '')

  return (
    <div className="p-6 space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-[color:var(--text)]">Activity Log</h1>
          <p className="text-sm text-[color:var(--text-secondary)] mt-1">
            View all system actions and changes
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={() => loadLogs()}
            disabled={loading}
            className="flex items-center gap-2 px-4 py-2 rounded-lg border border-[color:var(--border)] hover:bg-[color:var(--hover)] transition-colors disabled:opacity-50"
          >
            <IconRefresh size={18} className={loading ? 'animate-spin' : ''} />
            Refresh
          </button>
          <button
            onClick={handleExport}
            disabled={exporting}
            className="flex items-center gap-2 px-4 py-2 rounded-lg bg-[color:var(--primary)] text-white hover:opacity-90 transition-opacity disabled:opacity-50"
          >
            <IconDownload size={18} />
            {exporting ? 'Exporting...' : 'Export CSV'}
          </button>
        </div>
      </div>

      {/* Permissions Info Card */}
      <div className="bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800 rounded-xl p-4">
        <h3 className="font-semibold text-blue-900 dark:text-blue-100 mb-2">Activity Log Permissions</h3>
        <div className="text-sm text-blue-800 dark:text-blue-200 space-y-1">
          <p><strong>What you see:</strong> All actions performed in your branch (guard creation, assignment changes, settings updates, etc.)</p>
          <p><strong>Who can view:</strong> Admins and Supervisors can view activity logs</p>
          <p><strong>Who can export:</strong> Only Admins can export activity logs to CSV</p>
          <p><strong>What's logged:</strong> Every create, update, delete, cancel, and reassign action with timestamp, actor, and details</p>
          <p className="text-xs mt-2 opacity-80">Sensitive data (PINs, passwords, tokens) are automatically excluded from logs</p>
        </div>
      </div>

      {/* Stats Cards */}
      {stats && (
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <div className="bg-[color:var(--surface)] rounded-xl p-4 border border-[color:var(--border)]">
            <p className="text-sm text-[color:var(--text-secondary)] mb-1">Total Actions</p>
            <p className="text-2xl font-bold text-[color:var(--text)]">{stats.total.toLocaleString()}</p>
          </div>
          <div className="bg-[color:var(--surface)] rounded-xl p-4 border border-[color:var(--border)]">
            <p className="text-sm text-[color:var(--text-secondary)] mb-1">Last 24 Hours</p>
            <p className="text-2xl font-bold text-[color:var(--text)]">{stats.recent24h.toLocaleString()}</p>
          </div>
          <div className="bg-[color:var(--surface)] rounded-xl p-4 border border-[color:var(--border)]">
            <p className="text-sm text-[color:var(--text-secondary)] mb-1">Top Action</p>
            <p className="text-sm font-medium text-[color:var(--text)]">
              {stats.byAction[0]?.action || 'None'}
            </p>
            <p className="text-xs text-[color:var(--text-secondary)]">
              {stats.byAction[0]?.count || 0} times
            </p>
          </div>
          <div className="bg-[color:var(--surface)] rounded-xl p-4 border border-[color:var(--border)]">
            <p className="text-sm text-[color:var(--text-secondary)] mb-1">Most Active Role</p>
            <p className="text-sm font-medium text-[color:var(--text)]">
              {stats.byRole[0]?.role || 'None'}
            </p>
            <p className="text-xs text-[color:var(--text-secondary)]">
              {stats.byRole[0]?.count || 0} actions
            </p>
          </div>
        </div>
      )}

      {/* Filters */}
      <div className="bg-[color:var(--surface)] rounded-xl p-4 border border-[color:var(--border)]">
        <div className="flex items-center gap-2 mb-4">
          <IconFilter size={18} className="text-[color:var(--text-secondary)]" />
          <h2 className="font-medium text-[color:var(--text)]">Filters</h2>
          {hasActiveFilters && (
            <button
              onClick={clearFilters}
              className="ml-auto text-sm text-[color:var(--primary)] hover:underline"
            >
              Clear all
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-6 gap-3">
          {/* Search */}
          <div className="lg:col-span-2">
            <div className="relative">
              <IconSearch size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-[color:var(--text-secondary)]" />
              <input
                type="text"
                placeholder="Search..."
                value={filters.search}
                onChange={(e) => handleFilterChange('search', e.target.value)}
                className="w-full pl-10 pr-3 py-2 rounded-lg border border-[color:var(--border)] bg-[color:var(--bg)] text-[color:var(--text)] placeholder:text-[color:var(--text-secondary)]"
              />
            </div>
          </div>

          {/* Action Type */}
          <select
            value={filters.action}
            onChange={(e) => handleFilterChange('action', e.target.value)}
            className="px-3 py-2 rounded-lg border border-[color:var(--border)] bg-[color:var(--bg)] text-[color:var(--text)]"
          >
            <option value="">All Actions</option>
            {actionTypes.map(action => (
              <option key={action} value={action}>{action}</option>
            ))}
          </select>

          {/* Actor Role */}
          <select
            value={filters.actorRole}
            onChange={(e) => handleFilterChange('actorRole', e.target.value)}
            className="px-3 py-2 rounded-lg border border-[color:var(--border)] bg-[color:var(--bg)] text-[color:var(--text)]"
          >
            <option value="">All Roles</option>
            <option value="admin">Admin</option>
            <option value="super-admin">Super Admin</option>
            <option value="supervisor">Supervisor</option>
            <option value="guard">Guard</option>
            <option value="system">System</option>
          </select>

          {/* Target Type */}
          <select
            value={filters.targetType}
            onChange={(e) => handleFilterChange('targetType', e.target.value)}
            className="px-3 py-2 rounded-lg border border-[color:var(--border)] bg-[color:var(--bg)] text-[color:var(--text)]"
          >
            <option value="">All Targets</option>
            <option value="guard">Guard</option>
            <option value="checkpoint">Checkpoint</option>
            <option value="assignment">Assignment</option>
            <option value="settings">Settings</option>
            <option value="incident">Incident</option>
          </select>

          {/* Date From */}
          <input
            type="date"
            value={filters.dateFrom}
            onChange={(e) => handleFilterChange('dateFrom', e.target.value)}
            className="px-3 py-2 rounded-lg border border-[color:var(--border)] bg-[color:var(--bg)] text-[color:var(--text)]"
          />

          {/* Date To */}
          <input
            type="date"
            value={filters.dateTo}
            onChange={(e) => handleFilterChange('dateTo', e.target.value)}
            className="px-3 py-2 rounded-lg border border-[color:var(--border)] bg-[color:var(--bg)] text-[color:var(--text)]"
          />
        </div>
      </div>

      {/* Activity Table */}
      <div className="bg-[color:var(--surface)] rounded-xl border border-[color:var(--border)] overflow-hidden">
        {loading ? (
          <div className="p-12 text-center">
            <div className="inline-block animate-spin rounded-full h-8 w-8 border-4 border-[color:var(--primary)] border-t-transparent"></div>
            <p className="text-sm text-[color:var(--text-secondary)] mt-3">Loading activity log...</p>
          </div>
        ) : logs.length === 0 ? (
          <div className="p-12 text-center">
            <p className="text-[color:var(--text-secondary)]">No activity found</p>
            {hasActiveFilters && (
              <button
                onClick={clearFilters}
                className="mt-2 text-sm text-[color:var(--primary)] hover:underline"
              >
                Clear filters
              </button>
            )}
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="border-b border-[color:var(--border)] bg-[color:var(--hover)]">
                    <th className="text-left p-3 text-sm font-medium text-[color:var(--text-secondary)]">Date</th>
                    <th className="text-left p-3 text-sm font-medium text-[color:var(--text-secondary)]">Action</th>
                    <th className="text-left p-3 text-sm font-medium text-[color:var(--text-secondary)]">Actor</th>
                    <th className="text-left p-3 text-sm font-medium text-[color:var(--text-secondary)]">Target</th>
                    <th className="text-left p-3 text-sm font-medium text-[color:var(--text-secondary)]">Reason</th>
                    <th className="text-right p-3 text-sm font-medium text-[color:var(--text-secondary)]">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {logs.map((log) => (
                    <tr 
                      key={log.id} 
                      className="border-b border-[color:var(--border)] hover:bg-[color:var(--hover)] transition-colors cursor-pointer"
                      onClick={() => {
                        setSelectedLog(log)
                        setShowDetailModal(true)
                      }}
                    >
                      <td className="p-3 text-sm text-[color:var(--text)]">
                        {formatDate(log.createdAt)}
                      </td>
                      <td className="p-3">
                        <span className={`inline-block px-2 py-1 rounded text-xs font-medium ${getActionBadgeColor(log.action)}`}>
                          {log.action}
                        </span>
                      </td>
                      <td className="p-3">
                        <div className="flex flex-col">
                          <span className={`inline-block px-2 py-0.5 rounded text-xs font-medium ${getRoleBadgeColor(log.actorRole)} w-fit`}>
                            {log.actorRole}
                          </span>
                          <span className="text-xs text-[color:var(--text-secondary)] mt-1">ID: {log.actorId}</span>
                        </div>
                      </td>
                      <td className="p-3 text-sm text-[color:var(--text)]">
                        {log.targetType && (
                          <div>
                            <span className="text-[color:var(--text-secondary)]">{log.targetType}</span>
                            {log.targetId && <span className="ml-1">#{log.targetId}</span>}
                          </div>
                        )}
                      </td>
                      <td className="p-3 text-sm text-[color:var(--text)] max-w-xs truncate">
                        {log.reason || '-'}
                      </td>
                      <td className="p-3 text-right">
                        <button
                          onClick={() => {
                            setSelectedLog(log)
                            setShowDetailModal(true)
                          }}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded text-xs text-[color:var(--primary)] hover:bg-[color:var(--primary)]/10 transition-colors"
                        >
                          <IconEye size={16} />
                          Details
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Pagination */}
            <div className="flex items-center justify-between p-4 border-t border-[color:var(--border)]">
              <p className="text-sm text-[color:var(--text-secondary)]">
                Showing {((page - 1) * pagination.limit) + 1} to {Math.min(page * pagination.limit, pagination.total)} of {pagination.total} entries
              </p>

              <div className="flex items-center gap-2">
                <button
                  onClick={() => setPage(p => Math.max(1, p - 1))}
                  disabled={page === 1}
                  className="p-2 rounded-lg border border-[color:var(--border)] hover:bg-[color:var(--hover)] transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <IconChevronLeft size={18} />
                </button>

                <span className="text-sm text-[color:var(--text)]">
                  Page {page} of {pagination.pages}
                </span>

                <button
                  onClick={() => setPage(p => Math.min(pagination.pages, p + 1))}
                  disabled={page === pagination.pages}
                  className="p-2 rounded-lg border border-[color:var(--border)] hover:bg-[color:var(--hover)] transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <IconChevronRight size={18} />
                </button>
              </div>
            </div>
          </>
        )}
      </div>

      {/* Detail Modal */}
      {showDetailModal && selectedLog && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" style={{ backgroundColor: 'rgba(0, 0, 0, 0.8)' }} onClick={() => setShowDetailModal(false)}>
          <div 
            className="rounded-xl max-w-2xl w-full max-h-[80vh] overflow-hidden shadow-2xl"
            style={{ 
              backgroundColor: 'var(--panel)',
              border: '1px solid var(--border)'
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div 
              className="sticky top-0 p-4 flex items-center justify-between"
              style={{ 
                backgroundColor: 'var(--panel)',
                borderBottom: '1px solid var(--border)'
              }}
            >
              <h3 className="text-lg font-semibold text-[color:var(--text)]">Activity Details</h3>
              <button
                onClick={() => setShowDetailModal(false)}
                className="p-2 rounded-lg hover:bg-[color:var(--bg-muted)] transition-colors"
              >
                <IconX size={20} />
              </button>
            </div>

            <div className="p-6 space-y-4 overflow-y-auto" style={{ backgroundColor: 'var(--panel)', maxHeight: 'calc(80vh - 73px)' }}>
              <div>
                <label className="text-sm font-medium text-[color:var(--text-secondary)]">Date & Time</label>
                <p className="text-[color:var(--text)] mt-1">{new Date(selectedLog.createdAt).toLocaleString()}</p>
              </div>

              <div>
                <label className="text-sm font-medium text-[color:var(--text-secondary)]">Action</label>
                <p className="mt-1">
                  <span className={`inline-block px-2 py-1 rounded text-sm font-medium ${getActionBadgeColor(selectedLog.action)}`}>
                    {selectedLog.action}
                  </span>
                </p>
              </div>

              <div>
                <label className="text-sm font-medium text-[color:var(--text-secondary)]">Actor</label>
                <p className="text-[color:var(--text)] mt-1">
                  <span className={`inline-block px-2 py-1 rounded text-sm font-medium ${getRoleBadgeColor(selectedLog.actorRole)} mr-2`}>
                    {selectedLog.actorRole}
                  </span>
                  ID: {selectedLog.actorId}
                </p>
              </div>

              {selectedLog.targetType && (
                <div>
                  <label className="text-sm font-medium text-[color:var(--text-secondary)]">Target</label>
                  <p className="text-[color:var(--text)] mt-1">
                    {selectedLog.targetType} {selectedLog.targetId && `#${selectedLog.targetId}`}
                  </p>
                </div>
              )}

              {selectedLog.reason && (
                <div>
                  <label className="text-sm font-medium text-[color:var(--text-secondary)]">Reason</label>
                  <p className="text-[color:var(--text)] mt-1">{selectedLog.reason}</p>
                </div>
              )}

              {selectedLog.details && Object.keys(selectedLog.details).length > 0 && (
                <div>
                  <label className="text-sm font-medium text-[color:var(--text-secondary)]">Details</label>
                  <pre className="mt-2 p-4 bg-[color:var(--bg)] rounded-lg text-sm text-[color:var(--text)] overflow-x-auto border border-[color:var(--border)]">
                    {JSON.stringify(selectedLog.details, null, 2)}
                  </pre>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
