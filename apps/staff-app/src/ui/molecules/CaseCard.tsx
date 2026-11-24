import { useEffect, useState } from 'react'
import { linesFor } from '../../features/language/lines'
import { byWords, dueWords, naira, partName, stepWords, TONE, unverifiedAtKiosk, whenWords } from '../../features/case/caseWords'
import type { AssistedRequest, CaseFile } from '../../types'

// The customer's case card, in the conversation under Assisa's "Let me look into this": what she
// checks in the bank's systems, one step at a time (each appears, turns while she checks, then
// ticks), what she found, how it ends, and the ticket. A human representative never shows this.
// Never a full account number; at the kiosk, before the desk has checked their ID, nothing of the
// account at all.

const Tick = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M6 12.5 10.2 16.5 18 8.5" />
  </svg>
)

/** The mark at the top of the outcome: a tick, a clock, a shield, or a person. */
function OutcomeMark({ tone }: { tone: ReturnType<typeof toneOf> }) {
  return (
    <span className={`cc-mark is-${tone}`} aria-hidden="true">
      <svg viewBox="0 0 24 24">
        {tone === 'good' && <path d="M6 12.5 10.2 16.5 18 8.5" />}
        {tone === 'wait' && (
          <>
            <circle cx="12" cy="12" r="8" />
            <path d="M12 7.5V12l3 2" />
          </>
        )}
        {tone === 'protect' && (
          <>
            <path d="M12 3.5 5 6.2v5.1c0 4.3 2.9 7.6 7 9.2 4.1-1.6 7-4.9 7-9.2V6.2l-7-2.7Z" />
            <path d="m9 12 2.2 2.2L15.5 10" />
          </>
        )}
        {tone === 'staff' && (
          <>
            <circle cx="12" cy="8.5" r="3.5" />
            <path d="M5 20c.8-3.7 3.6-5.8 7-5.8s6.2 2.1 7 5.8" />
          </>
        )}
      </svg>
    </span>
  )
}

const toneOf = (c: CaseFile) => (c.outcome ? TONE[c.outcome] : 'wait')

/** The ticket, large, with a copy button (its name on hover). */
function Ticket({ ticket, lang }: { ticket: string; lang: AssistedRequest['language'] }) {
  const T = linesFor(lang)
  const [copied, setCopied] = useState(false)
  useEffect(() => {
    if (!copied) return
    const t = window.setTimeout(() => setCopied(false), 1800)
    return () => window.clearTimeout(t)
  }, [copied])
  const copy = () => {
    void navigator.clipboard?.writeText(ticket).then(() => setCopied(true), () => {})
  }
  return (
    <div className="cc-ticket">
      <span className="cc-k">{T.caseYourTicket}</span>
      <span className="cc-ticket-row">
        <b className="cc-ticket-no">{ticket}</b>
        <button type="button" className={`cc-copy${copied ? ' is-copied' : ''}`} onClick={copy} aria-label={T.caseCopy} data-tip={copied ? T.caseCopied : T.caseCopy}>
          {copied ? (
            <Tick />
          ) : (
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <rect x="8.5" y="8.5" width="11" height="11" rx="2.2" />
              <path d="M15.5 8.5V6.7A2.2 2.2 0 0 0 13.3 4.5H6.7a2.2 2.2 0 0 0-2.2 2.2v6.6a2.2 2.2 0 0 0 2.2 2.2h1.8" />
            </svg>
          )}
        </button>
      </span>
      <span className="sr-only" aria-live="polite">{copied ? T.caseCopied : ''}</span>
    </div>
  )
}

