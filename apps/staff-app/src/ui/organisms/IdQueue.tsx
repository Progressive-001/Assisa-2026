import { useEffect, useState } from 'react'
import { useStore } from '../../app/store'
import { formOf } from '../../data/forms'
import { caseNote, firstName, idQueue, type QueueRow } from '../../features/kiosk/desk'
import { formatTime } from '../../lib/format'
import RequestBadge from '../atoms/RequestBadge'

/** "4 min", "1 h 5 min": how long a customer has waited. */
const waited = (ms: number) => {
  const min = Math.max(0, Math.floor(ms / 60_000))
  if (min < 1) return 'just now'
  return min < 60 ? `${min} min` : `${Math.floor(min / 60)} h ${min % 60} min`
}

const FOR = (row: QueueRow) => (row.group === 'mine' ? 'For you' : row.group === 'anyone' ? 'Anyone available' : `For ${row.request.assignedTo}`)

// The dashboard's "Waiting for ID check": customers who filled a form at the kiosk and are on their
// way to the desk. Theirs first, then anyone's, then the rest; the longest wait first in each.
export default function IdQueue() {
  const { requests, session, go, take } = useStore()
  const rows = idQueue(requests, session)
  // The waits keep counting while the dashboard is open.
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 30_000)
    return () => window.clearInterval(t)
  }, [])

  return (
    <section className="idq" aria-labelledby="idq-title">
      <div className="idq-head">
        <span className="idq-icon" aria-hidden="true">
          <svg viewBox="0 0 24 24"><path fill="currentColor" d="M3 5h18v14H3V5Zm2 2v10h14V7H5Zm2 2h4v4H7V9Zm6 0h4v1.5h-4V9Zm0 3h4v1.5h-4V12Zm-6 2.5h10V16H7v-1.5Z" /></svg>
        </span>
        <div className="idq-title">
          <h2 id="idq-title">
            Waiting for ID check
            <span className="idq-count" aria-label={`${rows.length} waiting`}>{rows.length}</span>
          </h2>
          <p>Customers who filled a form at the kiosk. Check their ID, then print the form for them to sign. For a complaint, Assisa has already looked into it, so it’s ready when they reach you.</p>
        </div>
        <span className="idq-live" title="New forms from the kiosk appear here by themselves, every 20 seconds">
          <i aria-hidden="true" />
          Live
        </span>
      </div>

      {rows.length === 0 ? (
        <p className="idq-empty">Nobody is waiting. Forms finished at the kiosk appear here by themselves.</p>
      ) : (
        <ol className="idq-list">
          {rows.map((row, i) => {
            const r = row.request
            const name = firstName(r)
            const note = caseNote(r)
            return (
              <li key={r.id} className={`idq-row is-${row.group}`}>
                <span className="idq-avatar" aria-hidden="true">{name ? name[0].toUpperCase() : '?'}</span>
                <div className="idq-who">
                  <span className={`idq-for for-${row.group}`}>{FOR(row)}</span>
                  <b className="idq-name">{name || 'Customer'}</b>
                  <span className="idq-meta">
                    <span className="mono-ref">{r.id}</span>
                    <span aria-hidden="true">·</span>
                    <span>{formOf(r).name}</span>
                    <span aria-hidden="true">·</span>
                    <span>{formatTime(row.since)}, waiting {waited(now - row.since)}</span>
                  </span>
                  {/* What Assisa already did, while they walked to the desk. */}
                  {note && (
                    <span className={`idq-case is-${r.caseFile?.state ?? 'checking'}`}>
                      <span className="idq-case-mark" aria-hidden="true">A</span>
                      {note}
                    </span>
                  )}
                </div>
                <RequestBadge request={r} />
                <div className="idq-actions">
                  {row.group === 'anyone' && (
                    <button type="button" className="ghost" onClick={() => take(r.id)} title="Assign it to yourself (noted in its history)">
                      Take this one
                    </button>
                  )}
                  <button type="button" className={`secondary${i === 0 ? ' idq-next' : ''}`} onClick={() => go({ name: 'request', id: r.id })}>
                    Open
                  </button>
                </div>
              </li>
            )
          })}
        </ol>
      )}
    </section>
  )
}
