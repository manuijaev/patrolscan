import { useState, useEffect } from 'react'
import api from '../api/axios'
import { useNavigate } from 'react-router-dom'
import { saveAuth } from './authStore'
import LoginLayout from '../components/layout/LoginLayout'

export default function AdminLogin() {
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [showPassword, setShowPassword] = useState(false)
  const [rememberMe, setRememberMe] = useState(false)
  const [error, setError] = useState('')
  const [isSuccess, setIsSuccess] = useState(false)

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Enter' && email && password && !loading) {
        handleSubmit(e)
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [email, password, loading])

  async function handleSubmit(e) {
    e?.preventDefault()
    if (loading || isSuccess) return

    setError('')
    setIsSuccess(false)
    setLoading(true)

    try {
      const normalizedEmail = email.trim().toLowerCase()
      console.log('Attempting login with:', normalizedEmail)
      
      const res = await api.post('/auth/admin/login', { email: normalizedEmail, password })
      
      console.log('Login response:', res.data)
      console.log('Has token?', !!res.data.token)
      console.log('Has user?', !!res.data.user)
      
      if (!res.data.user) {
        console.error('ERROR: Response has no user object!')
        setError('Server error: Invalid response format')
        setPassword('')
        setLoading(false)
        return
      }
      
      // Save complete user object from backend
      saveAuth(res.data.token, res.data.user, rememberMe)
      
      setError('') // Clear any lingering errors
      setIsSuccess(true)
      const nextRoute = res.data.user.role === 'supervisor' ? '/supervisor-dashboard' : '/dashboard'
      console.log('Redirecting to:', nextRoute)
      setTimeout(() => navigate(nextRoute), 400)
    } catch (err) {
      console.error('Login error:', err)
      console.error('Response data:', err.response?.data)
      console.error('Status:', err.response?.status)
      setIsSuccess(false)
      setError(err.response?.data?.message || 'Invalid email or password')
      setPassword('')
    } finally {
      setLoading(false)
    }
  }

  return (
    <LoginLayout
      role="admin"
      title="Admin sign in"
      subtitle="Use an administrator or supervisor account to open the command center."
      footer={
        <div className="flex flex-col items-center gap-3">
          <button
            type="button"
            onClick={() => navigate('/forgot-password')}
            className="text-sm font-medium text-[color:var(--accent)] hover:text-[color:var(--accent-strong)]"
          >
            Forgot password?
          </button>
          <button
            type="button"
            onClick={() => navigate('/admin-register')}
            className="text-sm font-medium text-[color:var(--text-muted)] hover:text-[color:var(--text)]"
          >
            Create an admin account
          </button>
        </div>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && !isSuccess && (
          <div className="login-alert border border-[color:var(--danger)] bg-[color:var(--danger-soft)] px-3 py-2.5 text-sm text-[color:var(--danger)]">
            {error}
          </div>
        )}

        {isSuccess && (
          <div className="login-alert border border-[color:var(--border)] bg-[color:var(--success-soft)] px-3 py-2.5 text-sm text-[color:var(--text)]">
            Signed in. Opening the console...
          </div>
        )}

        <div className="space-y-1.5">
          <label className="text-xs font-medium uppercase tracking-wide text-[color:var(--text-muted)]">
            Email
          </label>
          <div>
            <input
              type="email"
              placeholder="admin@patrolscan.com"
              value={email}
              onChange={e => { setEmail(e.target.value); setError('') }}
              className="ui-input"
              required
              disabled={loading || isSuccess}
              autoComplete="email"
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-medium uppercase tracking-wide text-[color:var(--text-muted)]">
            Password
          </label>
          <div className="flex gap-2">
            <input
              type={showPassword ? 'text' : 'password'}
              placeholder="Enter your password"
              value={password}
              onChange={e => { setPassword(e.target.value); setError('') }}
              className="ui-input"
              required
              disabled={loading || isSuccess}
              autoComplete="current-password"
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
          disabled={loading || isSuccess || !email || !password}
          className="ui-btn ui-btn-primary w-full py-2.5 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {loading ? (
            <>
              Signing in...
            </>
          ) : isSuccess ? (
            'Signed in'
          ) : (
            'Sign in'
          )}
        </button>
      </form>
    </LoginLayout>
  )
}
