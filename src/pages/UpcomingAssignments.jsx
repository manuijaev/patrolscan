import { useState, useEffect } from 'react'
import { toast } from 'react-hot-toast'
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
        api.get('/settings/patrol-mode', { headers })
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

  if (loading) {
    return <LoadingSkeleton variant="list" />
  }

  // Filter assignments
  const inProgress = assignments.filter(a => a.status === 'in_progress')
  const upcoming = assignments.filter(a => a.status === 'upcoming')
  const completed = assignments.filter(a => a.status === 'completed')
  const other = assignments.filter(a => !['in_progress', 'upcoming', 'completed'].includes(a.status))

  // Sort: in_progress first, then upcoming by start time
  const sortedAssignments = [
    ...inProgress.sort((a, b) => new Date(a.startsAt) - new Date(b.startsAt)),
    ...upcoming.sort((a, b) => new Date(a.startsAt) - new Date(b.startsAt)),
    ...completed.sort((a, b) => new Date(b.endsAt) - new Date(a.endsAt)),
    ...other
  ]

  return (
    <div className="space-y-6">
      <PageHeader
        title="Upcoming Assignments"
        subtitle="Manage guard patrol assignments and monitor progress."
        actions={
          <button
            onClick={() => setShowCreateModal(true)}
            className="ui-btn ui-btn-primary"
          >
            + New Assignment
          </button>
        }
      />

      {/* Mode indicator */}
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
