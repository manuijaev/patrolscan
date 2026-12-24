import { useState } from 'react'
import { toast } from 'react-hot-toast'
import api from '../api/axios'
import { IconX, IconEye, IconEyeOff } from '@tabler/icons-react'

export default function ChangePasswordPanel({ isOpen, onClose }) {
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showCurrent, setShowCurrent] = useState(false)
  const [showNew, setShowNew] = useState(false)
  const [showConfirm, setShowConfirm] = useState(false)
  const [loading, setLoading] = useState(false)

  async function handleSubmit(e) {
    e.preventDefault()

    if (newPassword.length < 8) {
      toast.error('New password must be at least 8 characters')
      return
    }

    if (newPassword !== confirmPassword) {
      toast.error('Passwords do not match')
      return
    }

    setLoading(true)
    try {
      await api.post('/profile/change-password', {
        currentPassword,
        newPassword
      })

      toast.success('Password changed successfully')
      setCurrentPassword('')
      setNewPassword('')
      setConfirmPassword('')
      onClose()
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to change password')
    } finally {
      setLoading(false)
    }
  }

  function handleClose() {
    setCurrentPassword('')
    setNewPassword('')
    setConfirmPassword('')
    setShowCurrent(false)
    setShowNew(false)
    setShowConfirm(false)
    onClose()
  }

  if (!isOpen) return null

  return (
    <>
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/50 z-40"
        onClick={handleClose}
      />

      {/* Panel */}
      <div className="fixed inset-y-0 right-0 w-full max-w-md bg-[color:var(--panel)] border-l border-[color:var(--border)] z-50 flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-[color:var(--border)]">
          <h2 className="text-lg font-semibold text-[color:var(--text)]">Change Password</h2>
          <button
            onClick={handleClose}
            className="p-2 hover:bg-[color:var(--bg-muted)] rounded transition-colors"
            aria-label="Close"
          >
            <IconX size={20} />
          </button>
        </div>

        {/* Content */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-6">
          {/* Current Password */}
          <div className="space-y-2">
            <label className="text-sm font-medium text-[color:var(--text)]">
              Current Password <span className="text-[color:var(--danger)]">*</span>
            </label>
            <div className="flex gap-2">
              <input
                type={showCurrent ? 'text' : 'password'}
                value={currentPassword}
                onChange={e => setCurrentPassword(e.target.value)}
                className="ui-input"
                placeholder="Enter current password"
                required
                autoComplete="current-password"
              />
              <button
                type="button"
                onClick={() => setShowCurrent(!showCurrent)}
                className="ui-btn ui-btn-secondary shrink-0 px-3"
                aria-label={showCurrent ? 'Hide' : 'Show'}
              >
                {showCurrent ? <IconEyeOff size={18} /> : <IconEye size={18} />}
              </button>
            </div>
          </div>

          {/* New Password */}
          <div className="space-y-2">
            <label className="text-sm font-medium text-[color:var(--text)]">
              New Password <span className="text-[color:var(--danger)]">*</span>
            </label>
            <div className="flex gap-2">
              <input
                type={showNew ? 'text' : 'password'}
                value={newPassword}
                onChange={e => setNewPassword(e.target.value)}
                className="ui-input"
                placeholder="At least 8 characters"
                required
                autoComplete="new-password"
              />
              <button
                type="button"
                onClick={() => setShowNew(!showNew)}
                className="ui-btn ui-btn-secondary shrink-0 px-3"
                aria-label={showNew ? 'Hide' : 'Show'}
              >
                {showNew ? <IconEyeOff size={18} /> : <IconEye size={18} />}
              </button>
            </div>
            {newPassword && newPassword.length < 8 && (
              <p className="text-xs text-[color:var(--danger)]">
                Password must be at least 8 characters
              </p>
            )}
          </div>

          {/* Confirm New Password */}
          <div className="space-y-2">
            <label className="text-sm font-medium text-[color:var(--text)]">
              Confirm New Password <span className="text-[color:var(--danger)]">*</span>
            </label>
            <div className="flex gap-2">
              <input
                type={showConfirm ? 'text' : 'password'}
                value={confirmPassword}
                onChange={e => setConfirmPassword(e.target.value)}
                className="ui-input"
                placeholder="Re-enter new password"
                required
                autoComplete="new-password"
              />
              <button
                type="button"
                onClick={() => setShowConfirm(!showConfirm)}
                className="ui-btn ui-btn-secondary shrink-0 px-3"
                aria-label={showConfirm ? 'Hide' : 'Show'}
              >
                {showConfirm ? <IconEyeOff size={18} /> : <IconEye size={18} />}
              </button>
            </div>
            {confirmPassword && newPassword !== confirmPassword && (
              <p className="text-xs text-[color:var(--danger)]">
                Passwords do not match
              </p>
            )}
          </div>

          <div className="p-4 bg-[color:var(--bg-muted)] border border-[color:var(--border)] rounded">
            <p className="text-sm text-[color:var(--text)]">
              <strong>Password requirements:</strong>
            </p>
            <ul className="mt-2 text-sm text-[color:var(--text-muted)] space-y-1">
              <li>• At least 8 characters</li>
              <li>• Different from your current password</li>
            </ul>
          </div>
        </form>

        {/* Footer */}
        <div className="flex gap-3 px-6 py-4 border-t border-[color:var(--border)]">
          <button
            type="button"
            onClick={handleClose}
            className="ui-btn ui-btn-secondary flex-1"
            disabled={loading}
          >
            Cancel
          </button>
          <button
            onClick={handleSubmit}
            className="ui-btn ui-btn-primary flex-1"
            disabled={
              loading ||
              !currentPassword ||
              !newPassword ||
              !confirmPassword ||
              newPassword.length < 8 ||
              newPassword !== confirmPassword
            }
          >
            {loading ? 'Changing...' : 'Change Password'}
          </button>
        </div>
      </div>
    </>
  )
}
