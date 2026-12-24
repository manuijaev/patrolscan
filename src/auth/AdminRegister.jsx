import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import api from '../api/axios'
import { saveAuth } from './authStore'
import LoginLayout from '../components/layout/LoginLayout'

export default function AdminRegister() {
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [registrationKey, setRegistrationKey] = useState('')
  const [rememberMe, setRememberMe] = useState(true)
  const [loading, setLoading] = useState(false)
  const [showPassword, setShowPassword] = useState(false)
  const [showConfirmPassword, setShowConfirmPassword] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState(false)

  async function handleSubmit(e) {
    e?.preventDefault()
    if (loading) return

    if (password.length < 8) {
      setError('Password must be at least 8 characters long')
      return
    }

    if (password !== confirmPassword) {
      setError('Passwords do not match')
      return
    }

    setError('')
    setLoading(true)

    try {
      const payload = {
        email: email.trim().toLowerCase(),
        password,
      }

      if (registrationKey.trim()) {
        payload.registrationKey = registrationKey.trim()
      }

      const res = await api.post('/auth/admin/register', payload)
      const userRole = res.data.role || 'admin'
      saveAuth(res.data.token, { role: userRole }, rememberMe)
      setSuccess(true)
      const nextRoute = userRole === 'supervisor' ? '/supervisor-dashboard' : '/dashboard'
      setTimeout(() => navigate(nextRoute), 500)
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to register admin')
    } finally {
      setLoading(false)
    }
  }

  return (
    <LoginLayout
      role="admin"
      title="Create admin account"
      subtitle="Register an administrator for the operations console."
      footer={
        <button
          type="button"
          onClick={() => navigate('/admin-login')}
          className="text-sm font-medium text-[color:var(--accent)] hover:text-[color:var(--accent-strong)]"
        >
          Back to admin sign in
        </button>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="login-alert border border-[color:var(--danger)] bg-[color:var(--danger-soft)] px-3 py-2.5 text-sm text-[color:var(--danger)]">
            {error}
          </div>
        )}

        {success && (
          <div className="login-alert border border-[color:var(--border)] bg-[color:var(--success-soft)] px-3 py-2.5 text-sm text-[color:var(--text)]">
            Account created. Opening the console...
          </div>
        )}

        <div className="space-y-1.5">
          <label className="text-xs font-medium uppercase tracking-wide text-[color:var(--text-muted)]">Email</label>
          <div>
            <input
              type="email"
              placeholder="admin@patrolscan.com"
              value={email}
              onChange={e => { setEmail(e.target.value); setError('') }}
              className="ui-input"
              required
              disabled={loading || success}
              autoComplete="email"
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-medium uppercase tracking-wide text-[color:var(--text-muted)]">Password</label>
          <div className="flex gap-2">
            <input
              type={showPassword ? 'text' : 'password'}
              placeholder="At least 8 characters"
              value={password}
              onChange={e => { setPassword(e.target.value); setError('') }}
              className="ui-input"
              required
              disabled={loading || success}
              autoComplete="new-password"
            />
            <button
              type="button"
              onClick={() => setShowPassword(prev => !prev)}
              className="ui-btn ui-btn-secondary shrink-0"
              aria-label={showPassword ? 'Hide password' : 'Show password'}
            >
              {showPassword ? 'Hide' : 'Show'}
            </button>
          </div>
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-medium uppercase tracking-wide text-[color:var(--text-muted)]">Confirm password</label>
          <div className="flex gap-2">
            <input
              type={showConfirmPassword ? 'text' : 'password'}
              placeholder="Re-enter password"
              value={confirmPassword}
              onChange={e => { setConfirmPassword(e.target.value); setError('') }}
              className="ui-input"
              required
              disabled={loading || success}
              autoComplete="new-password"
            />
            <button
              type="button"
              onClick={() => setShowConfirmPassword(prev => !prev)}
              className="ui-btn ui-btn-secondary shrink-0"
              aria-label={showConfirmPassword ? 'Hide password' : 'Show password'}
            >
              {showConfirmPassword ? 'Hide' : 'Show'}
            </button>
          </div>
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-medium uppercase tracking-wide text-[color:var(--text-muted)]">
            Registration key (optional)
          </label>
          <div>
            <input
              type="text"
              placeholder="Required after the first admin"
              value={registrationKey}
              onChange={e => { setRegistrationKey(e.target.value); setError('') }}
              className="ui-input"
              disabled={loading || success}
              autoComplete="off"
            />
          </div>
        </div>

        <label className="flex items-center gap-2 cursor-pointer">
          <input
            type="checkbox"
            checked={rememberMe}
            onChange={e => setRememberMe(e.target.checked)}
            className="h-4 w-4 rounded border-[color:var(--border)]"
          />
          <span className="text-sm text-[color:var(--text-muted)]">Keep me signed in</span>
        </label>

        <button
          type="submit"
          disabled={loading || success || !email || !password || !confirmPassword}
          className="ui-btn ui-btn-primary w-full py-2.5 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {loading ? (
            <>
              Creating account...
            </>
          ) : success ? (
            'Account created'
          ) : (
            'Create account'
          )}
        </button>
      </form>
    </LoginLayout>
  )
}
