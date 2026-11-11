import { formOf } from '../../data/forms'
import { blockers, needsCheck } from '../../features/request/fields'
import type { AssistedRequest } from '../../types'
import BankForm from '../organisms/BankForm'
import CasePanel from '../organisms/CasePanel'

const at = (ms: number) => new Date(ms).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })

/**
 * "What the bank's staff see", for the demo: the staff side of the same conversation, read-only.
 * Banks buy the human-in-the-loop part, so the demo shows it: progress, the bank's own identity
 * check (simulated here), what staff still check, and what happened, then the form itself.
 */
export default function StaffView({ request }: { request: AssistedRequest }) {
  const fields = formOf(request).fields.filter((f) => f.key !== 'description')
  const { missing, unsure } = blockers(request)
  const filled = fields.filter((f) => (request.values[f.key]?.value || request.values[f.key]?.skipped) && !needsCheck(f, request.values[f.key])).length
  const confirmed = request.confirmedVersion !== null && request.confirmedVersion === request.version
  const steps = [
    { label: 'Notice', done: !!request.notice },
    { label: 'Identity', done: request.identity.state === 'verified' },
    { label: `Details ${filled}/${fields.length}`, done: filled === fields.length },
    { label: 'Customer check', done: confirmed },
    request.caseFile ? { label: 'Solved', done: request.caseFile.state === 'done' || request.caseFile.state === 'staff' } : { label: 'Sent', done: request.status !== 'draft' },
  ]
  const identity =
    request.identity.state === 'verified' ? 'Verified with the bank’s own system (simulated in this demo). Assisa never asks for a BVN, NIN or PIN.'
    : request.phase === 'identity' ? 'Checking now, in the bank’s own system. Assisa waits; nothing said here is recorded.'
    : 'Done by staff in the bank’s own system, after the customer gives their name.'
  const toCheck = [...missing.map((f) => `${f.label}: still to ask`), ...unsure.map((f) => `${f.label}: to confirm with the customer`)]
  const recent = [...request.audit].reverse().slice(0, 6)

  return (
    <section className="staff-view" aria-label="What the bank’s staff see">
      <p className="sv-lede">
        {request.caseFile
          ? 'The staff member’s side of the same conversation. Assisa looks into the complaint in the bank’s systems; they see every check, and approve the refund she prepares.'
          : 'The staff member’s side of the same conversation. They watch, step in when needed, and send the form to the bank.'}
      </p>
      <ol className="progress">
        {steps.map((s) => <li key={s.label} className={s.done ? 'is-done' : ''}>{s.done ? '✓ ' : ''}{s.label}</li>)}
      </ol>
      {/* What Assisa checked and did, and the refund a person approves. */}
      {request.caseFile && <CasePanel request={request} />}
      <div className="sv-grid">
        <div className="sv-card">
          <h4>Identity check</h4>
          <p>{identity}</p>
        </div>
        <div className="sv-card">
          <h4>Staff check before sending</h4>
          {toCheck.length ? (
            <ul>{toCheck.slice(0, 5).map((line) => <li key={line}>{line}</li>)}</ul>
          ) : (
            <p>{confirmed ? 'Everything is filled in and the customer confirmed it.' : 'Nothing missing. Assisa reads it back for the customer to confirm.'}</p>
          )}
        </div>
      </div>
      {recent.length > 0 && (
        <div className="sv-card">
          <h4>What happened</h4>
          <ol className="sv-log">
            {recent.map((e, i) => (
              <li key={`${e.at}-${i}`}><time>{at(e.at)}</time><span><b>{e.actor}</b> · {e.action}</span></li>
            ))}
          </ol>
        </div>
      )}
      <BankForm request={request} mode="live" />
    </section>
  )
}
