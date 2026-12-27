import { useState, useEffect } from 'react'
import { toast } from 'react-hot-toast'
import {
  IconFilter,
  IconCheckbox,
  IconSquare,
  IconX,
  IconUserX,
  IconRefresh
} from '@tabler/icons-react'
import api from '../api/axios'
import { getToken } from '../auth/authStore'
import PageHeader from '../components/ui/PageHeader'
import Panel from '../components/ui/Panel'
import StatusBadge from '../components/ui/StatusBadge'
import LoadingSkeleton from '../components/ui/LoadingSkeleton'
import CreateAssignmentModal from '../components/assignments/CreateAssignmentModal'
import AssignmentCard from '../components/assignments/AssignmentCard'

export default function UpcomingAssignments() {
  const [assignments, setAssignments] = useState([])
  const [guards, setGuards] = useState([])
  const [checkpoints, setCheckpoints] = useState([])
  const [loading, setLoading] = useState(true)
  const [showCreateModal, setShowCreateModal] = useState(false)
  const [patrolMode, setPatrolMode] = useState('FREE')
  
  // New state for filtering and bulk actions
  const [statusFilter, setStatusFilter] = useState('all')
  const [selectedAssignments, setSelectedAssignments] = useState([])
  const [showBulkMenu, setShowBulkMenu] = useState(false)

  useEffect(() => {
    loadData()
    // Refresh every 30 seconds
    const interval = setInterval(loadData, 30000)
    return () => clearInterval(interval)
  }, [])

  async function loadData() {
    try {
      const token = getToken()
      const headers = { Authorization: `Bearer ${token}` }

      const [assignmentsRes, guardsRes, checkpointsRes, modeRes] = await Promise.all([
        api.get('/assignments', { headers }),
        api.get('/guards', { headers }),
        api.get('/checkpoints', { headers }),
        api.get('/settings/patrol-mode', { headers }).catch(() => ({ data: { patrolMode: 'FREE' } }))
      ])

      setAssignments(assignmentsRes.data.assignments || [])
      setGuards(guardsRes.data || [])
      setCheckpoints(checkpointsRes.data || [])
      setPatrolMode(modeRes.data.patrolMode || 'FREE')
    } catch (err) {
      console.error('Failed to load data:', err)
      toast.error('Failed to load assignments')
    } finally {
      setLoading(false)
    }
  }

  async function handleCancel(assignmentId, reason) {
    try {
      const token = getToken()
      await api.post(`/assignments/${assignmentId}/cancel`, 
        { reason },
        { headers: { Authorization: `Bearer ${token}` }}
      )
      toast.success('Assignment cancelled')
      loadData()
    } catch (err) {
      toast.error('Failed to cancel assignment')
    }
  }

  async function handleReassign(assignmentId, newGuardId, notes) {
    try {
      const token = getToken()
      await api.post(`/assignments/${assignmentId}/reassign`,
        { newGuardId, notes },
        { headers: { Authorization: `Bearer ${token}` }}
      )
      toast.success('Assignment reassigned')
      loadData()
    } catch (err) {
      toast.error('Failed to reassign assignment')
    }
  }

  async function handleBulkCancel() {
    if (selectedAssignments.length === 0) return
    
    const confirmed = window.confirm(`Cancel ${selectedAssignments.length} assignment(s)?`)
    if (!confirmed) return

    try {
      const token = getToken()
      await Promise.all(
        selectedAssignments.map(id =>
          api.post(`/assignments/${id}/cancel`,
            { reason: 'Bulk cancelled by admin' },
            { headers: { Authorization: `Bearer ${token}` }}
          )
        )
      )
      toast.success(`${selectedAssignments.length} assignment(s) cancelled`)
      setSelectedAssignments([])
      loadData()
    } catch (err) {
      toast.error('Failed to cancel some assignments')
    }
  }

  function toggleAssignmentSelection(assignmentId) {
    setSelectedAssignments(prev =>
      prev.includes(assignmentId)
        ? prev.filter(id => id !== assignmentId)
        : [...prev, assignmentId]
    )
  }

  function toggleSelectAll() {
    if (selectedAssignments.length === filteredAssignments.length) {
      setSelectedAssignments([])
    } else {
      setSelectedAssignments(filteredAssignments.map(a => a.id))
    }
  }

  if (loading) {
    return <LoadingSkeleton variant="list" />
  }

  // Calculate stats
  const stats = {
    totalActive: assignments.filter(a => ['in_progress', 'upcoming'].includes(a.status)).length,
    completionRate: assignments.length > 0
      ? Math.round((assignments.filter(a => a.status === 'completed').length / assignments.length) * 100)
      : 0,
    missedScans: assignments.reduce((sum, a) => {
      if (a.progress && a.progress.total > 0) {
        return sum + (a.progress.total - a.progress.completed)
      }
      return sum
    }, 0),
    inProgress: assignments.filter(a => a.status === 'in_progress').length,
    upcoming: assignments.filter(a => a.status === 'upcoming').length,
    completed: assignments.filter(a => a.status === 'completed').length,
    cancelled: assignments.filter(a => a.status === 'cancelled').length
  }

  // Filter assignments by status tab
  const filteredAssignments = statusFilter === 'all'
    ? assignments
    : assignments.filter(a => a.status === statusFilter)

  // Sort: in_progress first, then upcoming by start time
  const inProgress = filteredAssignments.filter(a => a.status === 'in_progress')
  const upcoming = filteredAssignments.filter(a => a.status === 'upcoming')
  const completed = filteredAssignments.filter(a => a.status === 'completed')
  const cancelled = filteredAssignments.filter(a => a.status === 'cancelled')
  const other = filteredAssignments.filter(a => !['in_progress', 'upcoming', 'completed', 'cancelled'].includes(a.status))

  const sortedAssignments = [
    ...inProgress.sort((a, b) => new Date(a.startsAt) - new Date(b.startsAt)),
    ...upcoming.sort((a, b) => new Date(a.startsAt) - new Date(b.startsAt)),
    ...completed.sort((a, b) => new Date(b.endsAt) - new Date(a.endsAt)),
    ...cancelled.sort((a, b) => new Date(b.updatedAt || b.endsAt) - new Date(a.updatedAt || a.endsAt)),
    ...other
  ]

  return (
    <div className="space-y-6">
      <PageHeader
        title="Upcoming Assignments"
        subtitle="Manage guard patrol assignments and monitor progress."
        actions={
          <div className="flex items-center gap-3">
            {selectedAssignments.length > 0 && (
              <div className="relative">
                <button
                  onClick={() => setShowBulkMenu(!showBulkMenu)}
                  className="ui-btn ui-btn-secondary flex items-center gap-2"
                >
                  <IconCheckbox size={18} />
                  {selectedAssignments.length} selected
                </button>
                
                {showBulkMenu && (
                  <div className="absolute right-0 mt-2 w-48 bg-[color:var(--panel)] border border-[color:var(--border)] rounded-lg shadow-lg z-10 overflow-hidden">
                    <button
                      onClick={() => {
                        handleBulkCancel()
                        setShowBulkMenu(false)
                      }}
                      className="w-full text-left px-4 py-2.5 text-sm hover:bg-[color:var(--hover)] flex items-center gap-2 text-[color:var(--danger)]"
                    >
                      <IconUserX size={16} />
                      Cancel Selected
                    </button>
                    <button
                      onClick={() => {
                        setSelectedAssignments([])
                        setShowBulkMenu(false)
                      }}
                      className="w-full text-left px-4 py-2.5 text-sm hover:bg-[color:var(--hover)] flex items-center gap-2"
                    >
                      <IconX size={16} />
                      Clear Selection
                    </button>
                  </div>
                )}
              </div>
            )}
            
            <button
              onClick={() => loadData()}
              className="ui-btn ui-btn-secondary flex items-center gap-2"
            >
              <IconRefresh size={18} />
              Refresh
            </button>
            
            <button
              onClick={() => setShowCreateModal(true)}
              className="ui-btn ui-btn-primary"
            >
              + New Assignment
            </button>
          </div>
        }
      />

      {/* Stats Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="bg-[color:var(--surface)] rounded-xl p-4 border border-[color:var(--border)]">
          <p className="text-sm text-[color:var(--text-secondary)] mb-1">Total Active</p>
          <p className="text-3xl font-bold text-[color:var(--text)]">{stats.totalActive}</p>
          <p className="text-xs text-[color:var(--text-secondary)] mt-1">
            {stats.inProgress} in progress, {stats.upcoming} upcoming
          </p>
        </div>

        <div className="bg-[color:var(--surface)] rounded-xl p-4 border border-[color:var(--border)]">
          <p className="text-sm text-[color:var(--text-secondary)] mb-1">Completion Rate</p>
          <p className="text-3xl font-bold text-[color:var(--text)]">{stats.completionRate}%</p>
          <p className="text-xs text-[color:var(--text-secondary)] mt-1">
            {stats.completed} completed assignments
          </p>
        </div>

        <div className="bg-[color:var(--surface)] rounded-xl p-4 border border-[color:var(--border)]">
          <p className="text-sm text-[color:var(--text-secondary)] mb-1">Missed Scans</p>
          <p className="text-3xl font-bold text-[color:var(--text)]">{stats.missedScans}</p>
          <p className="text-xs text-[color:var(--text-secondary)] mt-1">
            Across all assignments
          </p>
        </div>

        <div className="bg-[color:var(--surface)] rounded-xl p-4 border border-[color:var(--border)]">
          <p className="text-sm text-[color:var(--text-secondary)] mb-1">Total Assignments</p>
          <p className="text-3xl font-bold text-[color:var(--text)]">{assignments.length}</p>
          <p className="text-xs text-[color:var(--text-secondary)] mt-1">
            {stats.cancelled} cancelled
          </p>
        </div>
      </div>

      {/* Mode indicator */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2 text-sm">
          <span className="text-[color:var(--text-muted)]">Patrol Mode:</span>
          <StatusBadge>{patrolMode}</StatusBadge>
          {patrolMode === 'FREE' && (
            <span className="text-[color:var(--text-muted)]">
              (Guards can scan any time during their shift)
            </span>
          )}
          {patrolMode === 'SCHEDULED' && (
            <span className="text-[color:var(--text-muted)]">
              (Guards must scan within scheduled time slots)
            </span>
          )}
        </div>

        {/* Bulk select toggle */}
        {sortedAssignments.length > 0 && (
          <button
            onClick={toggleSelectAll}
            className="text-sm text-[color:var(--primary)] hover:underline flex items-center gap-1"
          >
            {selectedAssignments.length === filteredAssignments.length ? (
              <>
                <IconCheckbox size={16} />
                Deselect All
              </>
            ) : (
              <>
                <IconSquare size={16} />
                Select All
              </>
            )}
          </button>
        )}
      </div>

      {/* Status Filter Tabs */}
      <div className="bg-[color:var(--surface)] rounded-xl border border-[color:var(--border)] p-1 inline-flex gap-1">
        <button
          onClick={() => setStatusFilter('all')}
          className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
            statusFilter === 'all'
              ? 'bg-[color:var(--primary)] text-white'
              : 'text-[color:var(--text-secondary)] hover:text-[color:var(--text)] hover:bg-[color:var(--hover)]'
          }`}
        >
          All ({assignments.length})
        </button>
        <button
          onClick={() => setStatusFilter('in_progress')}
          className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
            statusFilter === 'in_progress'
              ? 'bg-blue-500 text-white'
              : 'text-[color:var(--text-secondary)] hover:text-[color:var(--text)] hover:bg-[color:var(--hover)]'
          }`}
        >
          In Progress ({stats.inProgress})
        </button>
        <button
          onClick={() => setStatusFilter('upcoming')}
          className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
            statusFilter === 'upcoming'
              ? 'bg-orange-500 text-white'
              : 'text-[color:var(--text-secondary)] hover:text-[color:var(--text)] hover:bg-[color:var(--hover)]'
          }`}
        >
          Upcoming ({stats.upcoming})
        </button>
        <button
          onClick={() => setStatusFilter('completed')}
          className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
            statusFilter === 'completed'
              ? 'bg-green-500 text-white'
              : 'text-[color:var(--text-secondary)] hover:text-[color:var(--text)] hover:bg-[color:var(--hover)]'
          }`}
        >
          Completed ({stats.completed})
        </button>
        <button
          onClick={() => setStatusFilter('cancelled')}
          className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
            statusFilter === 'cancelled'
              ? 'bg-gray-500 text-white'
              : 'text-[color:var(--text-secondary)] hover:text-[color:var(--text)] hover:bg-[color:var(--hover)]'
          }`}
        >
          Cancelled ({stats.cancelled})
        </button>
      </div>

      {/* Empty state */}
      {sortedAssignments.length === 0 && (
        <Panel>
          <div className="py-12 text-center">
            <h3 className="text-lg font-semibold mb-2">No assignments yet</h3>
            <p className="text-sm text-[color:var(--text-muted)] mb-4">
              {patrolMode === 'FREE' 
                ? 'Create assignments to track guard patrols and checkpoints.'
                : 'Create assignments to schedule guard patrols with time slots.'}
            </p>
            <button
              onClick={() => setShowCreateModal(true)}
              className="ui-btn ui-btn-primary"
            >
              Create First Assignment
            </button>
          </div>
        </Panel>
      )}

      {/* Assignments grid */}
      {sortedAssignments.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {sortedAssignments.map(assignment => (
            <AssignmentCard
              key={assignment.id}
              assignment={assignment}
              guards={guards}
              checkpoints={checkpoints}
              mode={patrolMode}
              onCancel={handleCancel}
              onReassign={handleReassign}
              onRefresh={loadData}
              isSelected={selectedAssignments.includes(assignment.id)}
              onToggleSelect={() => toggleAssignmentSelection(assignment.id)}
            />
          ))}
        </div>
      )}

      {/* Create assignment modal */}
      {showCreateModal && (
        <CreateAssignmentModal
          guards={guards}
          checkpoints={checkpoints}
          patrolMode={patrolMode}
          onClose={() => setShowCreateModal(false)}
          onSuccess={() => {
            setShowCreateModal(false)
            loadData()
          }}
        />
      )}
    </div>
  )
}
