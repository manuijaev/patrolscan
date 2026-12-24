import { useState, useEffect } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import api from '../api/axios'
import LoginLayout from '../components/layout/LoginLayout'

function getToken() {
  // Primary: React Router's parsed search params
  // Fallback: parse window.location.search directly in case the router
  // hasn't resolved the query string yet (e.g. after a hard reload from email)
  try {
    const sp = new URLSearchParams(window.location.search)
    return sp.get('token') || ''
  } catch {
    return ''
  }
}

export default function AdminResetPassword() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()

  // Read token from both sources — whichever is populated first wins
  const tokenFromRouter = searchParams.get('token') || ''
  const tokenFromWindow = getToken()
  const token = tokenFromRouter || tokenFromWindow

  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [success, setSuccess] = useState(false)
  const [error, setError] = useState('')

  // If still no token after mount, show the error
  useEffect(() => {
    if (!token) {
      setError('No reset token found. Please use the link from your email, or request a new one.')
    }
  }, [token])

  async function handleSubmit(e) {
    e.preventDefault()
    if (!token || loading) return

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
      await api.post('/auth/admin/reset-password', { token, password })
      setSuccess(true)
      setTimeout(() => navigate('/admin-login'), 2500)
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to reset password. The link may have expired.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <LoginLayout
      role="admin"
      title="Choose a new password"
      subtitle="Enter a new password for your admin account."
    >
      {success ? (
        <div className="space-y-5">
          <div className="border border-[color:var(--border)] bg-[color:var(--success-soft)] px-4 py-4 text-sm text-[color:var(--text)]">
            <p className="font-semibold mb-1">Password updated</p>
            <p className="text-[color:var(--text-muted)]">
              Redirecting you to sign in…
            </p>
          </div>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-5">
          {error && (
            <div className="login-alert border border-[color:var(--danger)] bg-[color:var(--danger-soft)] px-3 py-2.5 text-sm text-[color:var(--danger)]">
              {error}
              <div className="mt-2">
                <button
                  type="button"
                  onClick={() => navigate('/forgot-password')}
                  className="underline font-medium"
                >
                  Request a new link
                </button>
              </div>
            </div>
          )}

          {/* Show token for debug visibility in dev */}
          {token && (
            <p className="text-xs text-[color:var(--text-muted)] break-all">
              Token: <span className="font-mono">{token.slice(0, 12)}…</span>
            </p>
          )}

          <div className="space-y-1.5">
            <label className="text-xs font-medium uppercase tracking-wide text-[color:var(--text-muted)]">
              New password
            </label>
            <div className="flex gap-2">
              <input
                type={showPassword ? 'text' : 'password'}
                placeholder="At least 8 characters"
                value={password}
                onChange={e => { setPassword(e.target.value); setError('') }}
                className="ui-input"
                required
                autoFocus
                disabled={loading || !token}
                autoComplete="new-password"
              />
              <button
                type="button"
                onClick={() => setShowPassword(p => !p)}
                className="ui-btn ui-btn-secondary shrink-0"
                aria-label={showPassword ? 'Hide password' : 'Show password'}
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
            disabled={!password || !confirm || loading || !token}
            className="ui-btn ui-btn-primary w-full py-2.5 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {loading ? 'Saving…' : 'Set new password'}
          </button>
        </form>
      )}
    </LoginLayout>
  )
}
