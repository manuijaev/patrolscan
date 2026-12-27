import { useState, useEffect } from 'react'
import { toast } from 'react-hot-toast'
import { IconX, IconCheck, IconAlertCircle, IconClock } from '@tabler/icons-react'
import api from '../../api/axios'
import { getToken } from '../../auth/authStore'

export default function HistorySheet({ onClose }) {
  const [loading, setLoading] = useState(true)
  const [scans, setScans] = useState([])

  useEffect(() => {
    loadScans()
  }, [])

  async function loadScans() {
    try {
      setLoading(true)
      const token = getToken()
      const res = await api.get('/scans/my-scans', {
        headers: { Authorization: `Bearer ${token}` }
      })
      setScans(res.data || [])
    } catch (err) {
      console.error('Failed to load scans:', err)
      toast.error('Failed to load history')
    } finally {
      setLoading(false)
    }
  }

  function formatDateTime(isoString) {
    if (!isoString) return '--'
    try {
      const date = new Date(isoString)
      return date.toLocaleString('en-US', { 
        timeZone: 'Africa/Nairobi',
        month: 'short', 
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      })
    } catch {
      return '--'
    }
  }

  function getStatusColor(result) {
    switch(result) {
      case 'passed': return 'text-green-500'
      case 'failed': return 'text-red-500'
      case 'late': return 'text-amber-500'
      default: return 'text-zinc-400'
    }
  }

  function getStatusIcon(result) {
    switch(result) {
      case 'passed': return <IconCheck size={16} />
      case 'failed': return <IconAlertCircle size={16} />
      case 'late': return <IconClock size={16} />
      default: return null
    }
  }

  function getStatusText(result, failureReason) {
    if (result === 'passed') return 'Success'
    if (result === 'late') return 'Late'
    if (result === 'failed' && failureReason) return failureReason
    return 'Failed'
  }

  return (
    <>
      {/* Backdrop */}
      <div 
        className="fixed inset-0 bg-black/50 z-40"
        onClick={onClose}
      />
      
      {/* Sheet */}
      <div className="fixed inset-x-0 bottom-0 z-50 bg-zinc-900 rounded-t-2xl max-h-[90vh] overflow-y-auto md:max-w-md md:mx-auto">
        <div className="sticky top-0 bg-zinc-900 border-b border-zinc-800 p-4 flex items-center justify-between">
          <h2 className="text-lg font-semibold">Scan History</h2>
          <button
            onClick={onClose}
            className="p-2 hover:bg-zinc-800 rounded-lg transition-colors"
          >
            <IconX size={20} />
          </button>
        </div>

        <div className="p-4">
          {loading ? (
            <div className="text-center py-12">
              <div className="inline-block animate-spin rounded-full h-8 w-8 border-4 border-red-600 border-t-transparent mb-2"></div>
              <p className="text-sm text-zinc-400">Loading history...</p>
            </div>
          ) : scans.length === 0 ? (
            <div className="text-center py-12">
              <p className="text-zinc-400">No scans yet</p>
            </div>
          ) : (
            <div className="space-y-3">
              {scans.map((scan) => {
                const statusColor = getStatusColor(scan.result)
                const statusIcon = getStatusIcon(scan.result)
                const statusText = getStatusText(scan.result, scan.failureReason)
                
                return (
                  <div
                    key={scan.id}
                    className="bg-zinc-950/50 border border-zinc-800 rounded-lg p-4"
                  >
                    <div className="flex items-start justify-between mb-2">
                      <div className="flex-1">
                        <p className="font-medium">{scan.checkpointName || 'Unknown'}</p>
                        <p className="text-sm text-zinc-400">
                          {formatDateTime(scan.scannedAt || scan.timestamp)}
                        </p>
                      </div>
                      
                      <div className={`flex items-center gap-1 text-sm ${statusColor}`}>
                        {statusIcon}
                        <span>{statusText}</span>
                      </div>
                    </div>
                    
                    {scan.failureReason && scan.result === 'failed' && (
                      <p className="text-xs text-zinc-500 mt-2">
                        {scan.failureReason}
                      </p>
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </div>
      </div>
    </>
  )
}
