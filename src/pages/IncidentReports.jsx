import { useMemo, useState } from 'react'
import { useLocation } from 'react-router-dom'
import Incidents from './Incidents'
import Reports from './Reports'
import PageHeader from '../components/ui/PageHeader'

const VIEWS = [
  {
    key: 'reports',
    label: 'Reporting',
    description: 'Document all guard scans, filter by date, and export CSV summaries.',
  },
  {
    key: 'incidents',
    label: 'Incidents',
    description: 'Review guard-submitted incidents, their notes, and captured photos.',
  },
]

export default function IncidentReports() {
  const location = useLocation()
  // If navigated here with ?view=incidents (e.g. from notification bell), start on incidents tab
  const initialView = new URLSearchParams(location.search).get('view') === 'incidents'
    ? 'incidents'
    : 'reports'
  const [activeView, setActiveView] = useState(initialView)
  const activeDetails = useMemo(() => VIEWS.find(view => view.key === activeView) || VIEWS[0], [activeView])

  return (
    <div className="space-y-5">
      <PageHeader
        title="Reports"
        subtitle="Review patrol evidence and incident records."
      />

      <div className="flex flex-wrap gap-2">
        {VIEWS.map(view => {
          const isActive = activeView === view.key
          return (
            <button
              key={view.key}
              type="button"
              onClick={() => setActiveView(view.key)}
              className={`border px-3 py-2 text-sm font-semibold ${
                isActive
                  ? 'border-transparent bg-[color:var(--accent)] text-white'
                  : 'border-[color:var(--border)] bg-[color:var(--panel)] text-[color:var(--text)]'
              }`}
            >
              {view.label}
            </button>
          )
        })}
      </div>

      <div className="ui-panel px-4 py-3 text-sm text-[color:var(--text-muted)]">
        <p className="font-semibold text-[color:var(--text)]">{activeDetails.label}</p>
        <p className="mt-1 text-sm">{activeDetails.description}</p>
      </div>

      <div className={activeView === 'reports' ? 'block' : 'hidden'}>
        <Reports showHeading={false} />
      </div>
      <div className={activeView === 'incidents' ? 'block' : 'hidden'}>
        <Incidents showHeading={false} />
      </div>
    </div>
  )
}
