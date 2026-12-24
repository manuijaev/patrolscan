const TONES = {
  success: 'border-[color:var(--border)] bg-[color:var(--success-soft)] text-[color:var(--text)]',
  warning: 'border-[color:var(--border)] bg-[color:var(--warning-soft)] text-[color:var(--text-muted)]',
  danger: 'border-[color:var(--danger)] bg-[color:var(--danger-soft)] text-[color:var(--danger)]',
  info: 'border-[color:var(--border)] bg-[color:var(--bg-muted)] text-[color:var(--text)]',
  neutral: 'border-[color:var(--border)] bg-[color:var(--bg-muted)] text-[color:var(--text-muted)]',
}

const LABEL_TONES = {
  passed: 'success',
  complete: 'success',
  online: 'success',
  failed: 'danger',
  alert: 'danger',
  offline: 'warning',
  'in progress': 'info',
  pending: 'neutral',
}

export default function StatusBadge({ children, tone, className = '' }) {
  const label = String(children || '').toLowerCase()
  const resolved = tone || LABEL_TONES[label] || 'neutral'

  return (
    <span
      className={`inline-flex items-center border px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide ${TONES[resolved]} ${className}`.trim()}
    >
      {children}
    </span>
  )
}
