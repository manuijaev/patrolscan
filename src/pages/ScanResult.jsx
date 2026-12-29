import { useEffect, useState } from 'react'
import { useNavigate, useLocation } from 'react-router-dom'
import { IconCheck, IconX, IconAlertTriangle, IconClock } from '@tabler/icons-react'

export default function ScanResult() {
  const navigate = useNavigate()
  const location = useLocation()
  const [countdown, setCountdown] = useState(3)
  
  // Get result data from navigation state
  const { 
    status = 'success', 
    message = 'Scan recorded', 
    checkpointName = '',
    details = ''
  } = location.state || {}

  useEffect(() => {
    // Vibrate on success
    if (status === 'success' && 'vibrate' in navigator) {
      navigator.vibrate([100, 50, 100])
    }

    // Countdown timer
    const timer = setInterval(() => {
      setCountdown(prev => {
        if (prev <= 1) {
          clearInterval(timer)
          // Redirect back to guard dashboard
          navigate('/guard-dashboard', { replace: true })
          return 0
        }
        return prev - 1
      })
    }, 1000)

    return () => clearInterval(timer)
  }, [status, navigate])

  const getStatusConfig = () => {
    switch (status) {
      case 'success':
        return {
          icon: IconCheck,
          iconBg: 'bg-green-500',
          bg: 'bg-green-500/10',
          border: 'border-green-500/20',
          text: 'text-green-400',
          title: 'Scan Successful'
        }
      case 'failed':
        return {
          icon: IconX,
          iconBg: 'bg-red-500',
          bg: 'bg-red-500/10',
          border: 'border-red-500/20',
          text: 'text-red-400',
          title: 'Scan Failed'
        }
      case 'unauthorized':
        return {
          icon: IconAlertTriangle,
          iconBg: 'bg-orange-500',
          bg: 'bg-orange-500/10',
          border: 'border-orange-500/20',
          text: 'text-orange-400',
          title: 'Not Authorized'
        }
      case 'offline':
        return {
          icon: IconClock,
          iconBg: 'bg-blue-500',
          bg: 'bg-blue-500/10',
          border: 'border-blue-500/20',
          text: 'text-blue-400',
          title: 'Saved Offline'
        }
      default:
        return {
          icon: IconCheck,
          iconBg: 'bg-zinc-500',
          bg: 'bg-zinc-500/10',
          border: 'border-zinc-500/20',
          text: 'text-zinc-400',
          title: 'Complete'
        }
    }
  }

  const config = getStatusConfig()
  const StatusIcon = config.icon

  return (
    <div className="min-h-screen bg-zinc-950 flex items-center justify-center p-6">
      <div className="w-full max-w-md">
        {/* Status Card */}
        <div className={`${config.bg} ${config.border} border-2 rounded-3xl p-8 text-center`}>
          {/* Icon */}
          <div className="flex justify-center mb-6">
            <div className={`${config.iconBg} w-24 h-24 rounded-full flex items-center justify-center`}>
              <StatusIcon size={48} className="text-white" strokeWidth={2.5} />
            </div>
          </div>

          {/* Title */}
          <h1 className="text-3xl font-bold text-white mb-3">
            {config.title}
          </h1>

          {/* Checkpoint Name */}
          {checkpointName && (
            <p className="text-xl text-zinc-300 mb-2">
              {checkpointName}
            </p>
          )}

          {/* Message */}
          <p className={`text-lg ${config.text} mb-6`}>
            {message}
          </p>

          {/* Additional Details */}
          {details && (
            <p className="text-sm text-zinc-400 mb-6 px-4">
              {details}
            </p>
          )}

          {/* Countdown */}
          <div className="flex items-center justify-center gap-2 text-zinc-400">
            <IconClock size={20} />
            <span className="text-sm">
              Redirecting in {countdown} second{countdown !== 1 ? 's' : ''}...
            </span>
          </div>
        </div>

        {/* Manual Close Button */}
        <button
          onClick={() => navigate('/guard-dashboard', { replace: true })}
          className="w-full mt-4 py-3 rounded-xl border border-zinc-700 hover:bg-zinc-900 transition-colors font-medium text-white"
        >
          Close Now
        </button>
      </div>
    </div>
  )
}
