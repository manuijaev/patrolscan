import { useState, useEffect, useCallback } from 'react'
import api from '../api/axios'
import { useNavigate } from 'react-router-dom'
import { saveAuth } from './authStore'
import LoginLayout from '../components/layout/LoginLayout'

export default function GuardLogin() {
  const navigate = useNavigate()
  const [pin, setPin] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState(false)
  const [guardProfile, setGuardProfile] = useState(null) // { guardId, guardName }

  // Verify PIN and show guard profile
  const verifyPin = useCallback(async () => {
    if (pin.length !== 4) return

    setLoading(true)
    setError('')

    try {
      const res = await api.post('/auth/guard/verify-pin', { pin })
      setGuardProfile({ guardId: res.data.guardId, guardName: res.data.guardName })
      setLoading(false)
    } catch (err) {
      setError(err.response?.data?.message || 'Invalid PIN')
      setPin('')
      setGuardProfile(null)
      setLoading(false)
    }
  }, [pin])

  // Complete login after guard confirms
  const submitLogin = useCallback(async () => {
    if (!guardProfile) return

    setLoading(true)
    setError('')

    try {
      const res = await api.post('/auth/guard/login', { pin })
      setSuccess(true)
      saveAuth(res.data.token, { role: 'guard', name: res.data.guardName })
      setTimeout(() => navigate('/guard-dashboard'), 500)
    } catch (err) {
      setError(err.response?.data?.message || 'Login failed')
      setPin('')
      setGuardProfile(null)
    } finally {
      setLoading(false)
    }
  }, [guardProfile, pin, navigate])

  // Auto-verify when 4 digits entered
  useEffect(() => {
    if (pin.length === 4 && !guardProfile && !loading) {
      verifyPin()
    }
  }, [pin, guardProfile, loading, verifyPin])

  const handleKeyDown = useCallback((e) => {
    if (e.key === 'Backspace' && pin.length > 0) {
      setPin(pin.slice(0, -1))
      setError('')
      setGuardProfile(null)
    }
  }, [pin])

  useEffect(() => {
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [handleKeyDown])

  function appendDigit(digit) {
    if (loading || success || pin.length >= 4 || guardProfile) return
    setPin(prev => `${prev}${digit}`.slice(0, 4))
    setError('')
  }

  function clearPin() {
    if (loading || success) return
    setPin('')
    setError('')
    setGuardProfile(null)
  }

  return (
    <LoginLayout
      role="guard"
      title="Guard sign in"
      subtitle="Enter your 4-digit PIN to access the patrol scanner."
    >
      <form className="space-y-5" onSubmit={e => { e.preventDefault(); guardProfile ? submitLogin() : verifyPin() }}>
        {error && (
          <div className="login-alert border border-[color:var(--danger)] bg-[color:var(--danger-soft)] px-3 py-2.5 text-sm text-[color:var(--danger)]">
            {error}
          </div>
        )}

        {success && (
          <div className="login-alert border border-[color:var(--border)] bg-[color:var(--success-soft)] px-3 py-2.5 text-sm text-[color:var(--text)]">
            Access granted. Opening dashboard...
          </div>
        )}

        {/* Show guard profile after PIN verification */}
        {guardProfile && !success && (
          <div className="border border-[color:var(--border)] bg-[color:var(--panel)] rounded-lg p-4">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-full bg-[color:var(--accent)] text-white flex items-center justify-center text-lg font-semibold">
                {guardProfile.guardName.charAt(0).toUpperCase()}
              </div>
              <div>
                <p className="text-sm font-semibold text-[color:var(--text)]">Welcome back</p>
                <p className="text-base font-semibold text-[color:var(--text)]">{guardProfile.guardName}</p>
              </div>
            </div>
          </div>
        )}

        <div className="space-y-3">
          <label className="text-xs font-medium uppercase tracking-wide text-[color:var(--text-muted)]">
            {guardProfile ? 'Confirm to continue' : 'Enter your 4-digit PIN'}
          </label>
          <div className="pin-dots">
            {[0, 1, 2, 3].map((i) => (
              <div
                key={i}
                className={`pin-dot ${pin.length > i ? 'is-filled' : ''}`}
              >
                {pin.length > i ? '•' : ''}
              </div>
            ))}
          </div>

          {!guardProfile && (
            <div className="pin-pad">
              {['1', '2', '3', '4', '5', '6', '7', '8', '9', 'C', '0', '⌫'].map((key) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => {
                    if (key === 'C') clearPin()
                    else if (key === '⌫') setPin(prev => prev.slice(0, -1))
                    else appendDigit(key)
                  }}
                  className="pin-key"
                  disabled={loading || success}
                  aria-label={key === 'C' ? 'Clear PIN' : key === '⌫' ? 'Delete last digit' : `Digit ${key}`}
                >
                  {key}
                </button>
              ))}
            </div>
          )}
        </div>

        {guardProfile && (
          <div className="flex gap-3">
            <button
              type="button"
              onClick={clearPin}
              disabled={loading || success}
              className="flex-1 py-2.5 rounded border border-[color:var(--border)] hover:bg-[color:var(--bg-muted)] transition disabled:opacity-50"
            >
              Not you?
            </button>
            <button
              type="submit"
              disabled={loading || success}
              className="flex-1 ui-btn ui-btn-primary py-2.5 disabled:opacity-50"
            >
              {loading ? 'Starting...' : success ? 'Access granted' : 'Start patrol'}
            </button>
          </div>
        )}
      </form>
    </LoginLayout>
  )
}
