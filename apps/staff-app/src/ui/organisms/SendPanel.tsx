import { useState } from 'react'
import { submissionPayload } from '../../features/request/payload'
import { createPortal } from 'react-dom'
import { callName, formTitle, goodbye } from '../../features/assistant/agent'
import { formOf, isComplaint } from '../../data/forms'
import { BEHAVIOURS, check, submit, type BankBehaviour, type BankResult } from '../../features/bank/mockBank'
import { useStore } from '../../app/store'
import type { AssistedRequest, Handoff } from '../../types'
import PrintSheet from './PrintSheet'
import StatusBadge from '../atoms/StatusBadge'

const HANDOFFS: { id: Handoff; title: string; body: string }[] = [
  { id: 'sandbox', title: 'Bank system (sandbox)', body: 'Send to a mock bank system. Submitted only when it acknowledges.' },
  { id: 'print', title: 'Printable form', body: 'Print the bank’s own form for the customer to sign. Submitted once you record the bank reference.' },
]

// Sending a confirmed request, with honest states only (PRD v1.2 §8 steps 7–8, failure and fallback;
// PRD v1.3 proposal, printable form). Used by the wizard's last step and the request page.
export default function SendPanel({ request }: { request: AssistedRequest }) {
  const { patch, session, say, readBack } = useStore()
  const [behaviour, setBehaviour] = useState<BankBehaviour>('acknowledge')
  const [busy, setBusy] = useState(false)
  const [duplicate, setDuplicate] = useState(false)
  const [preview, setPreview] = useState(false)
  const [reference, setReference] = useState('')

  // Personal, polite status messages for the customer's side of the conversation.
  const name = callName(request.values)
  // What the bank received: the complaint, or this form by its name.
  const form = formOf(request)
  const sent = isComplaint(form) ? 'complaint' : formTitle(form)
  const comma = name ? `, ${name}` : ''
  // Confirmed by the customer, and no disputed name still waiting for the staff member's review.
  const confirmed = request.confirmedVersion !== null && request.confirmedVersion === request.version && request.identity.state !== 'needs-review'
  const actor = session?.name ?? request.staffName
  const locked = request.status === 'submitted' || request.status === 'rejected'
  const canChooseHandoff = request.status === 'draft' || (request.status === 'failed' && request.handoff === 'sandbox')

  const apply = (result: BankResult) => {
    setDuplicate('duplicate' in result && result.duplicate)
    if (result.kind === 'acknowledged') {
      patch(request.id, { status: 'submitted', reference: result.reference, referenceSource: 'sandbox' }, { actor: 'Bank system', action: 'Acknowledged', detail: `Sandbox reference ${result.reference}` })
      say(request.id, `Good news${comma}! The bank has received your ${sent}. Your reference number is ${result.reference}, and the staff member will write it down for you. ${goodbye(request.values)}`)
    } else if (result.kind === 'rejected') {
      patch(request.id, { status: 'rejected', reason: result.reason }, { actor: 'Bank system', action: 'Declined', detail: result.reason })
      say(request.id, `I’m so sorry${comma}. The bank’s system couldn’t accept this complaint. But the staff member will explain what happens next.`)
    } else if (result.kind === 'no-reply') {
      patch(request.id, { status: 'pending' }, { actor: 'System', action: 'No acknowledgement yet', detail: 'Stays Pending. Not submitted.' })
      say(request.id, `Okay, I’ve sent it${comma}. We’re just waiting for the bank to confirm they’ve received it.`)
    } else {
      patch(request.id, { status: 'failed' }, { actor: 'System', action: 'Not sent', detail: 'Bank system unreachable. Safe to retry with the same request key.' })
      say(request.id, `I’m so sorry${comma}, I couldn’t reach the bank’s system, so nothing was sent. The staff member will try again now.`)
    }
  }

  const send = async () => {
    if (busy || !confirmed) return // no double-click resubmits, no unconfirmed sends
    setBusy(true)
    patch(request.id, { status: 'pending' }, { actor, action: request.status === 'failed' ? 'Retried send' : 'Sent to bank system', detail: `Request key ${request.idempotencyKey.slice(0, 8)}…` })
    try {
      apply(await submit(request.idempotencyKey, behaviour, submissionPayload(request)))
    } finally {
      setBusy(false)
    }
  }

  const checkAgain = async () => {
    setBusy(true)
    try {
      apply(await check(request.idempotencyKey))
    } finally {
      setBusy(false)
    }
  }

  const print = () => {
    const first = request.status !== 'printed'
    patch(request.id, { status: 'printed' }, { actor, action: first ? 'Printed the form' : 'Reprinted the form', detail: first ? 'Printed, not yet submitted' : 'Marked as a reprint' })
    if (first) say(request.id, `Your form is printing now${comma}. Please check it carefully, then sign it.`)
    window.setTimeout(() => window.print(), 50)
  }

  const record = () => {
    const ref = reference.trim()
    if (!ref) return
    patch(request.id, { status: 'submitted', reference: ref, referenceSource: 'staff' }, { actor, action: 'Recorded bank reference', detail: `${ref} (from the bank’s paper process)` })
    say(request.id, `Thank you${comma}. Your signed form has been logged, and your reference number is ${ref}. ${goodbye(request.values)}`)
  }

  if (!confirmed && !locked && request.status !== 'pending' && request.status !== 'printed') {
    return (
      <div className="alert alert-warn" role="alert">
        <b>The customer hasn’t confirmed the latest version.</b> Something changed after they confirmed. Assisa will read it back to them before you can send.
        {request.status === 'draft' && (
          <div>
            <button type="button" className="secondary" onClick={() => readBack(request.id, 'A detail was changed, so let me read it back to you again.')}>
              Read it back to the customer again
            </button>
          </div>
        )}
      </div>
    )
  }

  return (
    <div className="send">
      <div className="send-status">
        <StatusBadge status={request.status} />
        <StatusLine request={request} duplicate={duplicate} busy={busy} />
      </div>

      {canChooseHandoff && (
        <fieldset className="handoffs">
          <legend>How this request reaches the bank</legend>
          {HANDOFFS.map((h) => (
            <label key={h.id} className={`handoff${request.handoff === h.id ? ' is-on' : ''}`}>
              <input type="radio" name={`handoff-${request.id}`} checked={request.handoff === h.id} onChange={() => patch(request.id, { handoff: h.id })} />
              <b>{h.title}</b>
              <span>{h.body}</span>
            </label>
          ))}
          <p className="small muted">In a pilot your bank picks one way. Both are here so you can try them.</p>
        </fieldset>
      )}

      {request.handoff === 'sandbox' && (request.status === 'draft' || request.status === 'failed') && (
        <div className="send-box">
          <label className="field-label" htmlFor={`bhv-${request.id}`}>Demo only: the mock bank system will…</label>
          <select id={`bhv-${request.id}`} className="input input-select" value={behaviour} onChange={(e) => setBehaviour(e.target.value as BankBehaviour)}>
            {BEHAVIOURS.map((b) => <option key={b.id} value={b.id}>{b.label}</option>)}
          </select>
          <button type="button" className="primary" onClick={send} disabled={busy}>
            {busy ? 'Sending…' : request.status === 'failed' ? 'Retry send' : 'Send to bank system'}
          </button>
        </div>
      )}

      {request.handoff === 'sandbox' && request.status === 'pending' && !busy && (
        <div className="send-box">
          <button type="button" className="secondary" onClick={checkAgain}>Check with the bank again</button>
        </div>
      )}

      {request.handoff === 'print' && !locked && (
        <div className="send-box send-print">
          <div className="send-row">
            <button type="button" className={request.status === 'printed' ? 'secondary' : 'primary'} onClick={print}>
              {request.status === 'printed' ? 'Reprint form' : 'Print form'}
            </button>
            <button type="button" className="ghost" onClick={() => setPreview((v) => !v)} aria-expanded={preview}>
              {preview ? 'Hide preview' : 'Preview form'}
            </button>
          </div>
          {request.status === 'printed' && (
            <div className="record">
              <label className="field-label" htmlFor={`ref-${request.id}`}>Bank reference, once the signed form is logged</label>
              <div className="send-row">
                <input id={`ref-${request.id}`} className="input mono-in" value={reference} placeholder="e.g. the number on the bank's receipt" onChange={(e) => setReference(e.target.value)} />
                <button type="button" className="primary" onClick={record} disabled={!reference.trim()}>Record reference</button>
              </div>
            </div>
          )}
        </div>
      )}

      {request.handoff === 'print' && preview && (
        <div className="print-preview">
          <PrintSheet request={request} />
        </div>
      )}
      {/* What window.print() prints: attached straight to <body>, so nothing else takes up pages. */}
      {request.handoff === 'print' && createPortal(<div className="print-root"><PrintSheet request={request} /></div>, document.body)}
    </div>
  )
}

