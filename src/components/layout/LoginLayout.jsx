import { useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import ThemeToggle from '../ui/ThemeToggle'
import { applyTheme } from '../../utils/theme'

const ADMIN_CAPABILITIES = [
  { label: 'Live command center', hint: 'Real-time scan feed across all sites' },
  { label: 'Guard management', hint: 'Assign patrols and monitor compliance' },
  { label: 'Incident & SOS alerts', hint: 'Respond to field alerts immediately' },
]

const GUARD_CAPABILITIES = [
  { label: 'QR and GPS proof', hint: 'Checkpoint presence verified on every scan' },
  { label: 'Instant SOS', hint: 'Raise an alert from the field in one tap' },
  { label: 'Offline ready', hint: 'Scans queue and sync when back online' },
]

export default function LoginLayout({
  title,
  subtitle,
  children,
  footer,
  role = 'admin',
}) {
  const navigate = useNavigate()

  useEffect(() => {
    applyTheme()
  }, [])

  const capabilities = role === 'guard' ? GUARD_CAPABILITIES : ADMIN_CAPABILITIES

  const asideHeading =
    role === 'guard'
      ? 'Field scanner access'
      : 'Patrol control'

  const asideBody =
    role === 'guard'
      ? 'Scan checkpoint QR codes with GPS proof. Every scan is logged and timestamped on the server.'
      : 'Guards confirm checkpoint presence with QR and GPS. Supervisors review scans, incidents, and alerts from one console.'

  const crossLinkLabel =
    role === 'guard' ? 'Admin / Supervisor sign in →' : 'Guard sign in →'

  const crossLinkPath = role === 'guard' ? '/admin-login' : '/guard-login'

  return (
    <div className="login-shell">
      <div className="login-frame">

        {/* ── Left aside (desktop only) ───────────────────────── */}
        <aside className="login-aside">
          <div>
            <div className="flex items-center gap-3">
              <img src="/patrolscanimg.png" alt="PatrolScan" className="brand-logo-dark" />
              <div>
                <p className="text-sm font-semibold">PatrolScan</p>
                <p className="text-xs text-[#a3a3a3]">Security operations</p>
              </div>
            </div>

            <p className="login-kicker mt-14">{asideHeading}</p>
            <h2 className="mt-3 max-w-md text-[2rem] font-semibold leading-tight">
              {role === 'guard'
                ? 'Open the field scanner.'
                : 'Sign in to manage patrols and evidence.'}
            </h2>
            <p className="mt-4 max-w-md text-sm leading-6 text-[#a3a3a3]">
              {asideBody}
            </p>
          </div>

          <div>
            {capabilities.map(({ label, hint }) => (
              <div key={label} className="login-capability">
                <p className="text-sm font-semibold">{label}</p>
                <p className="mt-0.5 text-xs text-[#a3a3a3]">{hint}</p>
              </div>
            ))}
            <div className="login-status-row">
              <span className="login-status-dot" />
              System ready
            </div>
          </div>
        </aside>

        {/* ── Right main ──────────────────────────────────────── */}
        <main className="login-main">

          {/* Top bar */}
          <div className="login-main-bar">
            <div className="flex items-center gap-2 lg:hidden">
              <img src="/patrolscanimg.png" alt="PatrolScan" className="brand-logo" />
              <div>
                <p className="text-sm font-semibold">PatrolScan</p>
                <p className="text-xs text-[color:var(--text-muted)]">
                  {role === 'guard' ? 'Guard access' : 'Admin access'}
                </p>
              </div>
            </div>
            <div className="ml-auto">
              <ThemeToggle />
            </div>
          </div>

          {/* Card */}
          <div className="login-panel">
            <div className="mb-6">
              <h1 className="text-[1.65rem] font-semibold">{title}</h1>
              {subtitle && (
                <p className="mt-2 text-sm leading-6 text-[color:var(--text-muted)]">
                  {subtitle}
                </p>
              )}
            </div>

            <div className="space-y-5">{children}</div>

            {footer && (
              <div className="mt-6 border-t border-[color:var(--border)] pt-5 text-center text-sm">
                {footer}
              </div>
            )}
          </div>

          {/* Cross-link to the other portal */}
          <div className="mt-6">
            <button
              type="button"
              onClick={() => navigate(crossLinkPath)}
              className="w-full flex items-center justify-center gap-2 px-6 py-3 rounded-xl border-2 border-[color:var(--border)] hover:border-[color:var(--accent)] hover:bg-[color:var(--accent-soft)] transition-all font-medium text-[color:var(--text)] hover:text-[color:var(--accent)] group"
            >
              <svg className="w-5 h-5 transition-transform group-hover:-translate-x-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7h12m0 0l-4-4m4 4l-4 4m0 6H4m0 0l4 4m-4-4l4-4" />
              </svg>
              <span>{crossLinkLabel}</span>
            </button>
          </div>

          <p className="login-legal mt-4">Authorized personnel only</p>
        </main>

      </div>
    </div>
  )
}
