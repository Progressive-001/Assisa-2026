import { STATUS } from '../../lib/format'
import type { Status } from '../../types'

export default function StatusBadge({ status }: { status: Status }) {
  const s = STATUS[status]
  return (
    <span className={`badge st-${status}`} title={s.hint}>
      <i aria-hidden="true" />
      {s.label}
    </span>
  )
}
