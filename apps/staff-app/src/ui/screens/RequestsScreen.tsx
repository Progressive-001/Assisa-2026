import { useState } from 'react'
import RequestTable from '../organisms/RequestTable'
import { STATUS } from '../../lib/format'
import { useStore } from '../../app/store'
import type { Status } from '../../types'

const FILTERS: (Status | 'all')[] = ['all', 'draft', 'pending', 'printed', 'failed', 'rejected', 'submitted']

export default function RequestsScreen() {
  const { requests, session, saving } = useStore()
  const loading = saving.state === 'loading' && !requests.length
  const [filter, setFilter] = useState<Status | 'all'>('all')
  const shown = [...requests].filter((r) => filter === 'all' || r.status === filter).sort((a, b) => b.createdAt - a.createdAt)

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
            {f === 'all' ? 'All' : STATUS[f].label} <span>{f === 'all' ? requests.length : requests.filter((r) => r.status === f).length}</span>
          </button>
        ))}
      </div>
      <section className="panel">
        <RequestTable requests={shown} loading={loading} />
      </section>
    </>
  )
}
