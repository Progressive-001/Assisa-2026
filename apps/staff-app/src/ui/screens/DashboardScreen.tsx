import RequestTable from '../organisms/RequestTable'
import ArrowIcon from '../atoms/ArrowIcon'
import { useStore } from '../../app/store'
import type { Status } from '../../types'

const TILES: { label: string; statuses: Status[]; note: string }[] = [
  { label: 'In progress', statuses: ['draft'], note: 'Drafts being prepared with a customer.' },
  { label: 'Waiting on the bank', statuses: ['pending'], note: 'Sent, not yet acknowledged. Not submitted.' },
  { label: 'Printed, not logged', statuses: ['printed'], note: 'Record the bank reference once logged.' },
  { label: 'Needs action', statuses: ['failed', 'rejected'], note: 'Failed to send, or declined by the bank.' },
  { label: 'Submitted', statuses: ['submitted'], note: 'Acknowledged by the receiving system.' },
]

const greeting = () => {
  const h = new Date().getHours()
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'
}

// PRD v1.2 §11, dashboard.
export default function DashboardScreen() {
  const { session, requests, startRequest, go, saving } = useStore()
  const loading = saving.state === 'loading' && !requests.length
  const recent = [...requests].sort((a, b) => b.createdAt - a.createdAt).slice(0, 6)

  return (
    <>
      <header className="top">
        <div>
          <p className="mono">{session?.access === 'manager' ? 'ALL BRANCHES' : session?.branch.toUpperCase()} · TRANSACTION COMPLAINTS</p>
          <h1>{greeting()}, {session?.name}.</h1>
          <p className="muted">Help a customer make a complaint without filling in the form themselves.</p>
        </div>
        <button className="primary" type="button" onClick={startRequest}>+ New assisted request</button>
      </header>

      <section className="tiles" aria-label="Today at a glance">
        {TILES.map((tile) => {
          const count = requests.filter((r) => tile.statuses.includes(r.status)).length
          return (
            <button key={tile.label} type="button" className="tile-stat" onClick={() => go({ name: 'requests' })}>
              <span className="mono">{tile.label.toUpperCase()}</span>
              {loading ? <strong className="shimmer shimmer-count" aria-label="Loading" /> : <strong>{count}</strong>}
              <p>{tile.note}</p>
            </button>
          )
        })}
      </section>

      <section className="panel">
        <div className="panel-head">
          <h2>Recent activity</h2>
          <button type="button" className="link" onClick={() => go({ name: 'requests' })}>All requests <ArrowIcon /></button>
        </div>
        <RequestTable requests={recent} loading={loading} />
      </section>
    </>
  )
}
