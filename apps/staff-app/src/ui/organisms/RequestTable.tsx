import { formatMoney, formatTime } from '../../lib/format'
import { useStore } from '../../app/store'
import type { AssistedRequest } from '../../types'
import StatusBadge from '../atoms/StatusBadge'

/** `loading`: the saved requests are on their way; their rows shimmer meanwhile. */
export default function RequestTable({ requests, loading = false }: { requests: AssistedRequest[]; loading?: boolean }) {
  const { go, session } = useStore()
  // Managers see every branch's requests, so each row says which branch.
  const branches = session?.access === 'manager'
  if (loading) {
    return (
      <div className="table-wrap" aria-busy="true" aria-label="Loading requests">
        <table className="table table-loading">
          <tbody>
            {[0, 1, 2, 3].map((i) => (
              <tr key={i}>
                {[0, 1, 2, 3, 4, 5].map((j) => (
                  <td key={j}><span className={`shimmer shimmer-line${j === 0 || j === 3 ? ' is-short' : ''}`} /></td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    )
  }
  if (!requests.length) return <p className="muted empty">No requests here yet.</p>
  return (
    <div className="table-wrap">
      <table className="table">
        <thead>
          <tr>
            <th scope="col">Draft ID</th>
            <th scope="col">What happened</th>
            <th scope="col">Amount</th>
            <th scope="col">Status</th>
            {branches && <th scope="col">Branch</th>}
            <th scope="col">Staff</th>
            <th scope="col">Started</th>
          </tr>
        </thead>
        <tbody>
          {requests.map((r) => (
            <tr key={r.id}>
              <td>
                <button type="button" className="row-link mono-ref" onClick={() => go(r.status === 'draft' ? { name: 'new', id: r.id } : { name: 'request', id: r.id })}>
                  {r.id}
                </button>
                {r.example && <span className="tag-example" title="A synthetic example: not a real customer, and not saved">Example</span>}
              </td>
              <td>{r.values.complaintType?.value ?? <span className="muted">Not yet known</span>}</td>
              <td>{r.values.amount ? formatMoney(r.values.amount.value) : '—'}</td>
              <td><StatusBadge status={r.status} /></td>
              {branches && <td>{r.branch}</td>}
              <td>{r.staffName}</td>
              <td>{formatTime(r.createdAt)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
