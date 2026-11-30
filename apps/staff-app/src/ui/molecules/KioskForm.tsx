import { useStore } from '../../app/store'
import type { AssistedRequest, Staff, Workflow } from '../../types'
import BankForm from '../organisms/BankForm'

// The bank's real form at the kiosk, so the customer can always see what they are filling in: blank
// the moment they choose it, then filling in live as they talk. Read-only: they change an answer by
// telling Assisa.

/** A form with nothing in it yet, to show before the conversation starts. */
function blankRequest(form: Workflow, session: Staff): AssistedRequest {
  return {
    id: '—',
    workflowId: form.id,
    branch: session.branch,
    staffName: session.name,
    createdAt: 0,
    status: 'draft',
    phase: 'greet',
    asking: null,
    chat: [],
    notice: null,
    identity: { state: 'not-checked' },
    narrative: '',
    quarantined: 0,
    values: {},
    version: 0,
    confirmedVersion: null,
    handoff: 'sandbox',
    idempotencyKey: 'preview',
    audit: [],
    channel: 'kiosk',
  }
}

/**
 * `written`: the boxes an answer just landed in, shown and marked while the screen is turned to the
 * paper (a phone). `shown`: whether the paper is on screen now, so it can turn to the right place as
 * it appears.
 */
export default function KioskForm({ form, request, written, shown, pen }: { form: Workflow; request?: AssistedRequest; written?: readonly string[]; shown?: boolean; pen?: boolean }) {
  const { session } = useStore()
  const sheet = request ?? (session ? blankRequest(form, session) : undefined)
  if (!sheet) return null
  return (
    <div className="kiosk-form">
      <BankForm request={sheet} mode="live" written={written} paperShown={shown} pen={pen} />
    </div>
  )
}
