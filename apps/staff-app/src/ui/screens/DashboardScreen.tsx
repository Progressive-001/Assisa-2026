import { useEffect } from 'react'
import RequestTable from '../organisms/RequestTable'
import IdQueue from '../organisms/IdQueue'
import ApprovalQueue from '../organisms/ApprovalQueue'
import ArrowIcon from '../atoms/ArrowIcon'
import { useStore } from '../../app/store'
import { REFRESH_MS } from '../../features/kiosk/desk'
import { chooseFilter, headline, TILES, type Filter } from '../../features/case/caseList'

const greeting = () => {
  const h = new Date().getHours()
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'
}

// The dashboard: what needs this staff member (ID checks, refunds to approve), then what Assisa did on
// her own. Helping a walk-in customer in person is the quiet "Help a customer here" in the sidebar.
export default function DashboardScreen() {
  const { session, requests, go, saving, refresh } = useStore()
  const loading = saving.state === 'loading' && !requests.length
  // While the dashboard is open, forms finished at the kiosk arrive by themselves.
  useEffect(() => {
    void refresh()
    const t = window.setInterval(() => void refresh(), REFRESH_MS)
    return () => window.clearInterval(t)
  }, [refresh])
  const recent = [...requests].sort((a, b) => b.createdAt - a.createdAt).slice(0, 6)
  const list = (filter: Filter) => {
    chooseFilter(filter)
    go({ name: 'requests' })
  }

  return (
    <>
      <header className="top">
        <div>
          <p className="mono">{session?.access === 'manager' ? 'ALL BRANCHES' : session?.branch.toUpperCase()} · CUSTOMER CARE</p>
          <h1>{greeting()}, {session?.name}.</h1>
          <p className="muted" aria-live="polite">{loading ? ' ' : headline(requests)}</p>
        </div>
      </header>

      <IdQueue />
      <ApprovalQueue />

      {/* What Assisa solved, what waits on a person, and how fast. Each opens the list on it. */}
      <section className="tiles" aria-label="Today at a glance">
        {TILES.map((tile) => (
          <button key={tile.label} type="button" className="tile-stat" onClick={() => list(tile.filter)}>
            <span className="mono">{tile.label.toUpperCase()}</span>
            {loading ? <strong className="shimmer shimmer-count" aria-label="Loading" /> : <strong>{tile.value(requests)}</strong>}
            <p>{tile.note}</p>
          </button>
        ))}
      </section>

      <section className="panel">
        <div className="panel-head">
          <h2>Recent activity</h2>
          <button type="button" className="link" onClick={() => list('all')}>All requests <ArrowIcon /></button>
        </div>
        <RequestTable requests={recent} loading={loading} />
      </section>
    </>
  )
}
