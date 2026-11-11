import { useEffect, useState } from 'react'
import RequestTable from '../organisms/RequestTable'
import { useStore } from '../../app/store'
import { REFRESH_MS } from '../../features/kiosk/desk'
import { chooseFilter, chosenFilter, filterLabel, FILTERS, fits, type Filter } from '../../features/case/caseList'

export default function RequestsScreen() {
  const { requests, session, saving, refresh } = useStore()
  const loading = saving.state === 'loading' && !requests.length
  // The dashboard's tiles open the list on their own filter.
  const [filter, setFilter] = useState<Filter>(chosenFilter)
  const pick = (f: Filter) => {
    chooseFilter(f)
    setFilter(f)
  }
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
          <button key={f} type="button" className={`chip${filter === f ? ' is-on' : ''}`} aria-pressed={filter === f} onClick={() => pick(f)}>
            {filterLabel(f)} <span>{requests.filter((r) => fits(r, f)).length}</span>
          </button>
        ))}
      </div>
      <section className="panel">
        <RequestTable requests={shown} loading={loading} />
      </section>
    </>
  )
}
