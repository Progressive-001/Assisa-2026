import type { AssistedRequest } from '../../types'
import ComplaintForm from './ComplaintForm'

// The printable form handoff (PRD v1.3 proposal): the same form staff watched fill in,
// on A4, with blank signature lines for the customer.
export default function PrintSheet({ request }: { request: AssistedRequest }) {
  return (
    <div className="print-sheet">
      <ComplaintForm request={request} mode="print" />
    </div>
  )
}
