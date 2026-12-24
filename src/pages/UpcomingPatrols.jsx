import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { toast } from 'react-hot-toast'
import api from '../api/axios'
import { getToken } from '../auth/authStore'
import PageHeader from '../components/ui/PageHeader'
import LoadingSkeleton from '../components/ui/LoadingSkeleton'

export default function UpcomingPatrols() {
  const [searchParams] = useSearchParams()
  const [patrols, setPatrols] = useState([])
  const [guards, setGuards] = useState([])
  const [checkpoints, setCheckpoints] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [showAssignModal, setShowAssignModal] = useState(false)
  const [selectedGuard, setSelectedGuard] = useState(null)
  const [selectedCheckpoint, setSelectedCheckpoint] = useState(null)
  const [showChangeGuardModal, setShowChangeGuardModal] = useState(false)
  const [selectedPatrol, setSelectedPatrol] = useState(null)
  const [newGuardId, setNewGuardId] = useState(null)
  const [highlightKey, setHighlightKey] = useState(null)

  async function loadData() {
    try {
      const token = getToken()
      
      // Load patrols
      const patrolRes = await api.get('/patrol-assignments', {
        headers: { Authorization: `Bearer ${token}` }
      })
      setPatrols(patrolRes.data)
      
      // Load guards
      const guardRes = await api.get('/guards', {
        headers: { Authorization: `Bearer ${token}` }
      })
      setGuards(guardRes.data)
      console.log('Guards loaded:', guardRes.data)
      
      // Load checkpoints
      const cpRes = await api.get('/checkpoints')
      setCheckpoints(cpRes.data)
      console.log('Checkpoints loaded:', cpRes.data)
    } catch (err) {
      console.error('Failed to load data', err)
      setError(err.message)
      if (err.response) {
        console.error('Response:', err.response.data)
      }
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadData()
    
    // Auto-refresh every 5 seconds for real-time updates
    const interval = setInterval(() => {
      loadData()
    }, 5000)
    
    return () => clearInterval(interval)
  }, [])

  useEffect(() => {
    const guardId = searchParams.get('highlightGuard')
    const checkpointId = searchParams.get('highlightCheckpoint')
    if (!guardId || !checkpointId) return

    const key = `${String(guardId)}::${String(checkpointId)}`
    setHighlightKey(key)

    const timer = setTimeout(() => {
      setHighlightKey(null)
    }, 2000)

    return () => clearTimeout(timer)
  }, [searchParams])

  // Get unassigned checkpoints
  function getUnassignedCheckpoints() {
    const assignedIds = new Set()
    patrols.forEach(p => {
      p.checkpoints.forEach(cp => {
        assignedIds.add(cp.checkpointId)
      })
    })
    return checkpoints.filter(cp => !assignedIds.has(cp.id))
  }

  // Handle assign checkpoint to guard
  async function handleAssign() {
    if (!selectedGuard || !selectedCheckpoint) {
      toast.error('Please select a guard and checkpoint')
      return
    }

    try {
      const token = getToken()
      await api.post('/patrol-assignments/assign', {
        guardId: selectedGuard,
        checkpointId: selectedCheckpoint
      }, {
        headers: { Authorization: `Bearer ${token}` }
      })
      
      toast.success('Checkpoint assigned successfully')
      setShowAssignModal(false)
      setSelectedGuard(null)
      setSelectedCheckpoint(null)
      await loadData()
    } catch (err) {
      console.error('Failed to assign', err)
      toast.error(err.response?.data?.message || 'Failed to assign checkpoint')
    }
  }

  // Handle remove checkpoint from guard
  async function handleRemove(guardId, checkpointId) {
    if (!confirm('Are you sure you want to remove this checkpoint assignment?')) return
    
    try {
      const token = getToken()
      await api.delete(`/patrol-assignments/remove/${guardId}/${checkpointId}`, {
        headers: { Authorization: `Bearer ${token}` }
      })
      
      toast.success('Checkpoint removed successfully')
      await loadData()
    } catch (err) {
      console.error('Failed to remove', err)
      toast.error('Failed to remove checkpoint')
    }
  }

  // Handle change guard for checkpoint
  async function handleChangeGuard() {
    if (!selectedPatrol || !newGuardId) {
      toast.error('Please select a guard')
      return
    }

    try {
      const token = getToken()
      await api.put('/patrol-assignments/update', {
        checkpointId: selectedPatrol.checkpointId,
        newGuardId
      }, {
        headers: { Authorization: `Bearer ${token}` }
      })
      
      toast.success('Guard changed successfully')
      setShowChangeGuardModal(false)
      setSelectedPatrol(null)
      setNewGuardId(null)
      await loadData()
    } catch (err) {
      console.error('Failed to change guard', err)
      toast.error('Failed to change guard')
    }
  }

  function openChangeGuardModal(patrol, checkpoint) {
    setSelectedPatrol({ ...checkpoint, guardId: patrol.guardId, guardName: patrol.guardName })
    setNewGuardId(null)
    setShowChangeGuardModal(true)
  }

  if (loading) {
    return <LoadingSkeleton variant="list" />
  }

  if (error) {
    return (
      <div className="text-center py-8">
        <p className="text-[color:var(--danger)]">Error: {error}</p>
        <button onClick={() => window.location.reload()} className="mt-4 px-4 py-2 bg-[color:var(--accent)] text-white rounded-lg">
          Retry
        </button>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Upcoming Patrols"
        subtitle="Manage guard patrol assignments and checkpoints."
        actions={
          <button
            onClick={() => setShowAssignModal(true)}
            disabled={guards.length === 0 || checkpoints.length === 0}
            className="ui-btn ui-btn-primary disabled:opacity-50"
          >
            Assign Checkpoint
          </button>
        }
      />

      {/* Patrol Assignments */}
      <div className="bg-[color:var(--panel)] border border-[color:var(--border)] rounded p-6">
        <div className="flex items-center justify-between mb-4">
          <h3 className="font-semibold">Patrol Assignments</h3>
          <span className="text-sm text-[color:var(--text-muted)]">
            {patrols.length} active assignments
          </span>
        </div>

        {guards.length === 0 || checkpoints.length === 0 ? (
          <div className="text-center py-8 text-[color:var(--text-muted)]">
            <p>Cannot create patrol assignments.</p>
            {guards.length === 0 && <p className="text-sm">Please create guards first in the Guards tab.</p>}
            {checkpoints.length === 0 && <p className="text-sm">Please create checkpoints first in the Checkpoints tab.</p>}
          </div>
        ) : patrols.length === 0 ? (
          <div className="text-center py-8 text-[color:var(--text-muted)]">
            <p>No patrol assignments yet.</p>
            <p className="text-sm">Click "Assign Checkpoint" to create one.</p>
          </div>
        ) : (
          <div className="space-y-4">
            {patrols.map(patrol => (
              <div
                key={patrol.guardId}
                className="rounded border border-[color:var(--border)] bg-[color:var(--bg-muted)] overflow-hidden"
              >
                {/* Guard Header */}
                <div className="flex items-center justify-between p-4 bg-[color:var(--panel)]">
                  <div className="flex items-center gap-3">
                    <div className="ui-initials">
                      {(patrol.guardName || 'G').slice(0, 2).toUpperCase()}
                    </div>
                    <div>
                      <p className="font-medium">{patrol.guardName}</p>
                      <p className="text-xs text-[color:var(--text-muted)]">
                        {patrol.completedToday}/{patrol.totalAssigned} completed
                      </p>
                    </div>
                  </div>
                  <div className={`px-3 py-1 text-xs font-medium ${
                    patrol.completedToday === patrol.totalAssigned
                      ? 'bg-[color:var(--text)] text-[color:var(--panel)]'
                      : 'bg-[color:var(--accent)] text-white'
                  }`}>
                    {patrol.completedToday === patrol.totalAssigned ? 'Complete' : 'In Progress'}
                  </div>
                </div>

                {/* Checkpoints List */}
                <div className="p-4 space-y-2">
                  {patrol.checkpoints.map(cp => (
                    <div
                      key={cp.checkpointId}
                      className={`flex items-center justify-between p-3 rounded-lg bg-[color:var(--panel)] border transition-all ${
                        highlightKey === `${String(patrol.guardId)}::${String(cp.checkpointId)}`
                          ? 'border-[color:var(--accent)] ring-2 ring-[color:var(--accent)]/35 shadow-[0_0_0_1px_var(--accent)] animate-pulse'
                          : 'border-[color:var(--border)]'
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <span className="text-xs font-semibold uppercase tracking-wide text-[color:var(--text-muted)]">
                          {cp.status === 'completed' ? 'Done' : 'Open'}
                        </span>
                        <div>
                          <p className="font-medium text-sm">{cp.name}</p>
                          {cp.location && (
                            <p className="text-xs text-[color:var(--text-muted)]">{cp.location}</p>
                          )}
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => openChangeGuardModal(patrol, cp)}
                          className="p-2 rounded-lg hover:bg-[color:var(--bg-muted)] text-[color:var(--text-muted)]"
                          title="Change guard"
                        >
                          Move
                        </button>
                        <button
                          onClick={() => handleRemove(patrol.guardId, cp.checkpointId)}
                          className="p-2 rounded-lg hover:bg-[color:var(--danger-soft)] text-[color:var(--danger)]"
                          title="Remove"
                        >
                          Remove
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Assign Modal */}
      {showAssignModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-[color:var(--panel)] border border-[color:var(--border)] rounded p-6 w-full max-w-md mx-4">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-semibold">Assign Checkpoint</h3>
              <button
                onClick={() => {
                  setShowAssignModal(false)
                  setSelectedGuard(null)
                  setSelectedCheckpoint(null)
                }}
                className="px-2 py-1 text-xs font-semibold border border-[color:var(--border)] hover:bg-[color:var(--bg-muted)]"
              >
                Close
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-sm text-[color:var(--text-muted)] mb-1">Select Guard</label>
                <select
                  value={selectedGuard || ''}
                  onChange={e => setSelectedGuard(Number(e.target.value))}
                  className="w-full rounded bg-[color:var(--bg-muted)] border border-[color:var(--border)] px-3 py-2 focus:outline-none focus:border-[color:var(--accent)]"
                >
                  <option value="">Choose a guard...</option>
                  {guards.map(g => (
                    <option key={g.id} value={g.id}>{g.name}</option>
                  ))}
                </select>
                {guards.length === 0 && (
                  <p className="text-xs text-[color:var(--text-muted)] mt-1">No guards registered. Create guards first in the Guards tab.</p>
                )}
              </div>

              <div>
                <label className="block text-sm text-[color:var(--text-muted)] mb-1">Select Checkpoint</label>
                <select
                  value={selectedCheckpoint || ''}
                  onChange={e => setSelectedCheckpoint(e.target.value)}
                  className="w-full rounded bg-[color:var(--bg-muted)] border border-[color:var(--border)] px-3 py-2 focus:outline-none focus:border-[color:var(--accent)]"
                >
                  <option value="">Choose a checkpoint...</option>
                  {getUnassignedCheckpoints().map(cp => (
                    <option key={cp.id} value={cp.id}>{cp.name} - {cp.location || 'No location'}</option>
                  ))}
                </select>
                {getUnassignedCheckpoints().length === 0 && checkpoints.length === 0 ? (
                  <p className="text-xs text-[color:var(--text-muted)] mt-1">No checkpoints available. Create checkpoints first.</p>
                ) : getUnassignedCheckpoints().length === 0 && (
                  <p className="text-xs text-[color:var(--text-muted)] mt-1">All checkpoints are assigned</p>
                )}
              </div>

              <button
                onClick={handleAssign}
                disabled={!selectedGuard || !selectedCheckpoint}
                className="w-full py-2 rounded bg-[color:var(--accent)] text-white hover:bg-[color:var(--accent-strong)] transition font-medium disabled:opacity-50 flex items-center justify-center gap-1"
              >
                Assign
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Change Guard Modal */}
      {showChangeGuardModal && selectedPatrol && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-[color:var(--panel)] border border-[color:var(--border)] rounded p-6 w-full max-w-md mx-4">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-semibold">Change Guard</h3>
              <button
                onClick={() => {
                  setShowChangeGuardModal(false)
                  setSelectedPatrol(null)
                  setNewGuardId(null)
                }}
                className="px-2 py-1 text-xs font-semibold border border-[color:var(--border)] hover:bg-[color:var(--bg-muted)]"
              >
                Close
              </button>
            </div>

            <div className="space-y-4">
              <div className="p-3 rounded-lg bg-[color:var(--bg-muted)]">
                <p className="text-sm text-[color:var(--text-muted)]">Current Assignment</p>
                <p className="font-medium">{selectedPatrol.name}</p>
                <p className="text-sm text-[color:var(--text-muted)]">Assigned to: {selectedPatrol.guardName}</p>
              </div>

              <div>
                <label className="block text-sm text-[color:var(--text-muted)] mb-1">New Guard</label>
                <select
                  value={newGuardId || ''}
                  onChange={e => setNewGuardId(Number(e.target.value))}
                  className="w-full rounded bg-[color:var(--bg-muted)] border border-[color:var(--border)] px-3 py-2 focus:outline-none focus:border-[color:var(--accent)]"
                >
                  <option value="">Choose a guard...</option>
                  {guards.filter(g => g.id !== selectedPatrol.guardId).map(g => (
                    <option key={g.id} value={g.id}>{g.name}</option>
                  ))}
                </select>
              </div>

              <button
                onClick={handleChangeGuard}
                disabled={!newGuardId}
                className="w-full py-2 rounded bg-[color:var(--accent)] text-white hover:bg-[color:var(--accent-strong)] transition font-medium disabled:opacity-50 flex items-center justify-center gap-1"
              >
                Change Guard
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
