import { useState, useEffect, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import api from '../api/axios'
import LoginLayout from '../components/layout/LoginLayout'

export default function GuardResetPin() {
  const navigate = useNavigate()
  const [step, setStep] = useState('credentials') // 'credentials' | 'pin' | 'done'
  const [guardName, setGuardName] = useState('')
  const [token, setToken] = useState('')
  const [pin, setPin] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  // Validate token + guard name before entering new PIN
  async function handleCredentials(e) {
    e.preventDefault()
    if (!guardName || token.length !== 6 || loading) return
    setLoading(true)
    setError('')
    // We don't have a "verify token" endpoint — we just move to the PIN step
    // The backend will reject bad tokens at the final step
    setStep('pin')
    setLoading(false)
  }

  // ── PIN pad logic ──────────────────────────────────────────────────────────
  const handleKeyDown = useCallback((e) => {
    if (step !== 'pin') return
    if (e.key === 'Backspace' && pin.length > 0) {
      setPin(p => p.slice(0, -1))
      setError('')
    }
  }, [step, pin])

  useEffect(() => {
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [handleKeyDown])

  useEffect(() => {
    if (pin.length === 4 && step === 'pin' && !loading) {
      submitReset()
    }
  }, [pin, step, loading])

  function appendDigit(digit) {
    if (loading || pin.length >= 4) return
    setPin(p => `${p}${digit}`.slice(0, 4))
    setError('')
  }

  async function submitReset() {
    if (loading) return
    setLoading(true)
    setError('')
    try {
      await api.post('/auth/guard/reset-pin', {
        guardName: guardName.trim(),
        token: token.trim(),
        newPin: pin,
      })
      setStep('done')
    } catch (err) {
      setError(err.response?.data?.message || 'Invalid token or PIN. Please try again.')
      setPin('')
    } finally {
      setLoading(false)
    }
  }

  return (
    <LoginLayout
      role="guard"
      title="Reset your PIN"
      subtitle={
        step === 'pin'
          ? `Enter a new 4-digit PIN for ${guardName}.`
          : 'Enter your full name and the reset token from your supervisor.'
      }
    >
      {/* ── Step 1: username + token ── */}
      {step === 'credentials' && (
        <form onSubmit={handleCredentials} className="space-y-5">
          {/* Important Notice */}
          <div className="border border-[color:var(--border)] bg-[color:var(--bg-muted)] rounded-lg p-4">
            <p className="text-sm font-semibold text-[color:var(--text)] mb-2">
              ⚠️ Before resetting your PIN
            </p>
            <ul className="text-sm text-[color:var(--text-muted)] space-y-1 list-disc list-inside">
              <li>Contact your supervisor immediately</li>
              <li>Your supervisor can check your login PIN for you</li>
              <li>PIN reset should only be used if PIN is forgotten</li>
            </ul>
          </div>

          {error && (
            <div className="login-alert border border-[color:var(--danger)] bg-[color:var(--danger-soft)] px-3 py-2.5 text-sm text-[color:var(--danger)]">
              {error}
            </div>
          )}

          <div className="space-y-1.5">
            <label className="text-xs font-medium uppercase tracking-wide text-[color:var(--text-muted)]">
              Your Full Name
            </label>
            <input
              type="text"
              placeholder="As it appears on your profile"
              value={guardName}
              onChange={e => { setGuardName(e.target.value); setError('') }}
              className="ui-input"
              autoFocus
              autoComplete="off"
              disabled={loading}
            />
            <p className="text-xs text-[color:var(--text-muted)]">
              Enter your name exactly as your supervisor created it
            </p>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium uppercase tracking-wide text-[color:var(--text-muted)]">
              Reset token (6 digits)
            </label>
            <input
              type="text"
              inputMode="numeric"
              placeholder="000000"
              maxLength={6}
              value={token}
              onChange={e => { setToken(e.target.value.replace(/\D/g, '').slice(0, 6)); setError('') }}
              className="ui-input tracking-widest font-mono text-lg"
              autoComplete="off"
              disabled={loading}
            />
            <p className="text-xs text-[color:var(--text-muted)]">
              Your supervisor generates this token from the admin panel
            </p>
          </div>

          <button
            type="submit"
            disabled={!guardName || token.length !== 6 || loading}
            className="ui-btn ui-btn-primary w-full py-2.5 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            Continue
          </button>

          <button
            type="button"
            onClick={() => navigate('/guard-login')}
            className="ui-btn ui-btn-secondary w-full"
          >
            Back to sign in
          </button>
        </form>
      )}

      {/* ── Step 2: new PIN pad ── */}
      {step === 'pin' && (
        <div className="space-y-5">
          {error && (
            <div className="login-alert border border-[color:var(--danger)] bg-[color:var(--danger-soft)] px-3 py-2.5 text-sm text-[color:var(--danger)]">
              {error}
            </div>
          )}

          <div className="space-y-3">
            <label className="text-xs font-medium uppercase tracking-wide text-[color:var(--text-muted)]">
              New 4-digit PIN
            </label>

            <div className="pin-dots">
              {[0, 1, 2, 3].map(i => (
                <div key={i} className={`pin-dot ${pin.length > i ? 'is-filled' : ''}`}>
                  {pin.length > i ? '•' : ''}
                </div>
              ))}
            </div>

            <div className="pin-pad">
              {['1','2','3','4','5','6','7','8','9','C','0','⌫'].map(key => (
                <button
                  key={key}
                  type="button"
                  onClick={() => {
                    if (key === 'C') { setPin(''); setError('') }
                    else if (key === '⌫') { setPin(p => p.slice(0, -1)); setError('') }
                    else appendDigit(key)
                  }}
                  className="pin-key"
                  disabled={loading}
                  aria-label={key === 'C' ? 'Clear' : key === '⌫' ? 'Delete' : `Digit ${key}`}
                >
                  {key}
                </button>
              ))}
            </div>
          </div>

          {loading && (
            <p className="text-center text-sm text-[color:var(--text-muted)]">Saving…</p>
          )}

          <button
            type="button"
            onClick={() => { setStep('credentials'); setPin(''); setError('') }}
            className="ui-btn ui-btn-secondary w-full"
          >
            Back
          </button>
        </div>
      )}

      {/* ── Step 3: done ── */}
      {step === 'done' && (
        <div className="space-y-5">
          <div className="border border-[color:var(--border)] bg-[color:var(--success-soft)] px-4 py-4 text-sm text-[color:var(--text)]">
            <p className="font-semibold mb-1">PIN updated</p>
            <p className="text-[color:var(--text-muted)]">
              Your new PIN is set. You can now sign in with it.
            </p>
          </div>
          <button
            type="button"
            onClick={() => navigate('/guard-login')}
            className="ui-btn ui-btn-primary w-full py-2.5"
          >
            Go to sign in
          </button>
        </div>
      )}
    </LoginLayout>
  )
}
