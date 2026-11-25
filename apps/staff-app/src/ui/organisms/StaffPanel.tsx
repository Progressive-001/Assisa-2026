import { SAMPLES } from '../../data/workflow'
import { formOf, isComplaint } from '../../data/forms'
import { awaitingCustomer } from '../../features/assistant/agent'
import { blockers, needsCheck } from '../../features/request/fields'
import { useIdCheck } from '../../features/request/useIdCheck'
import { useStore } from '../../app/store'
import type { AssistedRequest } from '../../types'
import BankForm from './BankForm'
import ServiceStatus from '../molecules/ServiceStatus'
import ListeningFocus from '../molecules/ListeningFocus'
import SendPanel from './SendPanel'
import { ID_CHECKS } from '../../features/kiosk/desk'
import { DEMO_ANSWERS } from '../../features/case/caseWords'
import type { DemoAnswer } from '../../features/resolve/investigate'
import CasePanel from './CasePanel'
import { CaseDecision } from '../molecules/DecisionBar'
import { PinnedDecision } from '../molecules/decisionFlow'

// The staff side: run the identity check, watch the form fill in, correct anything, send.
export default function StaffPanel({ request }: { request: AssistedRequest }) {
  const { reviewName, setValue, resume, readBack, converse, discard, demoAnswers, setDemoAnswer } = useStore()
  // The ID check is recorded on the server, as the signed-in staff member.
  const idCheck = useIdCheck(request.id)
  const form = formOf(request)
  const fields = form.fields.filter((f) => f.key !== 'description')
  const { missing, unsure } = blockers(request)
  const confirmed = request.confirmedVersion !== null && request.confirmedVersion === request.version
  const filled = fields.filter((f) => (request.values[f.key]?.value || request.values[f.key]?.skipped) && !needsCheck(f, request.values[f.key])).length
  // After the customer says something is wrong, staff can fix it and hand back for the read-back.
  const canReadBack = missing.length === 0 && unsure.length === 0 && (request.phase === 'staff' || request.phase === 'correct')

  const steps = [
    { label: 'Notice', done: !!request.notice },
    { label: 'Identity', done: request.identity.state === 'verified' },
    { label: `Details ${filled}/${fields.length}`, done: filled === fields.length },
    { label: 'Customer check', done: confirmed },
    // A complaint Assisa looks into is sent once its ticket is logged, and solved once she's done.
    request.caseFile ? { label: 'Solved', done: request.caseFile.state === 'done' || request.caseFile.state === 'staff' } : { label: 'Sent', done: request.status !== 'draft' },
  ]

  // Waiting for a staff member's decision: pinned at the top of this column, in sight while it scrolls.
  const deciding = request.caseFile?.state === 'approval'

  return (
    <aside className="staff" aria-label="Staff panel">
      {deciding && <CaseDecision request={request} />}
      <ol className="progress">
        {steps.map((s) => <li key={s.label} className={s.done ? 'is-done' : ''}>{s.done ? '✓ ' : ''}{s.label}</li>)}
      </ol>

      {/* Trouble with voice, listening or AI understanding: for staff only, never in the customer's chat. */}
      <ServiceStatus />

      {/* 1. Identity: the bank's own check, never in the conversation. */}
      {(request.staffChecks ?? []).map((c, i) => (
        <p key={i} className="sp-line sp-check" role="status">
          Please check: the customer gave a different {c.key === 'customerName' ? 'name' : c.key}{c.said ? `, “${c.said}”` : ''}. Compare it with the bank’s record and correct the form if needed.
        </p>
      ))}
      {request.identity.state === 'needs-review' && (
        <p className="sp-line">
          The customer can’t confirm or send until you’ve reviewed the name with them.{' '}
          <button type="button" className="ghost" onClick={() => reviewName(request.id)}>Name reviewed</button>
        </p>
      )}
      {request.phase === 'identity' ? (
        <section className="sp-block sp-now">
          <h3>Check the customer’s identity</h3>
          <p className="small">{form.identityReason} Use the bank’s own system. Never type a BVN or NIN into Assisa.</p>
          <p className="small muted">Demo: the bank’s check returned…</p>
          <div className="send-row">
            {ID_CHECKS.map((r) => (
              <button
                key={r.state}
                type="button"
                className={r.state === 'verified' ? 'primary' : 'ghost'}
                disabled={idCheck.busy}
                onClick={() => void idCheck.check(r.state)}
              >
                {r.label}
              </button>
            ))}
          </div>
          {idCheck.trouble && <p className="sp-line sp-check" role="alert">{idCheck.trouble}</p>}
        </section>
      ) : request.identity.state !== 'not-checked' && (
        <p className="sp-line">
          Identity: {request.identity.state === 'verified' ? 'verified by the bank’s check' : 'not verified'}
          {request.identity.ref && <span className="mono-ref small"> {request.identity.ref}</span>}
        </p>
      )}

      {/* Listening: is Assisa focused on the customer's voice (only when the customer chose to speak). */}
      {request.notice?.choice === 'voice-or-text' && request.status === 'draft' && awaitingCustomer(request.phase) && (
        <ListeningFocus unclear={request.audit.filter((a) => a.action === 'Asked the customer to repeat').length} />
      )}

      {request.phase === 'closed' && request.status === 'draft' && (
        <section className="sp-block">
          <h3>Use the bank’s usual process</h3>
          <p className="small">
            {request.otherService ? `The customer would like to ${request.otherService.replace(/\byour\b/g, 'their')}. Please help them with that.` : 'Assisa won’t continue with this request.'}
          </p>
          <button type="button" className="secondary" onClick={() => discard(request.id)}>Close request</button>
        </section>
      )}

      {/* A complaint Assisa looked into: her case, in place of sending it (its ticket is the bank's acknowledgement). */}
      {request.caseFile && (
        <PinnedDecision.Provider value={deciding}>
          <CasePanel request={request} />
        </PinnedDecision.Provider>
      )}

      {/* Send, once the customer has confirmed this exact version. */}
      {!request.caseFile && (request.phase === 'confirmed' || request.status !== 'draft') && (
        <section className="sp-block sp-now">
          <h3>Send to the bank</h3>
          <SendPanel request={request} />
        </section>
      )}

      {/* The bank's form, filling in live as the customer talks. Click any box to correct it. */}
      <BankForm
        request={request}
        mode="live"
        onEdit={(key, value) => {
          setValue(request.id, key, { value, source: 'staff' })
          resume(request.id)
        }}
      />
      {(request.phase === 'staff' || request.phase === 'correct') && (
        <button type="button" className="primary sp-cta" disabled={!canReadBack} onClick={() => readBack(request.id)}>
          Read it back to the customer
        </button>
      )}

      {/* Demo only, before the case starts: what the pretend bank's systems will answer Assisa. */}
      {isComplaint(form) && !request.caseFile && request.status === 'draft' && request.phase !== 'closed' && request.phase !== 'confirmed' && (
        <div className="sp-demo-bank">
          <label className="field-label" htmlFor={`bank-says-${request.id}`}>Demo: the bank’s systems will say…</label>
          <select id={`bank-says-${request.id}`} className="input input-select" value={demoAnswers[request.id] ?? 'bank'} onChange={(e) => setDemoAnswer(request.id, e.target.value as DemoAnswer)}>
            {DEMO_ANSWERS.map((a) => <option key={a.id} value={a.id}>{a.label}</option>)}
          </select>
          <p className="small muted">Once the customer confirms, Assisa looks into the complaint in the bank’s systems (a pretend bank, with made-up accounts). Pick what it answers her.</p>
        </div>
      )}

      {request.status === 'draft' && awaitingCustomer(request.phase) && isComplaint(form) && (
        <details className="demo">
          <summary>Demo: say something for the customer</summary>
          <div className="replies">
            {SAMPLES.map((s) => (
              <button key={s.label} type="button" className="chip" onClick={() => converse(request.id, s.text)}>{s.label}</button>
            ))}
          </div>
        </details>
      )}
    </aside>
  )
}