function StatusLine({ request, duplicate, busy }: { request: AssistedRequest; duplicate: boolean; busy: boolean }) {
  if (busy) return <p>Waiting for the bank system… This request is <b>not submitted</b> until it answers.</p>
  switch (request.status) {
    case 'submitted':
      return (
        <p>
          {request.referenceSource === 'sandbox' ? 'Acknowledged by the bank system. Sandbox reference ' : 'Logged in the bank’s paper process. Bank reference '}
          <b className="mono-ref">{request.reference}</b>
          {request.referenceSource === 'sandbox' && ' (synthetic).'}
          {duplicate && ' The bank already had this request, so no duplicate was created.'}
        </p>
      )
    case 'rejected':
      return <p>Declined by the bank system: {request.reason} Follow the bank&apos;s next step with the customer.</p>
    case 'pending':
      return request.handoff === 'sandbox'
        ? <p>Sent, but the bank system has not replied. It stays <b>Pending</b>, never &ldquo;Submitted&rdquo;, until it does.</p>
        : <p>Pending.</p>
    case 'failed':
      return <p><b>Not sent.</b> The bank system could not be reached. Retrying uses the same request key, so it can never be duplicated. If it keeps failing, use the bank&apos;s existing process.</p>
    case 'printed':
      return <p>Printed for the customer to sign. <b>Not yet submitted</b>: record the bank reference once the form is logged.</p>
    default:
      return <p>Confirmed by the customer and ready to send.</p>
  }
}
