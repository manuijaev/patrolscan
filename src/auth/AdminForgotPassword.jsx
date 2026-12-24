import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import api from '../api/axios'
import LoginLayout from '../components/layout/LoginLayout'

export default function AdminForgotPassword() {
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [loading, setLoading] = useState(false)
  const [submitted, setSubmitted] = useState(false)
  const [error, setError] = useState('')

  async function handleSubmit(e) {
    e.preventDefault()
    if (!email || loading) return
    setLoading(true)
    setError('')
    try {
      await api.post('/auth/admin/forgot-password', { email: email.trim().toLowerCase() })
      setSubmitted(true)
    } catch (err) {
      // Treat all errors the same — don't reveal whether the email exists
      setSubmitted(true)
    } finally {
      setLoading(false)
    }
  }

  return (
    <LoginLayout
      role="admin"
      title="Reset password"
      subtitle="Enter your admin email and we'll send a reset link."
    >
      {submitted ? (
        <div className="space-y-5">
          <div className="border border-[color:var(--border)] bg-[color:var(--success-soft)] px-4 py-4 text-sm text-[color:var(--text)]">
            <p className="font-semibold mb-1">Check your inbox</p>
            <p className="text-[color:var(--text-muted)]">
              If <span className="font-medium text-[color:var(--text)]">{email}</span> is
              registered, a reset link has been sent. It expires in 1 hour.
            </p>
          </div>
          <button
            type="button"
            onClick={() => navigate('/admin-login')}
            className="ui-btn ui-btn-secondary w-full"
          >
            Back to sign in
          </button>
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
              Email
            </label>
            <input
              type="email"
              placeholder="admin@patrolscan.com"
              value={email}
              onChange={e => { setEmail(e.target.value); setError('') }}
              className="ui-input"
              required
              autoFocus
              disabled={loading}
              autoComplete="email"
            />
          </div>

          <button
            type="submit"
            disabled={!email || loading}
            className="ui-btn ui-btn-primary w-full py-2.5 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {loading ? 'Sending…' : 'Send reset link'}
          </button>

          <button
            type="button"
            onClick={() => navigate('/admin-login')}
            className="ui-btn ui-btn-secondary w-full"
          >
            Back to sign in
          </button>
        </form>
      )}
    </LoginLayout>
  )
}
