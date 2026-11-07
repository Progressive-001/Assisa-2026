import { formatMoney, formatTime } from '../../lib/format'
import { useStore } from '../../app/store'
import type { AssistedRequest } from '../../types'
import StatusBadge from '../atoms/StatusBadge'

export default function RequestTable({ requests }: { requests: AssistedRequest[] }) {
  const { go, session } = useStore()
  // Managers see every branch's requests, so each row says which branch.
  const branches = session?.access === 'manager'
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
