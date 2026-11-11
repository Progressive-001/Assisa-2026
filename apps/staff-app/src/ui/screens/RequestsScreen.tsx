import { useEffect, useState } from 'react'
import RequestTable from '../organisms/RequestTable'
import { STATUS } from '../../lib/format'
import { useStore } from '../../app/store'
import { DESK_STAGE, deskStage, REFRESH_MS } from '../../features/kiosk/desk'
import type { AssistedRequest, Status } from '../../types'

type Filter = Status | 'all' | 'id-check'
const FILTERS: Filter[] = ['all', 'id-check', 'draft', 'pending', 'printed', 'failed', 'rejected', 'submitted']
/** "Waiting for ID check": kiosk forms on their way to the desk; "Draft": the rest of the drafts. */
const fits = (r: AssistedRequest, f: Filter) => {
  if (f === 'all') return true
  if (f === 'id-check') return deskStage(r) === 'waiting-id'
  // A kiosk complaint Assisa looked into is logged already, but still waits for the ID check.
  return r.status === f && deskStage(r) !== 'waiting-id'
}

export default function RequestsScreen() {
  const { requests, session, saving, refresh } = useStore()
  const loading = saving.state === 'loading' && !requests.length
  const [filter, setFilter] = useState<Filter>('all')
  const shown = [...requests].filter((r) => fits(r, filter)).sort((a, b) => b.createdAt - a.createdAt)
  // Forms finished at the kiosk arrive by themselves while the list is open.
  useEffect(() => {
    const t = window.setInterval(() => void refresh(), REFRESH_MS)
    return () => window.clearInterval(t)
  }, [refresh])

  return (
    <>
      <header className="top">
        <div>
          <p className="mono">{session?.branch.toUpperCase()}</p>
          <h1>Requests</h1>
          <p className="muted">Only requests from your branch are shown.</p>
        </div>
      </header>
      <div className="filters" role="group" aria-label="Filter by status">
        {FILTERS.map((f) => (
          <button key={f} type="button" className={`chip${filter === f ? ' is-on' : ''}`} aria-pressed={filter === f} onClick={() => setFilter(f)}>
            {f === 'all' ? 'All' : f === 'id-check' ? DESK_STAGE['waiting-id'].label : STATUS[f].label} <span>{requests.filter((r) => fits(r, f)).length}</span>
          </button>
        ))}
      </div>
      <section className="panel">
        <RequestTable requests={shown} loading={loading} />
      </section>
    </>
  )
}
