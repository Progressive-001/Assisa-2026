import { useState } from 'react'
import { createPortal } from 'react-dom'
import { useStore } from '../../app/store'
import { isGuest } from '../../features/guest/guest'
import { CASE_STATE, dueWords, naira, ruleWords, staffCheckName, STAFF_OUTCOME, unverifiedAtKiosk } from '../../features/case/caseWords'
import { linesFor } from '../../features/language/lines'
import { formatDateTime, formatTime } from '../../lib/format'
import type { AssistedRequest } from '../../types'
import PrintSheet from './PrintSheet'

// The staff side of Assisa's case: each check she made in the bank's systems with what she found,
// what she did alone and under which of the bank's rules, the refund she prepared for a person to
// approve, and the ticket. It replaces "Send to the bank" for a complaint she looked into. The form
// can still be printed for the customer to sign. `bare`: inside another card (the desk's steps).
export default function CasePanel({ request, bare = false }: { request: AssistedRequest; bare?: boolean }) {
  const { approveCase, declineCase, patch, session } = useStore()
  const [busy, setBusy] = useState(false)
  const [preview, setPreview] = useState(false)
  const c = request.caseFile
  if (!c) return null
  const state = CASE_STATE[c.state]
  const rule = ruleWords(c)
  const amount = c.action?.amount ?? c.txn?.amount
  // Moving money needs a person; at the kiosk, only once the desk has checked the customer's ID.
  const idFirst = unverifiedAtKiosk(request)
  const canPrint = !isGuest()
  const actor = session?.name ?? request.staffName

  const approve = async () => {
    setBusy(true)
    try {
      await approveCase(request.id)
    } finally {
      setBusy(false)
    }
  }
  const print = () => {
    // The ticket already says the bank has it: printing is for the customer's signature or their copy.
    const first = !request.audit.some((a) => a.action === 'Printed the form')
    patch(request.id, request.status === 'submitted' ? {} : { status: 'printed' }, { actor, action: first ? 'Printed the form' : 'Reprinted the form', detail: request.status === 'submitted' ? 'The complaint is logged already: a copy for the customer to sign' : 'Printed, not yet submitted' })
    window.setTimeout(() => window.print(), 50)
  }

  const body = (
    <>
      <header className="cp-head">
        <span className="cp-mark" aria-hidden="true">A</span>
        <div>
          <h3>Assisa’s case</h3>
          <p className="small muted">{state.hint}</p>
        </div>
        <span className={`cp-state is-${c.state}`}>
          <i aria-hidden="true" />
          {state.label}
        </span>
      </header>

      <ol className="cp-checks" aria-live="polite">
        {c.checks.map((check, i) => (
          <li key={`${check.kind}-${i}`} className={`cp-check is-${check.state}`}>
            <span className="cp-dot" aria-hidden="true">{check.state === 'done' ? '✓' : check.state === 'problem' ? '!' : ''}</span>
            <span className="cp-what">
              <b>{staffCheckName(c, i)}</b>
              <span>{check.fact ?? (check.state === 'checking' ? 'Checking…' : '')}</span>
            </span>
            <time className="cp-at">{formatTime(check.at)}</time>
          </li>
        ))}
        {!c.checks.length && <li className="cp-check is-checking"><span className="cp-dot" aria-hidden="true" /><span className="cp-what"><b>Starting</b><span>Assisa is opening the customer’s account.</span></span></li>}
      </ol>

      {c.outcome && c.state !== 'checking' && (
        <div className={`cp-outcome is-${c.state}`}>
          <p className="cp-k">Outcome</p>
          <p className="cp-v">{STAFF_OUTCOME[c.outcome]}</p>
          {c.reason && <p className="small">{c.reason}</p>}
        </div>
      )}

      {rule && (
        <div className={`cp-rule${c.action?.byAssisa ? ' is-alone' : ' is-yours'}`}>
          <p className="cp-k">{c.action?.byAssisa ? 'What Assisa did alone' : 'What Assisa prepared for you'}</p>
          <p className="cp-v">{rule.did}</p>
          <p className="small muted">{rule.rule}</p>
          {c.action?.approvedBy && (
            <p className="small cp-approved">
              ✓ Approved by {c.action.approvedBy.replace(/^A staff member/, 'a staff member')}
              {c.action.at ? `, ${formatDateTime(c.action.at)}` : ''}
              {c.action.ref ? ` · ${c.action.ref}` : ''}
            </p>
          )}
          {c.action?.declinedBy && <p className="small">Handled by {c.action.declinedBy}: nothing was paid.</p>}
        </div>
      )}

      {c.state === 'approval' && (
        <div className="cp-approve">
          {idFirst && (
            <p className="cp-why" role="status">
              Check the customer’s ID first. They filled this in at the kiosk, so the refund waits for the bank’s ID check.
            </p>
          )}
          <div className="send-row">
            <button type="button" className="primary" onClick={approve} disabled={busy || idFirst} title={idFirst ? 'Check their ID first' : 'The bank pays it back now. Approving twice never pays twice.'}>
              {busy ? 'Paying it back…' : `Approve refund ${amount !== undefined ? naira(amount) : ''}`}
            </button>
            <button type="button" className="ghost" onClick={() => declineCase(request.id)} disabled={busy}>
              I’ll handle it
            </button>
          </div>
          <p className="small muted">Approve and the bank pays it back now, and Assisa tells the customer. “I’ll handle it” pays nothing, and the case is yours.</p>
        </div>
      )}

      {c.ticket && (
        <div className="cp-ticket">
          <span className="cp-k">Ticket</span>
          <b className="mono-ref">{c.ticket}</b>
          <span className="small muted">
            Acknowledged by the complaints system (pretend bank){c.due && c.outcome !== 'refunded' ? ` · due ${dueWords(c.due, c.doneAt ?? c.startedAt, linesFor('en'))}` : ''}
          </span>
        </div>
      )}

      {canPrint && (
        <div className="cp-print">
          <button type="button" className="cp-icon" onClick={print} aria-label="Print the form" data-tip="Print the bank’s form for the customer to sign">
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M7 8V4h10v4M7 17H5a1.5 1.5 0 0 1-1.5-1.5v-5A1.5 1.5 0 0 1 5 9h14a1.5 1.5 0 0 1 1.5 1.5v5A1.5 1.5 0 0 1 19 17h-2" />
              <path d="M7 14h10v6H7z" />
            </svg>
          </button>
          <button type="button" className="cp-icon" onClick={() => setPreview((v) => !v)} aria-expanded={preview} aria-label={preview ? 'Hide the form' : 'Preview the form'} data-tip={preview ? 'Hide the form' : 'See the form before printing'}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z" />
              <circle cx="12" cy="12" r="3" />
            </svg>
          </button>
          <span className="small muted">The bank’s form, for the customer to sign or keep.</span>
        </div>
      )}
      {canPrint && preview && (
        <div className="print-preview">
          <PrintSheet request={request} />
        </div>
      )}
      {/* What window.print() prints: attached straight to <body>, so nothing else takes up pages. */}
      {canPrint && createPortal(<div className="print-root"><PrintSheet request={request} /></div>, document.body)}
    </>
  )

  return bare ? <div className="case-panel is-bare">{body}</div> : <section className="sp-block case-panel" aria-label="Assisa’s case">{body}</section>
}
