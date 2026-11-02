import { useEffect } from 'react'
import ArrowIcon from '../atoms/ArrowIcon'
import ChatPanel from '../organisms/ChatPanel'
import StaffPanel from '../organisms/StaffPanel'
import StatusBadge from '../atoms/StatusBadge'
import { WORKFLOW } from '../../data/workflow'
import { useStore } from '../../app/store'

// One screen for the whole request: the customer talks with the assistant on the left,
// staff watch the form fill in and step in on the right.
export default function RequestScreen({ id }: { id: string }) {
  const { requests, go, discard, readBack } = useStore()
  const request = requests.find((r) => r.id === id)

  // Staff changed a critical detail after the customer confirmed: confirm again (PRD v1.2 §8 step 5).
  const reconfirm = request?.phase === 'confirmed' && request.status === 'draft' && request.confirmedVersion === null
  useEffect(() => {
    if (reconfirm) readBack(id, 'The staff member changed a detail, so let me read it back again.')
  }, [reconfirm, id, readBack])

  if (!request) {
    return (
      <div className="panel">
        <h2>This request is no longer available</h2>
        <p className="muted">It was closed, or cleared when the session ended.</p>
        <button type="button" className="link" onClick={() => go({ name: 'dashboard' })}>← Dashboard</button>
      </div>
    )
  }

  return (
    <>
      <header className="top top-tight">
        <div>
          <p className="mono">{WORKFLOW.name.toUpperCase()} · <span className="mono-ref">{request.id}</span></p>
          <h1>Assisted request</h1>
          <p className="muted">Turn the screen so the customer can see the conversation. You can step in at any time.</p>
        </div>
        <div className="top-actions">
          <StatusBadge status={request.status} />
          {request.status === 'draft' ? (
            <>
              <button type="button" className="link" onClick={() => go({ name: 'dashboard' })}>Leave (draft kept)</button>
              <button type="button" className="link link-danger" onClick={() => discard(request.id)}>Discard</button>
            </>
          ) : (
            <button type="button" className="link" onClick={() => go({ name: 'request', id: request.id })}>Audit trail <ArrowIcon /></button>
          )}
        </div>
      </header>

      <div className="assist">
        <ChatPanel request={request} />
        <StaffPanel request={request} />
      </div>
    </>
  )
}
