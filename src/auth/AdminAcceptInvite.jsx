import { useState, useEffect } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import api from '../api/axios'
import LoginLayout from '../components/layout/LoginLayout'

function getTokenFromUrl() {
  try {
    return new URLSearchParams(window.location.search).get('token') || ''
  } catch {
    return ''
  }
}

export default function AdminAcceptInvite() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()

  const token = searchParams.get('token') || getTokenFromUrl()

  const [name, setName] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [success, setSuccess] = useState(null) // { email, role }
  const [error, setError] = useState('')

  useEffect(() => {
    if (!token) {
      setError('No invite token found. Please use the link from your invitation email.')
    }
  }, [token])

  async function handleSubmit(e) {
    e.preventDefault()
    if (!token || loading) return

    if (!name.trim()) {
      setError('Please enter your full name.')
      return
    }

    if (password.length < 8) {
      setError('Password must be at least 8 characters.')
      return
    }
    if (password !== confirm) {
      setError('Passwords do not match.')
      return
    }

    setLoading(true)
    setError('')
    try {
      const res = await api.post('/admins/accept-invite', { token, password, name: name.trim() })
      setSuccess(res.data)
      setTimeout(() => navigate('/admin-login'), 3000)
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to accept invite. The link may have expired.')
    } finally {
      setLoading(false)
    }
  }

  const roleLabel = success?.role === 'supervisor' ? 'Supervisor' : 'Admin'

  return (
    <LoginLayout
      role="admin"
      title="Set your password"
      subtitle="You've been invited to PatrolScan. Choose a password to activate your account."
    >
      {success ? (
        <div className="space-y-5">
          <div className="border border-[color:var(--border)] bg-[color:var(--success-soft)] px-4 py-4 text-sm text-[color:var(--text)]">
            <p className="font-semibold mb-1">Account activated</p>
            <p className="text-[color:var(--text-muted)]">
              Welcome to PatrolScan as <strong className="text-[color:var(--text)]">{roleLabel}</strong>.
              Redirecting you to sign in…
            </p>
          </div>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-5">
          {error && (
            <div className="login-alert border border-[color:var(--danger)] bg-[color:var(--danger-soft)] px-3 py-2.5 text-sm text-[color:var(--danger)]">
              {error}
            </div>
          )}

          <div className="space-y-1.5">
            <label className="text-xs font-medium uppercase tracking-wide text-[color:var(--text-muted)]">
              Full Name
            </label>
            <input
              type="text"
              placeholder="Your full name"
              value={name}
              onChange={e => { setName(e.target.value); setError('') }}
              className="ui-input"
              required
              autoFocus
              disabled={loading || !token}
              autoComplete="name"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium uppercase tracking-wide text-[color:var(--text-muted)]">
              Password
            </label>
            <div className="flex gap-2">
              <input
                type={showPassword ? 'text' : 'password'}
                placeholder="At least 8 characters"
                value={password}
                onChange={e => { setPassword(e.target.value); setError('') }}
                className="ui-input"
                required
                disabled={loading || !token}
                autoComplete="new-password"
              />
              <button
                type="button"
                onClick={() => setShowPassword(p => !p)}
                className="ui-btn ui-btn-secondary shrink-0"
                aria-label={showPassword ? 'Hide' : 'Show'}
              >
                {showPassword ? 'Hide' : 'Show'}
              </button>
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium uppercase tracking-wide text-[color:var(--text-muted)]">
              Confirm password
            </label>
            <input
              type={showPassword ? 'text' : 'password'}
              placeholder="Re-enter password"
              value={confirm}
              onChange={e => { setConfirm(e.target.value); setError('') }}
              className="ui-input"
              required
              disabled={loading || !token}
              autoComplete="new-password"
            />
          </div>

          <button
            type="submit"
            disabled={!name.trim() || !password || !confirm || loading || !token}
            className="ui-btn ui-btn-primary w-full py-2.5 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {loading ? 'Activating…' : 'Activate account'}
          </button>
        </form>
      )}
    </LoginLayout>
  )
}
