import { useEffect, useState } from 'react'
import { toast } from 'react-hot-toast'
import { 
  IconSearch,
  IconUserPlus,
  IconDots,
  IconEdit,
  IconTrash,
  IconAlertCircle,
  IconChevronRight
} from '@tabler/icons-react'
import api from '../api/axios'
import { getToken, getUser } from '../auth/authStore'
import PageHeader from '../components/ui/PageHeader'
import { TableSkeleton } from '../components/ui/LoadingSkeleton'
import CreateAssignmentModal from '../components/assignments/CreateAssignmentModal'
import Modal from '../components/ui/Modal'

const ADMIN_ROLE_OPTIONS = [
  { value: 'supervisor', label: 'Supervisor' },
  { value: 'admin', label: 'Admin' },
]

function SupervisorGuardManager() {
  const [guards, setGuards] = useState([])
  const [assignments, setAssignments] = useState([])
  const [checkpoints, setCheckpoints] = useState([])
  const [supervisors, setSupervisors] = useState([])
  const [loading, setLoading] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const [filterStatus, setFilterStatus] = useState('all')
  const [patrolMode, setPatrolMode] = useState('FREE')
  const [showAssignModal, setShowAssignModal] = useState(false)
  const [selectedGuardForAssign, setSelectedGuardForAssign] = useState(null)
  const [showCreateModal, setShowCreateModal] = useState(false)
  const [showEditModal, setShowEditModal] = useState(false)
  const [editingGuard, setEditingGuard] = useState(null)
  const [showMenu, setShowMenu] = useState(null)
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(null)
  const [showInviteSupervisorModal, setShowInviteSupervisorModal] = useState(false)
  
  // Form state
  const [name, setName] = useState('')
  const [pin, setPin] = useState('')
  const [supervisorId, setSupervisorId] = useState('')
  const [pinError, setPinError] = useState('')
  const [pinChecking, setPinChecking] = useState(false)
  
  // Supervisor invite form state
  const [supervisorEmail, setSupervisorEmail] = useState('')
  const [inviting, setInviting] = useState(false)
  
  const user = getUser()
  const isAdmin = user?.role === 'admin' || user?.role === 'super-admin'

  async function loadData() {
    try {
      const token = getToken()
      const headers = { Authorization: `Bearer ${token}` }
      
      const requests = [
        api.get('/guards', { headers }),
        api.get('/assignments', { headers }),
        api.get('/checkpoints', { headers })
      ]
      
      // Load supervisors list if user is admin
      if (isAdmin) {
        requests.push(api.get('/admins', { headers }))
      }
      
      const responses = await Promise.all(requests)
      
      setGuards(responses[0].data)
      setAssignments(responses[1].data.assignments || [])
      setCheckpoints(responses[2].data || [])
      
      // Filter and set supervisors if admin
      if (isAdmin && responses[3]) {
        const allAdmins = responses[3].data || []
        const supervisorList = allAdmins.filter(a => a.role === 'supervisor' && a.inviteAccepted)
        setSupervisors(supervisorList)
        // Set first supervisor as default
        if (supervisorList.length > 0 && !supervisorId) {
          setSupervisorId(supervisorList[0].id)
        }
      }
      
      try {
        const modeRes = await api.get('/settings/patrol-mode', { headers })
        setPatrolMode(modeRes.data.patrolMode || 'FREE')
      } catch (modeErr) {
        setPatrolMode('FREE')
      }
    } catch (err) {
      console.error('Failed to load data', err)
      toast.error('Failed to load guards data')
    }
  }

  useEffect(() => {
    loadData()
    const interval = setInterval(loadData, 30000)
    return () => clearInterval(interval)
  }, [])

  async function checkPinAvailability(pinToCheck, excludeGuardId = null) {
    if (!pinToCheck || pinToCheck.length !== 4) {
      return { available: true, message: '' }
    }

    const inUse = guards.some(g => 
      g.pin === pinToCheck && 
      g.isActive !== false && 
      g.id !== excludeGuardId
    )

    if (inUse) {
      const guardUsingPin = guards.find(g => g.pin === pinToCheck && g.id !== excludeGuardId)
      return { 
        available: false, 
        message: `PIN ${pinToCheck} is already used by ${guardUsingPin?.name || 'another guard'}` 
      }
    }

    return { available: true, message: '' }
  }

  async function handlePinChange(newPin, guardId = null) {
    const sanitized = newPin.replace(/\D/g, '').slice(0, 4)
    setPin(sanitized)

    if (sanitized.length === 4) {
      setPinChecking(true)
      const result = await checkPinAvailability(sanitized, guardId)
      setPinChecking(false)
      setPinError(result.available ? '' : result.message)
    } else {
      setPinError('')
    }
  }

  async function handleCreate(e) {
    e.preventDefault()
    if (!name.trim() || pin.length !== 4) return
    
    // Check if admin needs to select a supervisor
    if (isAdmin && !supervisorId) {
      // If no supervisors exist, show invite modal
      if (supervisors.length === 0) {
        setShowInviteSupervisorModal(true)
        return
      }
      toast.error('Please select a supervisor')
      return
    }

    const pinCheck = await checkPinAvailability(pin)
    if (!pinCheck.available) {
      setPinError(pinCheck.message)
      toast.error(pinCheck.message)
      return
    }

    setLoading(true)
    try {
      const payload = { name: name.trim(), pin }
      
      // Add supervisorId if admin is creating the guard
      if (isAdmin) {
        payload.supervisorId = supervisorId
      }
      
      await api.post(
        '/guards',
        payload,
        { headers: { Authorization: `Bearer ${getToken()}` } }
      )
      toast.success('Guard created successfully')
      setName('')
      setPin('')
      setPinError('')
      setSupervisorId(supervisors.length > 0 ? supervisors[0].id : '')
      setShowCreateModal(false)
      await loadData()
    } catch (err) {
      const errorMsg = err.response?.data?.message || 'Failed to create guard'
      toast.error(errorMsg)
      if (errorMsg.includes('PIN')) setPinError(errorMsg)
    } finally {
      setLoading(false)
    }
  }
  
  async function handleInviteSupervisor(e) {
    e.preventDefault()
    if (!supervisorEmail.trim()) return
    
    setInviting(true)
    try {
      await api.post('/admins', { 
        email: supervisorEmail.trim(), 
        role: 'supervisor' 
      }, {
        headers: { Authorization: `Bearer ${getToken()}` }
      })
      
      toast.success(`Invite sent to ${supervisorEmail.trim()}`)
      setSupervisorEmail('')
      setShowInviteSupervisorModal(false)
      
      // Reload data to get updated supervisors list
      await loadData()
      
      // Show a helpful message
      toast.success('Once the supervisor accepts the invite, you can create guards for them', {
        duration: 5000
      })
    } catch (err) {
      const errorMsg = err.response?.data?.message || 'Failed to send invite'
      toast.error(errorMsg)
    } finally {
      setInviting(false)
    }
  }

  async function handleUpdate(e) {
    e.preventDefault()
    if (!editingGuard || !name.trim()) return

    if (pin && pin.length === 4) {
      const pinCheck = await checkPinAvailability(pin, editingGuard.id)
      if (!pinCheck.available) {
        setPinError(pinCheck.message)
        toast.error(pinCheck.message)
        return
      }
    }

    setLoading(true)
    try {
      await api.put(
        `/guards/${editingGuard.id}`,
        { name: name.trim(), pin: pin || undefined },
        { headers: { Authorization: `Bearer ${getToken()}` } }
      )
      toast.success('Guard updated successfully')
      setShowEditModal(false)
      setEditingGuard(null)
      setName('')
      setPin('')
      setPinError('')
      await loadData()
    } catch (err) {
      const errorMsg = err.response?.data?.message || 'Failed to update guard'
      toast.error(errorMsg)
      if (errorMsg.includes('PIN')) setPinError(errorMsg)
    } finally {
      setLoading(false)
    }
  }

  async function handleDelete(guardId) {
    setLoading(true)
    try {
      await api.delete(`/guards/${guardId}`, {
        headers: { Authorization: `Bearer ${getToken()}` }
      })
      toast.success('Guard deleted successfully')
      setShowDeleteConfirm(null)
      await loadData()
    } catch (err) {
      toast.error('Failed to delete guard')
    } finally {
      setLoading(false)
    }
  }

  function openEditModal(guard) {
    setEditingGuard(guard)
    setName(guard.name)
    setPin('')
    setPinError('')
    setShowEditModal(true)
    setShowMenu(null)
  }

  function openAssignModal(guard) {
    setSelectedGuardForAssign(guard)
    setShowAssignModal(true)
    setShowMenu(null)
  }

  function getInitials(name) {
    return name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2)
  }

  function getAvatarColor(name) {
    // Generate consistent color based on name
    const colors = [
      'bg-gray-300 dark:bg-gray-600 text-gray-700 dark:text-gray-200',
      'bg-gray-400 dark:bg-gray-500 text-gray-800 dark:text-gray-100',
      'bg-gray-200 dark:bg-gray-700 text-gray-600 dark:text-gray-300',
    ]
    const index = name.charCodeAt(0) % colors.length
    return colors[index]
  }

  function getGuardAssignment(guardId) {
    return assignments.find(a => 
      a.guardId === guardId && 
      (a.status === 'in_progress' || a.status === 'upcoming')
    )
  }

  function getGuardStats(guardId) {
    const guardAssignments = assignments.filter(a => a.guardId === guardId)
    const completed = guardAssignments.filter(a => a.status === 'completed').length
    const total = guardAssignments.length
    const percentage = total > 0 ? Math.round((completed / total) * 100) : 0
    return { completed, total, percentage }
  }

  const filteredGuards = guards.filter(guard => {
    if (searchQuery && !guard.name.toLowerCase().includes(searchQuery.toLowerCase())) {
      return false
    }
    
    const assignment = getGuardAssignment(guard.id)
    if (filterStatus === 'on_duty') return !!assignment
    if (filterStatus === 'available') return !assignment && guard.isActive !== false
    if (filterStatus === 'inactive') return guard.isActive === false
    
    return true
  })

  const stats = {
    total: guards.length,
    onDuty: guards.filter(g => getGuardAssignment(g.id)).length,
    available: guards.filter(g => !getGuardAssignment(g.id) && g.isActive !== false).length,
    inactive: guards.filter(g => g.isActive === false).length,
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Guards"
        subtitle={`${stats.total} guards · ${stats.onDuty === 0 ? 'none' : stats.onDuty} on duty`}
        actions={
          <button
            onClick={() => setShowCreateModal(true)}
            className="flex items-center gap-2 px-4 py-2.5 rounded-lg bg-red-600 hover:bg-red-700 dark:bg-red-600 dark:hover:bg-red-700 text-white transition text-sm font-semibold"
          >
            <IconUserPlus size={18} />
            + Add guard
          </button>
        }
      />

      {/* Search and Filters */}
      <div className="flex flex-col sm:flex-row gap-4 items-center">
        <div className="flex-1 relative w-full">
          <IconSearch size={20} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            placeholder="Search guards by name"
            className="w-full pl-10 pr-4 py-2.5 rounded-lg bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700
              focus:outline-none focus:ring-2 focus:ring-gray-300 dark:focus:ring-gray-600 text-sm"
          />
        </div>
        <div className="flex gap-2 flex-wrap">
          <button
            onClick={() => setFilterStatus('all')}
            className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
              filterStatus === 'all'
                ? 'bg-black dark:bg-white text-white dark:text-black'
                : 'bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-700'
            }`}
          >
            All {stats.total}
          </button>
          <button
            onClick={() => setFilterStatus('on_duty')}
            className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
              filterStatus === 'on_duty'
                ? 'bg-black dark:bg-white text-white dark:text-black'
                : 'bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-700'
            }`}
          >
            On duty {stats.onDuty}
          </button>
          <button
            onClick={() => setFilterStatus('available')}
            className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
              filterStatus === 'available'
                ? 'bg-black dark:bg-white text-white dark:text-black'
                : 'bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-700'
            }`}
          >
            Available {stats.available}
          </button>
          <button
            onClick={() => setFilterStatus('inactive')}
            className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
              filterStatus === 'inactive'
                ? 'bg-black dark:bg-white text-white dark:text-black'
                : 'bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-700'
            }`}
          >
            Inactive {stats.inactive}
          </button>
        </div>
      </div>

      {/* Table — desktop */}
      <div className="hidden sm:block bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 overflow-hidden">
        <table className="w-full">
          <thead className="bg-gray-50 dark:bg-gray-900/50 border-b border-gray-200 dark:border-gray-700">
            <tr>
              <th className="text-left px-6 py-3 text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">Guard</th>
              <th className="text-left px-6 py-3 text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">PIN</th>
              <th className="text-left px-6 py-3 text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">Right now</th>
              <th className="text-left px-6 py-3 text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">Completion</th>
              <th className="text-right px-6 py-3 text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-200 dark:divide-gray-700 bg-white dark:bg-gray-800">
            {filteredGuards.length === 0 ? (
              <tr>
                <td colSpan="5" className="px-6 py-12 text-center">
                  <div className="flex flex-col items-center gap-3">
                    <IconAlertCircle size={48} className="text-gray-400 dark:text-gray-500" />
                    <div>
                      <h3 className="text-lg font-semibold mb-1 text-gray-900 dark:text-gray-100">No guards found</h3>
                      <p className="text-sm text-gray-500 dark:text-gray-400">
                        {searchQuery ? 'Try adjusting your search' : 'Add your first guard to get started'}
                      </p>
                    </div>
                    {!searchQuery && (
                      <button
                        onClick={() => setShowCreateModal(true)}
                        className="mt-2 px-4 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white transition text-sm font-semibold"
                      >
                        Add first guard
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ) : (
              filteredGuards.map(guard => {
                const assignment = getGuardAssignment(guard.id)
                const stats = getGuardStats(guard.id)
                
                return (
                  <tr key={guard.id} className="hover:bg-gray-50 dark:hover:bg-gray-700/50 transition">
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-3">
                        <div className={`w-10 h-10 rounded-full flex items-center justify-center font-bold text-sm flex-shrink-0 ${getAvatarColor(guard.name)}`}>
                          {getInitials(guard.name)}
                        </div>
                        <span className="font-medium text-gray-900 dark:text-gray-100">{guard.name}</span>
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <span className="font-mono text-sm text-gray-900 dark:text-gray-100">{guard.pin || '••••'}</span>
                    </td>
                    <td className="px-6 py-4">
                      {assignment ? (
                        <span className="text-sm text-gray-600 dark:text-gray-400">On patrol</span>
                      ) : (
                        <span className="text-sm text-gray-600 dark:text-gray-400">Available</span>
                      )}
                    </td>
                    <td className="px-6 py-4">
                      {stats.total > 0 ? (
                        <span className="text-sm text-gray-600 dark:text-gray-400">{stats.total} patrols total</span>
                      ) : (
                        <span className="text-sm text-gray-600 dark:text-gray-400">No patrols yet</span>
                      )}
                    </td>
                    <td className="px-6 py-4 text-right">
                      <div className="flex items-center justify-end gap-2">
                        {assignment ? (
                          <button
                            disabled
                            className="px-4 py-1.5 rounded-lg border border-gray-300 dark:border-gray-600 text-sm font-medium text-gray-400 dark:text-gray-500 cursor-not-allowed opacity-50"
                          >
                            Assigned
                          </button>
                        ) : (
                          <button
                            onClick={() => openAssignModal(guard)}
                            className="px-4 py-1.5 rounded-lg border border-red-600 dark:border-red-500 text-red-600 dark:text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20 text-sm font-medium transition"
                          >
                            Assign patrol
                          </button>
                        )}
                        <div className="relative">
                          <button
                            onClick={() => setShowMenu(showMenu === guard.id ? null : guard.id)}
                            className="p-2 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg transition text-gray-600 dark:text-gray-400"
                          >
                            <IconDots size={18} />
                          </button>
                          {showMenu === guard.id && (
                            <>
                              <div className="fixed inset-0 z-10" onClick={() => setShowMenu(null)} />
                              <div className="absolute right-0 mt-1 w-40 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg shadow-xl z-20 overflow-hidden">
                                <button
                                  onClick={() => openEditModal(guard)}
                                  className="w-full text-left px-4 py-2.5 text-sm hover:bg-gray-50 dark:hover:bg-gray-700 flex items-center gap-2 text-gray-700 dark:text-gray-300"
                                >
                                  <IconEdit size={16} />
                                  Edit
                                </button>
                                <button
                                  onClick={() => {
                                    setShowMenu(null)
                                    setShowDeleteConfirm(guard.id)
                                  }}
                                  className="w-full text-left px-4 py-2.5 text-sm text-red-600 dark:text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20 flex items-center gap-2"
                                >
                                  <IconTrash size={16} />
                                  Delete
                                </button>
                              </div>
                            </>
                          )}
                        </div>
                      </div>
                    </td>
                  </tr>
                )
              })
            )}
          </tbody>
        </table>
        
        {filteredGuards.length > 10 && (
          <div className="px-6 py-3 bg-gray-50 dark:bg-gray-900/50 border-t border-gray-200 dark:border-gray-700 text-sm text-gray-600 dark:text-gray-400">
            {filteredGuards.length - 10} more guards
          </div>
        )}
      </div>

      {/* Mobile card list */}
      <div className="sm:hidden space-y-3">
        {filteredGuards.length === 0 ? (
          <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 p-10 text-center">
            <IconAlertCircle size={40} className="mx-auto text-gray-400 dark:text-gray-500 mb-3" />
            <h3 className="font-semibold mb-1 text-gray-900 dark:text-gray-100">No guards found</h3>
            <p className="text-sm text-gray-500 dark:text-gray-400">
              {searchQuery ? 'Try adjusting your search' : 'Add your first guard to get started'}
            </p>
            {!searchQuery && (
              <button
                onClick={() => setShowCreateModal(true)}
                className="mt-3 px-4 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white transition text-sm font-semibold"
              >
                Add first guard
              </button>
            )}
          </div>
        ) : (
          filteredGuards.map(guard => {
            const assignment = getGuardAssignment(guard.id)
            const stats = getGuardStats(guard.id)
            return (
              <div key={guard.id} className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 p-4">
                {/* Header row */}
                <div className="flex items-center justify-between gap-3 mb-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className={`w-10 h-10 rounded-full flex items-center justify-center font-bold text-sm flex-shrink-0 ${getAvatarColor(guard.name)}`}>
                      {getInitials(guard.name)}
                    </div>
                    <div className="min-w-0">
                      <p className="font-medium text-gray-900 dark:text-gray-100 truncate">{guard.name}</p>
                      <p className="text-xs text-gray-500 dark:text-gray-400 font-mono">PIN: {guard.pin || '••••'}</p>
                    </div>
                  </div>
                  <span className={`text-xs font-semibold px-2 py-1 rounded-full flex-shrink-0 ${
                    assignment
                      ? 'bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-400'
                      : 'bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-400'
                  }`}>
                    {assignment ? 'On patrol' : 'Available'}
                  </span>
                </div>

                {/* Stats row */}
                <p className="text-xs text-gray-500 dark:text-gray-400 mb-3">
                  {stats.total > 0 ? `${stats.total} patrols total` : 'No patrols yet'}
                </p>

                {/* Action row */}
                <div className="flex items-center gap-2 pt-3 border-t border-gray-100 dark:border-gray-700">
                  {assignment ? (
                    <button
                      disabled
                      className="flex-1 py-2 rounded-lg border border-gray-300 dark:border-gray-600 text-sm font-medium text-gray-400 dark:text-gray-500 cursor-not-allowed opacity-50"
                    >
                      Assigned
                    </button>
                  ) : (
                    <button
                      onClick={() => openAssignModal(guard)}
                      className="flex-1 py-2 rounded-lg border border-red-600 dark:border-red-500 text-red-600 dark:text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20 text-sm font-medium transition"
                    >
                      Assign patrol
                    </button>
                  )}
                  <button
                    onClick={() => openEditModal(guard)}
                    className="p-2 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg transition text-gray-600 dark:text-gray-400"
                    title="Edit guard"
                  >
                    <IconEdit size={18} />
                  </button>
                  <button
                    onClick={() => setShowDeleteConfirm(guard.id)}
                    className="p-2 hover:bg-red-50 dark:hover:bg-red-900/20 rounded-lg transition text-red-500"
                    title="Delete guard"
                  >
                    <IconTrash size={18} />
                  </button>
                </div>
              </div>
            )
          })
        )}
      </div>

      {/* Create Guard Modal */}
      <Modal
        isOpen={showCreateModal}
        onClose={() => {
          setShowCreateModal(false)
          setName('')
          setPin('')
          setPinError('')
          setSupervisorId(supervisors.length > 0 ? supervisors[0].id : '')
        }}
        title="Add New Guard"
        variant="modal"
        size="sm"
        hasUnsavedChanges={name.trim() !== '' || pin !== ''}
        primaryAction={{
          label: 'Create Guard',
          onClick: handleCreate,
          loading: loading,
          loadingLabel: pinChecking ? 'Checking...' : 'Creating...',
          disabled: pin.length !== 4 || !name.trim() || !!pinError || pinChecking || (isAdmin && !supervisorId),
          variant: 'danger'
        }}
        secondaryAction={{
          label: 'Cancel',
          onClick: () => {
            setShowCreateModal(false)
            setName('')
            setPin('')
            setPinError('')
            setSupervisorId(supervisors.length > 0 ? supervisors[0].id : '')
          }
        }}
      >
        <form onSubmit={(e) => { e.preventDefault(); handleCreate(e); }} className="space-y-3.5">
          <div className="space-y-1.5">
            <label className="text-sm font-medium text-zinc-900 dark:text-white">Full Name</label>
            <input
              value={name}
              onChange={e => setName(e.target.value)}
              className="w-full rounded-lg px-3 py-2 bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 text-zinc-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-red-600 text-sm"
              placeholder="John Doe"
              required
              autoFocus
            />
          </div>
          
          {isAdmin && (
            <div className="space-y-1.5">
              <label className="text-sm font-medium text-zinc-900 dark:text-white">Assign to Supervisor</label>
              <select
                value={supervisorId}
                onChange={e => setSupervisorId(e.target.value)}
                className="w-full rounded-lg px-3 py-2 bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 text-zinc-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-red-600 text-sm"
                required
              >
                <option value="">Select a supervisor</option>
                {supervisors.map(supervisor => (
                  <option key={supervisor.id} value={supervisor.id}>
                    {supervisor.email}
                  </option>
                ))}
              </select>
              {supervisors.length === 0 && (
                <p className="text-xs text-amber-600 flex items-center gap-1">
                  <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                  </svg>
                  No supervisors available. Create a supervisor first.
                </p>
              )}
            </div>
          )}
          
          <div className="space-y-1.5">
            <label className="text-sm font-medium text-zinc-900 dark:text-white">4-Digit PIN</label>
            <div className="relative">
              <input
                value={pin}
                onChange={e => handlePinChange(e.target.value, null)}
                maxLength={4}
                inputMode="numeric"
                className="w-full rounded-lg px-3 py-2 bg-white dark:bg-zinc-950 text-zinc-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-red-600 text-xl tracking-widest text-center font-mono"
                style={{
                  border: pinError ? '1px solid #ef4444' : '1px solid rgb(212 212 216 / 1)'
                }}
                placeholder="••••"
                required
              />
              {pinChecking && pin.length === 4 && (
                <div className="absolute right-3 top-1/2 -translate-y-1/2">
                  <div className="animate-spin rounded-full h-4 w-4 border-2 border-blue-500 border-t-transparent"></div>
                </div>
              )}
              {!pinChecking && pin.length === 4 && !pinError && (
                <div className="absolute right-3 top-1/2 -translate-y-1/2">
                  <svg className="w-4 h-4 text-green-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                  </svg>
                </div>
              )}
              {!pinChecking && pinError && (
                <div className="absolute right-3 top-1/2 -translate-y-1/2">
                  <svg className="w-4 h-4 text-red-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </div>
              )}
            </div>
            {pinError && (
              <p className="text-xs text-red-500 flex items-center gap-1">
                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
                {pinError}
              </p>
            )}
            {!pinError && pin.length === 4 && !pinChecking && (
              <p className="text-xs text-green-600 flex items-center gap-1">
                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
                PIN available
              </p>
            )}
            <p className="text-xs text-zinc-500">
              Guard will use this PIN to log in on mobile device
            </p>
          </div>
        </form>
      </Modal>

      {/* Edit Guard Modal */}
      {showEditModal && editingGuard && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div 
            className="modal-content rounded-xl p-6 max-w-md w-full shadow-2xl"
            style={{
              backgroundColor: 'var(--panel)',
              border: '1px solid var(--border)',
              color: 'var(--text)'
            }}
          >
            <h3 className="text-xl font-bold mb-4" style={{ color: 'var(--text)' }}>Edit Guard</h3>
            <form onSubmit={handleUpdate} className="space-y-4">
              <div className="space-y-2">
                <label className="text-sm font-medium" style={{ color: 'var(--text)' }}>Full Name</label>
                <input
                  value={name}
                  onChange={e => setName(e.target.value)}
                  className="w-full rounded-lg px-3 py-2.5 focus:outline-none focus:ring-2 text-sm"
                  style={{
                    backgroundColor: 'var(--surface)',
                    border: '1px solid var(--border)',
                    color: 'var(--text)'
                  }}
                  placeholder="John Doe"
                  required
                  autoFocus
                />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium" style={{ color: 'var(--text)' }}>New 4-Digit PIN (optional)</label>
                <div className="relative">
                  <input
                    value={pin}
                    onChange={e => handlePinChange(e.target.value, editingGuard.id)}
                    maxLength={4}
                    inputMode="numeric"
                    className="w-full rounded-lg px-3 py-2.5 focus:outline-none focus:ring-2 text-2xl tracking-widest text-center font-mono"
                    style={{
                      backgroundColor: 'var(--surface)',
                      border: pinError ? '1px solid #ef4444' : '1px solid var(--border)',
                      color: 'var(--text)'
                    }}
                    placeholder="••••"
                  />
                  {pinChecking && pin.length === 4 && (
                    <div className="absolute right-3 top-1/2 -translate-y-1/2">
                      <div className="animate-spin rounded-full h-5 w-5 border-2 border-blue-500 border-t-transparent"></div>
                    </div>
                  )}
                  {!pinChecking && pin.length === 4 && !pinError && (
                    <div className="absolute right-3 top-1/2 -translate-y-1/2">
                      <svg className="w-5 h-5 text-green-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                      </svg>
                    </div>
                  )}
                  {!pinChecking && pinError && (
                    <div className="absolute right-3 top-1/2 -translate-y-1/2">
                      <svg className="w-5 h-5 text-red-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                      </svg>
                    </div>
                  )}
                </div>
                {pinError && (
                  <p className="text-xs text-red-500 flex items-center gap-1">
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                    </svg>
                    {pinError}
                  </p>
                )}
                {!pinError && pin.length === 4 && !pinChecking && (
                  <p className="text-xs text-green-600 flex items-center gap-1">
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                    </svg>
                    PIN available
                  </p>
                )}
                <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                  Leave blank to keep current PIN
                </p>
              </div>
              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setShowEditModal(false)
                    setEditingGuard(null)
                    setName('')
                    setPin('')
                    setPinError('')
                  }}
                  className="flex-1 py-2.5 rounded-lg transition font-medium"
                  style={{
                    border: '1px solid var(--border)',
                    backgroundColor: 'transparent',
                    color: 'var(--text)'
                  }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={loading || !name.trim() || (pin.length > 0 && pin.length !== 4) || !!pinError || pinChecking}
                  className="flex-1 py-2.5 rounded-lg transition font-semibold disabled:opacity-50 disabled:cursor-not-allowed"
                  style={{
                    backgroundColor: 'var(--accent)',
                    color: '#ffffff'
                  }}
                  onMouseOver={e => !e.currentTarget.disabled && (e.currentTarget.style.backgroundColor = 'var(--accent-strong)')}
                  onMouseOut={e => e.currentTarget.style.backgroundColor = 'var(--accent)'}
                >
                  {loading ? 'Updating...' : pinChecking ? 'Checking...' : 'Update Guard'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Dialog */}
      {showDeleteConfirm && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div 
            className="modal-content rounded-xl p-6 max-w-md w-full shadow-2xl"
            style={{
              backgroundColor: 'var(--panel)',
              border: '1px solid var(--border)',
              color: 'var(--text)'
            }}
          >
            <div className="flex items-start gap-4 mb-4">
              <div className="p-2 rounded-full bg-red-100 dark:bg-red-900/20">
                <IconAlertCircle size={24} className="text-red-600 dark:text-red-400" />
              </div>
              <div>
                <h3 className="text-xl font-bold mb-2" style={{ color: 'var(--text)' }}>Delete Guard</h3>
                <p className="text-sm" style={{ color: 'var(--text-muted)' }}>
                  Are you sure you want to delete this guard? This action cannot be undone.
                </p>
              </div>
            </div>
            <div className="flex gap-3 pt-2">
              <button
                type="button"
                onClick={() => setShowDeleteConfirm(null)}
                disabled={loading}
                className="flex-1 py-2.5 rounded-lg transition font-medium disabled:opacity-50"
                style={{
                  border: '1px solid var(--border)',
                  backgroundColor: 'transparent',
                  color: 'var(--text)'
                }}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => handleDelete(showDeleteConfirm)}
                disabled={loading}
                className="flex-1 py-2.5 rounded-lg bg-red-600 hover:bg-red-700 text-white transition font-semibold disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {loading ? 'Deleting...' : 'Delete Guard'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Invite Supervisor Modal */}
      <Modal
        isOpen={showInviteSupervisorModal}
        onClose={() => {
          setShowInviteSupervisorModal(false)
          setSupervisorEmail('')
        }}
        title="Invite a Supervisor First"
        variant="modal"
        size="sm"
        primaryAction={{
          label: 'Send Invite',
          onClick: handleInviteSupervisor,
          loading: inviting,
          loadingLabel: 'Sending...',
          disabled: !supervisorEmail.trim() || inviting,
          variant: 'primary'
        }}
        secondaryAction={{
          label: 'Cancel',
          onClick: () => {
            setShowInviteSupervisorModal(false)
            setSupervisorEmail('')
          }
        }}
      >
        <div className="space-y-4">
          <div className="bg-blue-50 dark:bg-blue-950/20 border border-blue-200 dark:border-blue-900 rounded-lg p-3">
            <p className="text-sm text-blue-700 dark:text-blue-400">
              You need at least one supervisor before you can create guards. Guards are managed by supervisors.
            </p>
          </div>
          
          <form onSubmit={(e) => { e.preventDefault(); handleInviteSupervisor(e); }} className="space-y-3">
            <div className="space-y-1.5">
              <label className="text-sm font-medium text-zinc-900 dark:text-white">Supervisor Email</label>
              <input
                type="email"
                value={supervisorEmail}
                onChange={e => setSupervisorEmail(e.target.value)}
                className="w-full rounded-lg px-3 py-2 bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 text-zinc-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600 text-sm"
                placeholder="supervisor@example.com"
                required
                autoFocus
              />
              <p className="text-xs text-zinc-500">
                They'll receive an email invitation to join as a supervisor
              </p>
            </div>
          </form>
          
          <div className="pt-2 border-t border-zinc-200 dark:border-zinc-800">
            <p className="text-xs text-zinc-500">
              After they accept the invite, return to this page to create guards for them.
            </p>
          </div>
        </div>
      </Modal>

      {/* Assignment Modal */}
      {showAssignModal && selectedGuardForAssign && (
        <CreateAssignmentModal
          guards={[selectedGuardForAssign]}
          checkpoints={checkpoints}
          patrolMode={patrolMode}
          preSelectedGuardId={selectedGuardForAssign.id}
          onClose={() => {
            setShowAssignModal(false)
            setSelectedGuardForAssign(null)
          }}
          onSuccess={() => {
            setShowAssignModal(false)
            setSelectedGuardForAssign(null)
            loadData()
            toast.success('Patrol assigned successfully!')
          }}
        />
      )}
    </div>
  )
}


