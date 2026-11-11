import { formatMoney, formatTime } from '../../lib/format'
import { useStore } from '../../app/store'
import type { AssistedRequest } from '../../types'
import { chipOf, initial, shortName, type Chip } from '../../features/case/caseView'

/** The one chip a row shows: a word and its colour; the full words on hover. */
export function RowChip({ chip }: { chip: Chip }) {
  return (
    <span className={`ib-chip is-${chip.tone}`} title={chip.title}>
      <i aria-hidden="true" />
      {chip.label}
    </span>
  )
}

/** The customer's initial in a soft circle; a person's outline before there's a name. */
export function Avatar({ request }: { request: AssistedRequest }) {
  const letter = initial(request)
  return (
    <span className={`ib-avatar${letter ? '' : ' is-blank'}`} aria-hidden="true">
      {letter || (
        <svg viewBox="0 0 24 24">
          <circle cx="12" cy="9" r="3.5" />
          <path d="M5.5 19.5c.9-3.4 3.4-5.2 6.5-5.2s5.6 1.8 6.5 5.2" />
        </svg>
      )}
    </span>
  )
}

// The requests, one light row each, led by the customer. The whole row opens the request.
// `loading`: the saved requests are on their way; their rows shimmer meanwhile. `empty`: what to say
// when there are none.
export default function RequestTable({ requests, loading = false, empty = 'No requests here yet.' }: { requests: AssistedRequest[]; loading?: boolean; empty?: string }) {
  const { go, session } = useStore()
  // Managers see every branch's requests, so each row says which branch.
  const branches = session?.access === 'manager'
  if (loading) {
    return (
      <div className="ib" aria-busy="true" aria-label="Loading requests">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="ib-row is-loading">
            <span className="ib-who">
              <span className="ib-avatar shimmer" aria-hidden="true" />
              <span className="shimmer shimmer-line" />
            </span>
            <span className="ib-what"><span className="shimmer shimmer-line" /></span>
            <span className="ib-amount"><span className="shimmer shimmer-line is-short" /></span>
            <span className="ib-state"><span className="shimmer shimmer-line is-short" /></span>
          </div>
        ))}
      </div>
    )
  }
  if (!requests.length) {
    return (
      <div className="ib-empty">
        <span className="ib-empty-mark" aria-hidden="true">
          <svg viewBox="0 0 24 24">
            <path d="M4 13.5 6.6 6.2A1.5 1.5 0 0 1 8 5.2h8a1.5 1.5 0 0 1 1.4 1L20 13.5V18a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 18Z" />
            <path d="M4 13.5h4.5l1.2 2h4.6l1.2-2H20" />
          </svg>
        </span>
        <p>{empty}</p>
      </div>
    )
  }
  return (
    <div className="ib">
      <div className="ib-row ib-headings" aria-hidden="true">
        <span className="ib-who">Customer</span>
        <span className="ib-what">What happened</span>
        <span className="ib-amount">Amount</span>
        <span className="ib-state">Where it is</span>
        <span className="ib-ticket">Ticket</span>
        <span className="ib-staff">Staff</span>
        <span className="ib-time">Started</span>
      </div>
      <ul className="ib-list">
        {requests.map((r) => {
          const name = shortName(r)
          const what = r.values.complaintType?.value
          const amount = r.values.amount?.value ? formatMoney(r.values.amount.value) : ''
          const ticket = r.caseFile?.ticket ?? r.reference
          // A draft continues with the customer; a kiosk form opens at the desk (the customer filled it on their own).
          const open = () => go(r.status === 'draft' && r.channel !== 'kiosk' ? { name: 'new', id: r.id } : { name: 'request', id: r.id })
          return (
            <li key={r.id}>
              <button type="button" className="ib-row" onClick={open}>
                <span className="ib-who">
                  <Avatar request={r} />
                  <span className="ib-name">
                    <b>{name || <span className="muted">No name yet</span>}</b>
                    <small>
                      <span className="mono-ref">{r.id}</span>
                      {r.example && <span className="ib-tag" title="A synthetic example: not a real customer, and not saved">Example</span>}
                      {r.channel === 'kiosk' && <span className="ib-tag" title="Filled in at the kiosk">Kiosk</span>}
                    </small>
                  </span>
                </span>
                <span className="ib-what">{what || <span className="muted">Not yet known</span>}</span>
                <span className="ib-amount">{amount}</span>
                <span className="ib-state"><RowChip chip={chipOf(r)} /></span>
                <span className="ib-ticket">{ticket && <span className="mono-ref">{ticket}</span>}</span>
                {/* From the kiosk: the staff member the customer chose. */}
                <span className="ib-staff">
                  {r.channel === 'kiosk' ? r.assignedTo ?? 'Anyone' : r.staffName}
                  {branches && <small>{r.branch}</small>}
                </span>
                <span className="ib-time">{formatTime(r.createdAt)}</span>
                {/* Phones: one line under the name, in place of the columns. */}
                <span className="ib-line">{[what, amount, formatTime(r.createdAt)].filter(Boolean).join(' · ')}</span>
              </button>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
