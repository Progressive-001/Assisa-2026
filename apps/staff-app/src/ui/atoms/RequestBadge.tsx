import { DESK_STAGE, deskStage } from '../../features/kiosk/desk'
import type { AssistedRequest } from '../../types'
import StatusBadge from './StatusBadge'

/** A request's status, word and colour: a kiosk form on its way to the desk says where it is
 *  ("Waiting for ID check"); anything else its own status. */
export default function RequestBadge({ request }: { request: AssistedRequest }) {
  const stage = deskStage(request)
  if (!stage) return <StatusBadge status={request.status} />
  const s = DESK_STAGE[stage]
  return (
    <span className={`badge desk-${stage}`} title={s.hint}>
      <i aria-hidden="true" />
      {s.label}
    </span>
  )
}