function AdminTeamManager() {
  const [admins, setAdmins] = useState([])
  const [loading, setLoading] = useState(true)
  const [creating, setCreating] = useState(false)
  const [email, setEmail] = useState('')
  const [role, setRole] = useState('supervisor')
  const [editingId, setEditingId] = useState(null)
  const [editEmail, setEditEmail] = useState('')
  const [editRole, setEditRole] = useState('admin')
  const [editActive, setEditActive] = useState(true)
  const [processingId, setProcessingId] = useState(null)
  const [confirmDeleteAdmin, setConfirmDeleteAdmin] = useState(null)
  const [expanded, setExpanded] = useState({})
  
  const currentUser = getUser()
  const isSuperAdmin = currentUser?.role === 'super-admin'
  const isAdmin = currentUser?.role === 'admin'

  useEffect(() => { loadAdmins() }, [])

  async function loadAdmins() {
    setLoading(true)
    try {
      const res = await api.get('/admins')
      setAdmins(Array.isArray(res.data) ? res.data : [])
    } catch {
      toast.error('Unable to load staff accounts.')
    } finally {
      setLoading(false)
    }
  }

  // Send invite — no password required
  async function handleInvite(e) {
    e.preventDefault()
    if (!email.trim()) return
    setCreating(true)
    try {
      await api.post('/admins', { email: email.trim(), role })
      setEmail('')
      setRole('supervisor')
      toast.success(`Invite sent to ${email.trim()}`)
      await loadAdmins()
    } catch (err) {
      toast.error(err.response?.data?.message || 'Unable to send invite')
      await loadAdmins()
    } finally {
      setCreating(false)
    }
  }

  // Resend invite to a pending account
  async function handleResendInvite(admin) {
    setProcessingId(admin.id)
    try {
      await api.post('/admins', { email: admin.email, role: admin.role })
      toast.success(`Invite resent to ${admin.email}`)
    } catch (err) {
      toast.error(err.response?.data?.message || 'Unable to resend invite')
    } finally {
      setProcessingId(null)
    }
  }

  function startEdit(admin) {
    setEditingId(admin.id)
    setEditEmail(admin.email)
    setEditRole(admin.role)
    setEditActive(admin.isActive)
  }

  function cancelEdit() {
    setEditingId(null)
    setEditEmail('')
    setEditRole('admin')
    setEditActive(true)
  }

  async function handleUpdate(adminId, isPending = false) {
    if (!editEmail.trim()) return
    setProcessingId(adminId)
    try {
      await api.put(`/admins/${adminId}`, {
        email: editEmail.trim(),
        role: editRole,
        isActive: editActive,
      })
      
      // If account is pending, also resend the invite
      if (isPending) {
        try {
          await api.post('/admins', { email: editEmail.trim(), role: editRole })
          toast.success('Account updated and invite resent')
        } catch (inviteErr) {
          toast.success('Account updated (invite not resent)')
        }
      } else {
        toast.success('Account updated')
      }
      
      cancelEdit()
      await loadAdmins()
    } catch (err) {
      toast.error(err.response?.data?.message || 'Unable to update account')
    } finally {
      setProcessingId(null)
    }
  }

  async function handleToggleActive(admin) {
    if (admin.role === 'super-admin') return
    setProcessingId(admin.id)
    try {
      await api.put(`/admins/${admin.id}`, { isActive: !admin.isActive })
      toast.success(admin.isActive ? 'Account deactivated' : 'Account reactivated')
      await loadAdmins()
    } catch {
      toast.error('Unable to update account status')
    } finally {
      setProcessingId(null)
    }
  }

  async function handleDelete(adminId) {
    setConfirmDeleteAdmin(null)
    setProcessingId(adminId)
    try {
      await api.delete(`/admins/${adminId}`)
      toast.success('Account removed')
      await loadAdmins()
    } catch (err) {
      toast.error(err.response?.data?.message || 'Unable to remove account')
    } finally {
      setProcessingId(null)
    }
  }

  const roleOptions = isSuperAdmin
    ? ADMIN_ROLE_OPTIONS
    : ADMIN_ROLE_OPTIONS.filter(opt => opt.value !== 'admin')

  // The pyramid: super-admin > admins > supervisors > guards. The API only
  // returns an admin their own supervisors, so their list starts at that level.
  const owners = admins.filter(a => a.role === 'super-admin')
  const adminIds = new Set(admins.filter(a => a.role === 'admin').map(a => a.id))
  const supervisorsOf = id => admins.filter(a => a.role === 'supervisor' && a.managerId === id)
  // For super-admin: the admins, then supervisors that belong to no admin
  const ownerBranch = [
    ...admins.filter(a => a.role === 'admin'),
    ...admins.filter(a => a.role === 'supervisor' && !adminIds.has(a.managerId)),
  ]
  const topLevel = isSuperAdmin ? owners : admins

  const pendingCount = admins.filter(a => !a.inviteAccepted && a.role !== 'super-admin').length

  function renderAccount(admin) {
    const isOwner = admin.role === 'super-admin'
    const isPending = !admin.inviteAccepted && !isOwner
    const isBusy = processingId === admin.id
    const isSelf = admin.id === currentUser?.id
    const isTargetAdmin = admin.role === 'admin'
    
    // Permission checks
    const canEdit = !isOwner && !isSelf && (
      isSuperAdmin ||
      (isAdmin && !isTargetAdmin)
    )
    
    const canRemove = !isOwner && !isSelf && (
      isSuperAdmin ||
      (isAdmin && !isTargetAdmin)
    )

    const isSupervisor = admin.role === 'supervisor'
    const children = isOwner
      ? ownerBranch
      : isSupervisor ? [] : supervisorsOf(admin.id)
    const guards = admin.guards || []
    const hasBranch = children.length > 0 || guards.length > 0
    // Only the super-admin's own row starts open
    const isOpen = expanded[admin.id] ?? isOwner

    const guardTotal = isSupervisor
      ? guards.length
      : children.reduce((sum, c) => sum + (c.guards?.length || 0), guards.length)
    const count = (n, word) => `${n} ${word}${n !== 1 ? 's' : ''}`
    const summary = [
      isOwner && count(children.filter(c => c.role === 'admin').length, 'admin'),
      admin.role === 'admin' && count(children.length, 'supervisor'),
      !isOwner && count(guardTotal, 'guard'),
    ].filter(Boolean).join(' · ')

    return (
      <div key={admin.id}>
      <div className="border border-[color:var(--border)] bg-[color:var(--bg-muted)] overflow-hidden">
        {editingId === admin.id ? (
          <div className="p-3 sm:p-4 space-y-3">
            <div className="space-y-1.5">
              <label className="text-xs text-[color:var(--text-muted)]">Email</label>
              <input
                value={editEmail}
                onChange={e => setEditEmail(e.target.value)}
                className="w-full rounded bg-[color:var(--panel)] border border-[color:var(--border)] px-3 py-2
                  focus:outline-none focus:border-[color:var(--accent)] text-sm sm:text-base"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs text-[color:var(--text-muted)]">Role</label>
              <select
                value={editRole}
                onChange={e => setEditRole(e.target.value)}
                className="w-full rounded bg-[color:var(--panel)] border border-[color:var(--border)] px-3 py-2
                  focus:outline-none focus:border-[color:var(--accent)] text-sm sm:text-base"
                disabled={isOwner}
              >
                {roleOptions.map(opt => (
                  <option key={opt.value} value={opt.value}>{opt.label}</option>
                ))}
              </select>
            </div>
            <label className="flex items-center gap-2 cursor-pointer text-sm">
              <input
                type="checkbox"
                checked={editActive}
                disabled={isOwner}
                onChange={e => setEditActive(e.target.checked)}
                className="h-4 w-4"
              />
              Active
            </label>
            <div className="flex gap-2">
              <button
                onClick={() => handleUpdate(admin.id, isPending)}
                disabled={isBusy || !editEmail.trim()}
                className="flex-1 py-2 rounded bg-[color:var(--accent)] text-white hover:bg-[color:var(--accent-strong)] transition font-medium disabled:opacity-50"
              >
                {isPending ? 'Save & Resend Invite' : 'Save'}
              </button>
              <button onClick={cancelEdit} className="flex-1 py-2 rounded border border-[color:var(--border)] hover:bg-[color:var(--bg-muted)] transition font-medium">
                Cancel
              </button>
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-between p-3 sm:p-4 gap-2 sm:gap-3">
            <button
              type="button"
              onClick={() => setExpanded(prev => ({ ...prev, [admin.id]: !isOpen }))}
              disabled={!hasBranch}
              aria-expanded={hasBranch ? isOpen : undefined}
              className="flex items-center gap-2 min-w-0 flex-1 text-left"
            >
            <IconChevronRight
              size={16}
              className={`shrink-0 text-[color:var(--text-muted)] transition-transform ${isOpen && hasBranch ? 'rotate-90' : ''} ${hasBranch ? '' : 'opacity-30'}`}
            />
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <p className="font-medium text-sm truncate">{admin.email}</p>
                {isOwner && (
                  <span className="inline-flex items-center border border-[color:var(--accent)] bg-[color:var(--accent-soft)] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-[color:var(--accent)]">
                    Super Admin
                  </span>
                )}
                {isPending && !isOwner && (
                  <span className="inline-flex items-center border border-[color:var(--border)] bg-[color:var(--warning-soft)] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-[color:var(--warning)]">
                    Pending
                  </span>
                )}
              </div>
              <p className="text-xs text-[color:var(--text-muted)] mt-0.5 capitalize">
                {admin.role.replace('-', ' ')}
                <span className="normal-case"> · {summary}</span>
                {!admin.isActive && !isPending && (
                  <span className="ml-2 text-[color:var(--danger)]">· Disabled</span>
                )}
              </p>
            </div>
            </button>

            <div className="flex items-center gap-1 shrink-0">
              {!isOwner && (
                <>
                  {isPending && canEdit && (
                    <button
                      onClick={() => handleResendInvite(admin)}
                      disabled={isBusy}
                      className="px-2 sm:px-3 py-1.5 text-xs sm:text-sm rounded border border-[color:var(--border)] hover:bg-[color:var(--bg-muted)] transition disabled:opacity-50"
                    >
                      Resend
                    </button>
                  )}
                  {!isPending && canEdit && (
                    <button
                      onClick={() => handleToggleActive(admin)}
                      disabled={isBusy}
                      className="px-2 sm:px-3 py-1.5 text-xs sm:text-sm rounded border border-[color:var(--border)] hover:bg-[color:var(--bg-muted)] transition disabled:opacity-50"
                    >
                      {admin.isActive ? 'Disable' : 'Enable'}
                    </button>
                  )}
                  {canEdit && (
                    <button
                      onClick={() => startEdit(admin)}
                      disabled={isBusy}
                      className="px-2 sm:px-3 py-1.5 text-xs sm:text-sm rounded border border-[color:var(--border)] hover:bg-[color:var(--bg-muted)] transition disabled:opacity-50"
                    >
                      Edit
                    </button>
                  )}
                  {canRemove && (
                    <button
                      onClick={() => setConfirmDeleteAdmin(admin)}
                      disabled={isBusy}
                      className="px-2 sm:px-3 py-1.5 text-xs sm:text-sm rounded border border-[color:var(--border)] text-[color:var(--danger)] hover:bg-[color:var(--danger-soft)] transition disabled:opacity-50"
                    >
                      Remove
                    </button>
                  )}
                </>
              )}
            </div>
          </div>
        )}
      </div>

      {isOpen && hasBranch && (
        <div className="ml-3 sm:ml-5 pl-3 sm:pl-4 pt-2 space-y-2 border-l border-[color:var(--border)]">
          {children.map(renderAccount)}
          {guards.map(guard => (
            <div
              key={`guard-${guard.id}`}
              className="flex items-center justify-between gap-2 border border-dashed border-[color:var(--border)] px-3 py-2"
            >
              <p className="text-sm truncate">{guard.name}</p>
              <p className="text-xs text-[color:var(--text-muted)] shrink-0">
                Guard{guard.isActive === false && <span className="ml-2 text-[color:var(--danger)]">· Disabled</span>}
              </p>
            </div>
          ))}
        </div>
      )}
      </div>
    )
  }

  return (
    <div className="space-y-4 sm:space-y-6">
      <PageHeader
        title="Staff"
        subtitle={isSuperAdmin ? 'Invite admins and supervisors' : 'Invite supervisors'}
        actions={
          <p className="text-sm text-[color:var(--text-muted)]">
            {loading ? 'Loading…' : `${admins.length} account${admins.length !== 1 ? 's' : ''}${pendingCount ? ` · ${pendingCount} pending` : ''}`}
          </p>
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-[320px_1fr] gap-4 sm:gap-6">

        {/* Invite form */}
        <form
          onSubmit={handleInvite}
          className="bg-[color:var(--panel)] border border-[color:var(--border)] rounded p-4 sm:p-6 space-y-4 h-fit"
        >
          <h3 className="text-base sm:text-lg font-semibold">Invite Staff</h3>

          <div className="space-y-1.5">
            <label className="text-sm text-[color:var(--text-muted)]">
              Email
            </label>
            <input
              type="email"
              value={email}
              onChange={e => setEmail(e.target.value)}
              className="w-full rounded bg-[color:var(--bg-muted)] border border-[color:var(--border)] px-3 py-2
                focus:outline-none focus:border-[color:var(--accent)] text-sm sm:text-base"
              placeholder="colleague@company.com"
              required
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-sm text-[color:var(--text-muted)]">
              Role
            </label>
            <select
              value={role}
              onChange={e => setRole(e.target.value)}
              className="w-full rounded bg-[color:var(--bg-muted)] border border-[color:var(--border)] px-3 py-2
                focus:outline-none focus:border-[color:var(--accent)] text-sm sm:text-base"
            >
              {roleOptions.map(opt => (
                <option key={opt.value} value={opt.value}>{opt.label}</option>
              ))}
            </select>
          </div>

          <button
            type="submit"
            disabled={creating || !email.trim()}
            className="w-full py-2 rounded bg-[color:var(--accent)] text-white hover:bg-[color:var(--accent-strong)] transition font-semibold disabled:opacity-50"
          >
            {creating ? 'Sending...' : 'Send Invite'}
          </button>
        </form>

        {/* Account list */}
        <div className="bg-[color:var(--panel)] border border-[color:var(--border)] rounded p-4 sm:p-6 space-y-3">
          {loading ? (
            <TableSkeleton rows={4} />
          ) : admins.length === 0 ? (
            <p className="text-center text-sm text-[color:var(--text-muted)] py-6">
              No staff accounts yet
            </p>
          ) : (
            topLevel.map(renderAccount)
          )}
        </div>
      </div>

      {/* Delete admin confirmation modal */}
      {confirmDeleteAdmin && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-[color:var(--panel)] border border-[color:var(--border)] rounded-xl p-6 max-w-sm w-full shadow-2xl">
            <div className="flex items-start gap-4 mb-5">
              <div className="p-2 rounded-full bg-red-100 dark:bg-red-900/20 flex-shrink-0">
                <IconAlertCircle size={24} className="text-red-600 dark:text-red-400" />
              </div>
              <div>
                <h3 className="font-semibold text-[color:var(--text)] mb-1">Remove Account</h3>
                <p className="text-sm text-[color:var(--text-muted)]">
                  Remove <span className="font-medium text-[color:var(--text)]">{confirmDeleteAdmin.email}</span>? They will lose access immediately. This cannot be undone.
                </p>
              </div>
            </div>
            <div className="flex gap-3">
              <button
                onClick={() => setConfirmDeleteAdmin(null)}
                className="flex-1 py-2.5 rounded-lg border border-[color:var(--border)] text-[color:var(--text)] hover:bg-[color:var(--bg-muted)] transition font-medium text-sm"
              >
                Cancel
              </button>
              <button
                onClick={() => handleDelete(confirmDeleteAdmin.id)}
                disabled={processingId === confirmDeleteAdmin.id}
                className="flex-1 py-2.5 rounded-lg bg-red-600 hover:bg-red-700 text-white transition font-semibold text-sm disabled:opacity-50"
              >
                {processingId === confirmDeleteAdmin.id ? 'Removing…' : 'Remove'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

// Main Guards component with tabs for Admins
function AdminGuardsWithTabs() {
  const [activeTab, setActiveTab] = useState('staff')
  
  return (
    <div className="space-y-6">
      {/* Tab Navigation */}
      <div className="border-b border-gray-200 dark:border-gray-700">
        <nav className="-mb-px flex space-x-8" aria-label="Tabs">
          <button
            onClick={() => setActiveTab('staff')}
            className={`whitespace-nowrap py-4 px-1 border-b-2 font-medium text-sm transition ${
              activeTab === 'staff'
                ? 'border-red-600 text-red-600 dark:text-red-500'
                : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300 dark:text-gray-400 dark:hover:text-gray-300'
            }`}
          >
            Staff
          </button>
          <button
            onClick={() => setActiveTab('guards')}
            className={`whitespace-nowrap py-4 px-1 border-b-2 font-medium text-sm transition ${
              activeTab === 'guards'
                ? 'border-red-600 text-red-600 dark:text-red-500'
                : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300 dark:text-gray-400 dark:hover:text-gray-300'
            }`}
          >
            Guards
          </button>
        </nav>
      </div>

      {/* Tab Content */}
      <div>
        {activeTab === 'staff' && <AdminTeamManager />}
        {activeTab === 'guards' && <SupervisorGuardManager />}
      </div>
    </div>
  )
}

export default function Guards() {
  const user = getUser()
  
  // Supervisors see only the guard manager
  if (user?.role === 'supervisor') {
    return <SupervisorGuardManager />
  }
  
  // Admins and super-admins see tabbed interface with both Staff and Guards
  return <AdminGuardsWithTabs />
}
