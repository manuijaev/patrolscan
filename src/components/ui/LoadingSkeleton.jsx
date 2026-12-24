function Bone({ className = '' }) {
  return <div className={`ps-skeleton ${className}`} />
}

function ListRows({ count = 5 }) {
  return (
    <div className="space-y-3">
      {Array.from({ length: count }).map((_, index) => (
        <div key={index} className="rounded border border-[color:var(--border)] bg-[color:var(--panel)] p-4">
          <Bone className="h-4 w-1/3" />
          <Bone className="mt-3 h-3 w-2/3" />
        </div>
      ))}
    </div>
  )
}

export default function LoadingSkeleton({ variant = 'dashboard' }) {
  if (variant === 'list') {
    return (
      <div className="space-y-5" aria-busy="true" aria-live="polite">
        <div>
          <Bone className="h-7 w-48" />
          <Bone className="mt-2 h-4 w-72 max-w-full" />
        </div>
        <ListRows />
      </div>
    )
  }

  if (variant === 'form') {
    return (
      <div className="space-y-5" aria-busy="true" aria-live="polite">
        <div>
          <Bone className="h-7 w-40" />
          <Bone className="mt-2 h-4 w-64 max-w-full" />
        </div>
        <div className="rounded border border-[color:var(--border)] bg-[color:var(--panel)] p-6 space-y-4">
          <Bone className="h-4 w-28" />
          <Bone className="h-11 w-full" />
          <Bone className="h-4 w-24" />
          <Bone className="h-11 w-full" />
          <Bone className="h-10 w-36" />
        </div>
      </div>
    )
  }

  if (variant === 'scanner') {
    return (
      <div className="min-h-screen bg-[color:var(--bg)] p-4" aria-busy="true" aria-live="polite">
        <div className="mx-auto max-w-6xl space-y-4">
          <div className="flex items-center justify-between">
            <Bone className="h-8 w-36" />
            <Bone className="h-8 w-24" />
          </div>
          <Bone className="h-[320px] w-full rounded" />
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <Bone className="h-10" />
            <Bone className="h-10" />
            <Bone className="h-10" />
            <Bone className="h-10" />
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-5" aria-busy="true" aria-live="polite">
      <div className="flex items-start justify-between gap-3">
        <div>
          <Bone className="h-7 w-52" />
          <Bone className="mt-2 h-4 w-80 max-w-full" />
        </div>
        <Bone className="h-9 w-24" />
      </div>

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <Bone className="h-24 rounded" />
        <Bone className="h-24 rounded" />
        <Bone className="h-24 rounded" />
        <Bone className="h-24 rounded" />
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[1.4fr_0.8fr]">
        <div className="rounded border border-[color:var(--border)] bg-[color:var(--panel)] p-4 space-y-3">
          <Bone className="h-4 w-36" />
          <Bone className="h-16 w-full" />
          <Bone className="h-16 w-full" />
          <Bone className="h-16 w-full" />
        </div>
        <div className="space-y-4">
          <div className="rounded border border-[color:var(--border)] bg-[color:var(--panel)] p-4 space-y-3">
            <Bone className="h-4 w-28" />
            <Bone className="h-12 w-full" />
            <Bone className="h-12 w-full" />
          </div>
          <div className="rounded border border-[color:var(--border)] bg-[color:var(--panel)] p-4 space-y-3">
            <Bone className="h-4 w-24" />
            <Bone className="h-12 w-full" />
          </div>
        </div>
      </div>
    </div>
  )
}

export function TableSkeleton({ rows = 6 }) {
  return (
    <div className="space-y-2 p-4" aria-busy="true" aria-live="polite">
      {Array.from({ length: rows }).map((_, index) => (
        <Bone key={index} className="h-11 w-full" />
      ))}
    </div>
  )
}
