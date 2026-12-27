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
      setTimeout(() => navigate('/guard'), 500)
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
          
          {/* Visual PIN dots - tappable to focus input */}
          <div 
            className="pin-dots cursor-pointer"
            onClick={() => {
              if (!guardProfile && !loading && !success) {
                document.getElementById('pin-input')?.focus()
              }
            }}
          >
            {[0, 1, 2, 3].map((i) => (
              <div
                key={i}
                className={`pin-dot ${pin.length > i ? 'is-filled' : ''}`}
              >
                {pin.length > i ? '•' : ''}
              </div>
            ))}
          </div>

          {/* Hidden native input for keyboard */}
          {!guardProfile && (
            <input
              id="pin-input"
              type="text"
              inputMode="numeric"
              pattern="[0-9]*"
              maxLength={4}
              value={pin}
              onChange={(e) => {
                const value = e.target.value.replace(/\D/g, '').slice(0, 4)
                setPin(value)
                setError('')
                setGuardProfile(null)
              }}
              onKeyDown={(e) => {
                if (e.key === 'Backspace' && pin.length > 0) {
                  setPin(pin.slice(0, -1))
                  setError('')
                  setGuardProfile(null)
                }
              }}
              className="sr-only"
              style={{ 
                position: 'absolute',
                left: '-9999px',
                width: '1px',
                height: '1px'
              }}
              autoFocus
              autoComplete="off"
              disabled={loading || success}
              aria-label="Enter PIN"
            />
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
