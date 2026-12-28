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
import AssignmentsList from '../components/assignments/AssignmentsList'
import EditAssignmentPanel from '../components/assignments/EditAssignmentPanel'

export default function UpcomingAssignments() {
  const [assignments, setAssignments] = useState([])
  const [guards, setGuards] = useState([])
  const [checkpoints, setCheckpoints] = useState([])
  const [loading, setLoading] = useState(true)
  const [showCreateModal, setShowCreateModal] = useState(false)
  const [patrolMode, setPatrolMode] = useState('FREE')
  
  // New state for filtering and edit panel
  const [statusFilter, setStatusFilter] = useState('in_progress') // Default to Active tab
  const [showEditPanel, setShowEditPanel] = useState(false)
  const [editingAssignment, setEditingAssignment] = useState(null)
  
  // State for dialogs
  const [showCancelDialog, setShowCancelDialog] = useState(false)
  const [showReassignDialog, setShowReassignDialog] = useState(false)
  const [showDeleteDialog, setShowDeleteDialog] = useState(false)
  const [cancelReason, setCancelReason] = useState('')
  const [newGuardId, setNewGuardId] = useState('')
  const [reassignNotes, setReassignNotes] = useState('')
  const [actionAssignment, setActionAssignment] = useState(null)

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

  async function handleCancel(assignment) {
    setActionAssignment(assignment)
    setShowCancelDialog(true)
  }

  async function handleCancelSubmit() {
    if (!actionAssignment) return
    
    try {
      const token = getToken()
      await api.post(`/assignments/${actionAssignment.id}/cancel`, 
        { reason: cancelReason },
        { headers: { Authorization: `Bearer ${token}` }}
      )
      toast.success('Assignment cancelled')
      loadData()
      setShowCancelDialog(false)
      setCancelReason('')
      setActionAssignment(null)
    } catch (err) {
      toast.error('Failed to cancel assignment')
    }
  }

  async function handleReassign(assignment) {
    setActionAssignment(assignment)
    setNewGuardId('')
    setReassignNotes('')
    setShowReassignDialog(true)
  }

  async function handleReassignSubmit() {
    if (!actionAssignment || !newGuardId) return
    
    try {
      const token = getToken()
      await api.post(`/assignments/${actionAssignment.id}/reassign`,
        { newGuardId: Number(newGuardId), notes: reassignNotes },
        { headers: { Authorization: `Bearer ${token}` }}
      )
      toast.success('Assignment reassigned')
      loadData()
      setShowReassignDialog(false)
      setNewGuardId('')
      setReassignNotes('')
      setActionAssignment(null)
    } catch (err) {
      toast.error('Failed to reassign assignment')
    }
  }

  async function handleDelete(assignment) {
    setActionAssignment(assignment)
    setShowDeleteDialog(true)
  }

  async function handleDeleteSubmit() {
    if (!actionAssignment) return
    
    try {
      const token = getToken()
      await api.delete(`/assignments/${actionAssignment.id}`, {
        headers: { Authorization: `Bearer ${token}` }
      })
      toast.success('Assignment deleted')
      loadData()
      setShowDeleteDialog(false)
      setActionAssignment(null)
    } catch (err) {
      const error = err.response?.data?.error || 'Failed to delete assignment'
      toast.error(error)
    }
  }

  function handleEdit(assignment) {
    setEditingAssignment(assignment)
    setShowEditPanel(true)
  }

  function handleEditSave(updatedAssignment) {
    // Update the assignment in the list
    setAssignments(prev => 
      prev.map(a => a.id === updatedAssignment.id ? updatedAssignment : a)
    )
    setShowEditPanel(false)
    setEditingAssignment(null)
    loadData() // Reload to get latest data
  }

  if (loading) {
    return <LoadingSkeleton variant="list" />
  }

  // Calculate stats
  const stats = {
    active: assignments.filter(a => a.status === 'in_progress').length,
    upcoming: assignments.filter(a => a.status === 'upcoming').length,
    ended: assignments.filter(a => ['completed', 'partial', 'missed'].includes(a.status)).length,
    cancelled: assignments.filter(a => a.status === 'cancelled').length
  }

  // Filter assignments by status tab
  let filteredAssignments = []
  if (statusFilter === 'in_progress') {
    // Build a set of assignment IDs that have been replaced by another active/upcoming assignment
    const replacedIds = new Set(
      assignments
        .filter(a => a.replacesAssignmentId && (a.status === 'in_progress' || a.status === 'upcoming'))
        .map(a => a.replacesAssignmentId)
    )
    // For Active tab: show active assignments that haven't been replaced
    filteredAssignments = assignments.filter(a => 
      a.status === 'in_progress' && !replacedIds.has(a.id)
    )
  } else if (statusFilter === 'upcoming') {
    filteredAssignments = assignments.filter(a => a.status === 'upcoming')
  } else if (statusFilter === 'ended') {
    filteredAssignments = assignments.filter(a => ['completed', 'partial', 'missed'].includes(a.status))
  } else if (statusFilter === 'cancelled') {
    filteredAssignments = assignments.filter(a => a.status === 'cancelled')
  }

  // Sort by start time
  const sortedAssignments = [...filteredAssignments].sort((a, b) => {
    if (statusFilter === 'ended' || statusFilter === 'cancelled') {
      // Sort ended/cancelled by most recent first (descending)
      return new Date(b.endsAt || b.updatedAt) - new Date(a.endsAt || a.updatedAt)
    } else {
      // Sort active/upcoming by start time (ascending)
      return new Date(a.startsAt) - new Date(b.startsAt)
    }
  })

  return (
    <div className="space-y-6">
      <PageHeader
        title="Assignments"
        subtitle="Manage guard patrol assignments."
        actions={
          <div className="flex items-center gap-3">
            <button
              onClick={() => loadData()}
              className="flex items-center gap-2 px-4 py-2.5 rounded-lg bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-700 transition text-sm font-medium"
            >
              <IconRefresh size={18} />
              Refresh
            </button>
            
            <button
              onClick={() => setShowCreateModal(true)}
              className="flex items-center gap-2 px-4 py-2.5 rounded-lg bg-red-600 hover:bg-red-700 dark:bg-red-600 dark:hover:bg-red-700 text-white transition text-sm font-semibold"
            >
              + New Assignment
            </button>
          </div>
        }
      />

      {/* Tab Navigation */}
      <div className="flex gap-2 flex-wrap">
        <button
          onClick={() => setStatusFilter('in_progress')}
          className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
            statusFilter === 'in_progress'
              ? 'bg-black dark:bg-white text-white dark:text-black'
              : 'bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-700'
          }`}
        >
          Active {stats.active > 0 && stats.active}
        </button>
        <button
          onClick={() => setStatusFilter('upcoming')}
          className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
            statusFilter === 'upcoming'
              ? 'bg-black dark:bg-white text-white dark:text-black'
              : 'bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-700'
          }`}
        >
          Upcoming {stats.upcoming > 0 && stats.upcoming}
        </button>
        <button
          onClick={() => setStatusFilter('ended')}
          className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
            statusFilter === 'ended'
              ? 'bg-black dark:bg-white text-white dark:text-black'
              : 'bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-700'
          }`}
        >
          Ended {stats.ended > 0 && stats.ended}
        </button>
        <button
          onClick={() => setStatusFilter('cancelled')}
          className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
            statusFilter === 'cancelled'
              ? 'bg-black dark:bg-white text-white dark:text-black'
              : 'bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-700'
          }`}
        >
          Cancelled {stats.cancelled > 0 && stats.cancelled}
        </button>
      </div>

      {/* Empty state */}
      {sortedAssignments.length === 0 && (
        <Panel>
          <div className="py-12 text-center">
            <h3 className="text-lg font-semibold mb-2">
              {statusFilter === 'in_progress' && 'No active assignments'}
              {statusFilter === 'upcoming' && 'No upcoming assignments'}
              {statusFilter === 'ended' && 'No ended assignments'}
              {statusFilter === 'cancelled' && 'No cancelled assignments'}
            </h3>
            <p className="text-sm text-[color:var(--text-muted)] mb-4">
              {statusFilter === 'in_progress' 
                ? 'Create a new assignment to get started.'
                : statusFilter === 'upcoming'
                ? 'Schedule future patrol assignments.'
                : 'No assignments in this category yet.'}
            </p>
            {(statusFilter === 'in_progress' || statusFilter === 'upcoming') && (
              <button
                onClick={() => setShowCreateModal(true)}
                className="ui-btn ui-btn-primary"
              >
                Create Assignment
              </button>
            )}
          </div>
        </Panel>
      )}

      {/* Assignments list */}
      {sortedAssignments.length > 0 && (
        <AssignmentsList
          assignments={sortedAssignments}
          guards={guards}
          checkpoints={checkpoints}
          mode={patrolMode}
          onEdit={handleEdit}
          onReassign={handleReassign}
          onCancel={handleCancel}
          onDelete={handleDelete}
        />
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

      {/* Edit assignment panel */}
      {showEditPanel && editingAssignment && (
        <EditAssignmentPanel
          assignment={editingAssignment}
          guards={guards}
          checkpoints={checkpoints}
          onClose={() => {
            setShowEditPanel(false)
            setEditingAssignment(null)
          }}
          onSave={handleEditSave}
        />
      )}

      {/* Cancel dialog */}
      {showCancelDialog && actionAssignment && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-[color:var(--panel)] rounded-lg p-6 max-w-md w-full">
            <h3 className="text-lg font-semibold mb-4">Cancel Assignment</h3>
            <p className="text-sm text-[color:var(--text-muted)] mb-4">
              Cancel assignment for {guards.find(g => g.id === actionAssignment.guardId)?.name || 'this guard'}? 
              This will stop all future rounds.
            </p>
            <input
              type="text"
              placeholder="Reason (optional)"
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
              className="w-full px-3 py-2 rounded border border-[color:var(--border)] bg-[color:var(--surface)] mb-4"
            />
            <div className="flex gap-2 justify-end">
              <button
                onClick={() => {
                  setShowCancelDialog(false)
                  setCancelReason('')
                  setActionAssignment(null)
                }}
                className="ui-btn ui-btn-secondary"
              >
                Keep Assignment
              </button>
              <button
                onClick={handleCancelSubmit}
                className="ui-btn bg-[color:var(--danger)] hover:bg-red-700 text-white"
              >
                Cancel Assignment
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Reassign dialog */}
      {showReassignDialog && actionAssignment && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-[color:var(--panel)] rounded-lg p-6 max-w-md w-full">
            <h3 className="text-lg font-semibold mb-4">Reassign to Another Guard</h3>
            <p className="text-sm text-[color:var(--text-muted)] mb-4">
              Transfer this assignment to a different guard. Completed work stays with{' '}
              {guards.find(g => g.id === actionAssignment.guardId)?.name || 'the current guard'}.
            </p>
            <select
              value={newGuardId}
              onChange={(e) => setNewGuardId(e.target.value)}
              className="w-full px-3 py-2 rounded border border-[color:var(--border)] bg-[color:var(--surface)] mb-3"
            >
              <option value="">Select guard...</option>
              {guards
                .filter(g => {
                  if (g.id === actionAssignment.guardId || g.isActive === false) return false
                  // Check if guard has an active/upcoming assignment that hasn't been replaced
                  const guardActiveAssignment = assignments.find(a =>
                    a.guardId === g.id && (a.status === 'in_progress' || a.status === 'upcoming')
                  )
                  if (!guardActiveAssignment) return true
                  // Allow if their assignment has been replaced
                  const replaced = assignments.some(a =>
                    a.replacesAssignmentId === guardActiveAssignment.id &&
                    (a.status === 'in_progress' || a.status === 'upcoming')
                  )
                  return replaced
                })
                .map(g => (
                  <option key={g.id} value={g.id}>{g.name}</option>
                ))}
            </select>
            <input
              type="text"
              placeholder="Notes (optional)"
              value={reassignNotes}
              onChange={(e) => setReassignNotes(e.target.value)}
              className="w-full px-3 py-2 rounded border border-[color:var(--border)] bg-[color:var(--surface)] mb-4"
            />
            <div className="flex gap-2 justify-end">
              <button
                onClick={() => {
                  setShowReassignDialog(false)
                  setNewGuardId('')
                  setReassignNotes('')
                  setActionAssignment(null)
                }}
                className="ui-btn ui-btn-secondary"
              >
                Cancel
              </button>
              <button
                onClick={handleReassignSubmit}
                disabled={!newGuardId}
                className="ui-btn ui-btn-primary disabled:opacity-50"
              >
                Reassign
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete dialog */}
      {showDeleteDialog && actionAssignment && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-[color:var(--panel)] rounded-lg p-6 max-w-md w-full">
            <h3 className="text-lg font-semibold mb-4 text-red-600 dark:text-red-500">Delete Assignment</h3>
            <p className="text-sm text-[color:var(--text-muted)] mb-4">
              Are you sure you want to delete this assignment for{' '}
              {guards.find(g => g.id === actionAssignment.guardId)?.name || 'this guard'}?
            </p>
            <div className="bg-yellow-50 dark:bg-yellow-950/20 border border-yellow-200 dark:border-yellow-900/50 rounded p-3 mb-4">
              <p className="text-sm text-yellow-800 dark:text-yellow-300">
                This will delete the assignment and all associated rounds. The guard will become unassigned.
                This action cannot be undone.
              </p>
            </div>
            <div className="flex gap-2 justify-end">
              <button
                onClick={() => {
                  setShowDeleteDialog(false)
                  setActionAssignment(null)
                }}
                className="ui-btn ui-btn-secondary"
              >
                Cancel
              </button>
              <button
                onClick={handleDeleteSubmit}
                className="ui-btn bg-[color:var(--danger)] hover:bg-red-700 text-white"
              >
                Delete Assignment
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