export default function CaseCard({ request }: { request: AssistedRequest }) {
  const c = request.caseFile
  const T = linesFor(request.language)
  if (!c) return null
  // Days are said from when Assisa looked into it ("yesterday", "by tomorrow"), as she said them.
  const now = c.doneAt ?? c.startedAt
  const settled = c.state !== 'checking'

  // At the kiosk, before the desk has checked their ID: only that the work is under way, and the ticket.
  if (unverifiedAtKiosk(request)) {
    return (
      <div className={`case-card is-calm${settled ? ' is-settled' : ''}`}>
        <div className="cc-calm" aria-live="polite">
          <span className="cc-orbit" aria-hidden="true">
            {settled ? <Tick /> : <i />}
          </span>
          {/* Settled, and she acted herself: it is done, not waiting for anyone. "Ready for the staff
              member" would contradict the line she just said, and the whole point of the kiosk. */}
          <p>{settled ? (c.action?.byAssisa ? T.caseKioskDone : T.caseKioskReady) : T.caseKioskCalm}</p>
        </div>
        {c.ticket && <Ticket ticket={c.ticket} lang={request.language} />}
      </div>
    )
  }

  const tone = toneOf(c)
  const outcome = c.outcome ? T.caseOutcomes[c.outcome] : undefined
  const txn = c.txn
  const person = !!txn?.toBank
  const amount = c.action?.amount ?? txn?.amount
  const approved = c.action?.approvedBy
  // The amount, large, where it is the point: the money coming back.
  const bigAmount = amount !== undefined && (c.outcome === 'refund-ready' || c.outcome === 'refunded' || c.outcome === 'already-back')

  return (
    <div className={`case-card${settled ? ' is-settled' : ''}`}>
      <div className="cc-head">
        <span className="cc-glyph" aria-hidden="true">
          <svg viewBox="0 0 24 24">
            <circle cx="10.5" cy="10.5" r="5.5" />
            <path d="m15 15 4.5 4.5" />
          </svg>
        </span>
        <span>
          <b>{settled ? T.caseTitleDone : T.caseTitle}</b>
          {!settled && <small>{T.caseSub}</small>}
        </span>
      </div>

      <ol className="cc-steps" aria-live="polite">
        {c.checks.map((check, i) => (
          <li key={`${check.kind}-${i}`} className={`cc-step is-${check.state}`}>
            <span className="cc-dot" aria-hidden="true">
              {check.state === 'done' ? <Tick /> : check.state === 'problem' ? '!' : <i />}
            </span>
            <span>{stepWords(c, i, T)}</span>
          </li>
        ))}
        {!c.checks.length && (
          <li className="cc-step is-checking">
            <span className="cc-dot" aria-hidden="true">
              <i />
            </span>
            <span>{T.caseSub}</span>
          </li>
        )}
      </ol>

      {txn && (
        <div className="cc-txn">
          <b className="cc-amount">{naira(txn.amount)}</b>
          <span>
            {txn.to && (
              <>
                {txn.toBank ? T.caseTxnTo : T.caseTxnAt} <b>{partName(txn.to, person)}</b>
                {txn.toBank && ` · ${txn.toBank}`}
              </>
            )}
            {!txn.to && txn.atm && (
              <>
                ATM <b>{txn.atm}</b>
              </>
            )}
          </span>
          <span className="cc-when">{whenWords(txn.at, now, T)}</span>
        </div>
      )}

      {outcome && settled && (
        <div className={`cc-outcome is-${tone}${c.state === 'approval' ? ' is-waiting' : ''}`}>
          <OutcomeMark tone={tone} />
          <p className="cc-title">{outcome.title}</p>
          {bigAmount && <p className="cc-big">{naira(amount)}</p>}
          <p className="cc-body">{outcome.body}</p>
          {c.outcome === 'went-through' && txn?.sessionId && (
            <p className="cc-session">
              <span className="cc-k">{T.caseSessionId}</span>
              <b>{txn.sessionId}</b>
            </p>
          )}
          {c.outcome === 'card-blocked' && c.action?.card && <p className="cc-note">{T.caseCardEnding({ card: c.action.card })}</p>}
          {c.state === 'approval' && (
            <p className="cc-note cc-pending">
              <i aria-hidden="true" />
              {T.caseWaiting}
            </p>
          )}
          {approved && <p className="cc-note cc-approved">{T.caseApprovedBy({ by: byWords(approved) })}</p>}
          {!approved && c.action?.byAssisa && c.outcome !== 'dispute-raised' && <p className="cc-note">{T.caseByAssisa}</p>}
        </div>
      )}

      {c.ticket && <Ticket ticket={c.ticket} lang={request.language} />}
      {/* When to expect it, until the money is back. */}
      {c.due && settled && c.outcome !== 'refunded' && (
        <p className="cc-due">
          <span className="cc-k">{T.caseBy}</span>
          <b>{dueWords(c.due, now, T)}</b>
        </p>
      )}
    </div>
  )
}
