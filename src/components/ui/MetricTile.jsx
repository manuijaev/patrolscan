export default function MetricTile({ label, value, hint, tone = 'neutral' }) {
  const valueClass =
    tone === 'danger'
      ? 'text-[color:var(--danger)]'
      : tone === 'warning'
        ? 'text-[color:var(--warning)]'
        : tone === 'success'
          ? 'text-[color:var(--success)]'
          : 'text-[color:var(--text)]'

  return (
    <div className="ui-panel p-4">
      <p className="text-xs font-medium text-[color:var(--text-muted)]">{label}</p>
      <p className={`mt-2 text-3xl font-semibold tabular-nums ${valueClass}`}>{value}</p>
      {hint ? <p className="mt-1 text-xs text-[color:var(--text-muted)]">{hint}</p> : null}
    </div>
  )
}
