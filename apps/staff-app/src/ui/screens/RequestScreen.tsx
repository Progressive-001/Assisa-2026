import { useEffect, useState } from 'react'
import ArrowIcon from '../atoms/ArrowIcon'
import ChatPanel from '../organisms/ChatPanel'
import StaffPanel from '../organisms/StaffPanel'
import StatusBadge from '../atoms/StatusBadge'
import { formOf } from '../../data/forms'
import { useStore } from '../../app/store'
import Opening from '../atoms/Opening'
import { linesFor } from '../../features/language/lines'

// One screen for the whole request: the customer talks with the assistant on the left,
// staff watch the form fill in and step in on the right.
export default function RequestScreen({ id }: { id: string }) {
  const { requests, go, discard, readBack, saving } = useStore()
  const request = requests.find((r) => r.id === id)

  // Staff changed a critical detail after the customer confirmed: confirm again (PRD v1.2 §8 step 5).
  const reconfirm = request?.phase === 'confirmed' && request.status === 'draft' && request.confirmedVersion === null
  useEffect(() => {
    if (reconfirm) readBack(id, linesFor(request?.language).readAgainStaffChanged)
  }, [reconfirm, id, readBack, request?.language])

  // Discarding a draft can't be undone, so it asks first; the question goes by itself after a moment.
  const [sure, setSure] = useState(false)
  useEffect(() => {
    if (!sure) return
    const t = window.setTimeout(() => setSure(false), 8000)
    return () => window.clearTimeout(t)
  }, [sure])

  // Opened by its address (a reload): the requests are still on their way.
  if (!request && saving.state === 'loading') return <Opening what="request" />
  if (!request) {
    return (
      <div className="panel">
        <h2>This request is no longer available</h2>
        <p className="muted">It was closed, or the draft was discarded.</p>
        <button type="button" className="link" onClick={() => go({ name: 'dashboard' })}>← Dashboard</button>
      </div>
    )
  }

  return (
    <>
      <header className="top top-tight">
        <div>
          {/* The top bar already says "Helping a customer": one quiet line here, not a second title. */}
          <h1 className="sr-only">Helping a customer</h1>
          <p className="muted">
            {formOf(request).name} · <span className="mono-ref">{request.id}</span> · Turn the screen to the customer. You can step in at any time.
          </p>
          {/* A draft opened again (a reload, another screen): the form is saved, the conversation never is. */}
          {request.status === 'draft' && !request.chat.length && request.phase !== 'greet' && request.phase !== 'closed' && (
            <p className="muted small">What was said isn’t kept, so the chat starts empty. The form so far is saved.</p>
          )}
        </div>
        <div className="top-actions">
          <StatusBadge status={request.status} />
          {request.status === 'draft' ? (
            sure ? (
              <span className="top-sure" role="group" aria-label="Discard this draft?" onKeyDown={(e) => e.key === 'Escape' && setSure(false)}>
                <span>Discard this draft? It can’t be brought back.</span>
                <button type="button" className="link link-danger" onClick={() => discard(request.id)}>Yes, discard</button>
                <button type="button" className="link" onClick={() => setSure(false)} autoFocus>Keep it</button>
              </span>
            ) : (
              <>
                <button type="button" className="link" onClick={() => go({ name: 'dashboard' })}>Leave (draft kept)</button>
                <button type="button" className="link link-danger" onClick={() => setSure(true)}>Discard</button>
              </>
            )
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
