import { useContext, useState } from 'react'
import { createPortal } from 'react-dom'
import { useStore } from '../../app/store'
import { isGuest } from '../../features/guest/guest'
import { CASE_STATE, dueWords, ruleWords, staffCheckName, STAFF_OUTCOME } from '../../features/case/caseWords'
import { linesFor } from '../../features/language/lines'
import { formatDateTime, formatTime } from '../../lib/format'
import { scrollToTop } from '../../lib/smoothScroll'
import type { AssistedRequest } from '../../types'
import PrintSheet from './PrintSheet'
import { CaseDecision } from '../molecules/DecisionBar'
import { PinnedDecision } from '../molecules/decisionFlow'

// The staff side of Assisa's case, as a story: each check she made in the bank's systems with what
// she found, then how it ends, what she did alone (or prepared) under which of the bank's rules, and
// the ticket. It replaces "Send to the bank" for a complaint she looked into. The form can still be
// printed for the customer to sign. `bare`: inside another card (the desk's steps). `page`: on the
// request's own page, which shows the ticket in its header.
// The decision (approve, or "I'll handle it") is the decision bar: here, or pinned at the top of the
// page when the page pins it (PinnedDecision). Pinned, what she prepared isn't said twice.
export default function CasePanel({ request, bare = false, page = false }: { request: AssistedRequest; bare?: boolean; page?: boolean }) {
  const { patch, session } = useStore()
  const pinned = useContext(PinnedDecision)
  const [preview, setPreview] = useState(false)
  const c = request.caseFile
  if (!c) return null
  const state = CASE_STATE[c.state]
  const rule = ruleWords(c)
  const inBar = pinned && c.state === 'approval'
  const canPrint = !isGuest()
  const actor = session?.name ?? request.staffName
  const due = c.due && c.outcome !== 'refunded' ? dueWords(c.due, c.doneAt ?? c.startedAt, linesFor('en')) : undefined
  const Title = page ? 'h2' : 'h3'
  // The request's page (and the desk's steps on it) shows the ticket in its header.
  const onPage = page || bare

  const print = () => {
    // The ticket already says the bank has it: printing is for the customer's signature or their copy.
    const first = !request.audit.some((a) => a.action === 'Printed the form')
    patch(request.id, request.status === 'submitted' ? {} : { status: 'printed' }, { actor, action: first ? 'Printed the form' : 'Reprinted the form', detail: request.status === 'submitted' ? 'The complaint is logged already: a copy for the customer to sign' : 'Printed, not yet submitted' })
    window.setTimeout(() => window.print(), 50)
  }

  const body = (
    <>
      <header className="cp-head">
        {/* In the desk's steps, the step says what this is. */}
        {!bare && <span className="cp-mark" aria-hidden="true">A</span>}
        {!bare && <Title>{c.state === 'checking' ? 'What Assisa is doing' : 'What Assisa did'}</Title>}
        {/* On its own page the header's chip says where the case is; pinned, the bar says it. */}
        {!page && !inBar && (
          <span className={`cp-state is-${c.state}`} title={state.hint}>
            <i aria-hidden="true" />
            {state.label}
          </span>
        )}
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
        {!c.checks.length && <li className="cp-check is-checking"><span className="cp-dot" aria-hidden="true" /><span className="cp-what"><b>Starting</b><span>Opening the customer’s account.</span></span></li>}
        {/* How it ends: the last step of the story. */}
        {c.outcome && c.state !== 'checking' && (
          <li className={`cp-check cp-end is-end-${c.state}`}>
            <span className="cp-dot" aria-hidden="true" />
            <span className="cp-what">
              <b>{STAFF_OUTCOME[c.outcome]}</b>
              {c.reason && <span>{c.reason}</span>}
            </span>
            {c.doneAt && <time className="cp-at">{formatTime(c.doneAt)}</time>}
          </li>
        )}
      </ol>

      {rule && !inBar && (
        <div className={`cp-rule${c.action?.byAssisa ? ' is-alone' : ' is-yours'}`}>
          <p className="cp-k">{c.action?.byAssisa ? 'Assisa did this alone' : 'What Assisa prepared for you'}</p>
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

      {/* Moving money needs a person; at the kiosk, only once the desk has checked the customer's ID. */}
      {c.state === 'approval' &&
        (pinned ? (
          <button type="button" className="link cp-to-bar" onClick={() => scrollToTop({ immediate: false })}>
            ↑ Decide in the bar at the top
          </button>
        ) : (
          <CaseDecision request={request} sticky={false} />
        ))}

      {c.ticket && (!onPage || due) && (
        <p className="cp-ticket">
          {!onPage && (
            <>
              <span className="cp-k">Ticket</span>
              <b className="mono-ref">{c.ticket}</b>
            </>
          )}
          {due && <span className="small muted">{onPage ? `Answer due ${due}` : `due ${due}`}</span>}
        </p>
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
          <span className="small muted">The bank’s form, to sign or keep.</span>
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

  if (bare) return <div className="case-panel is-bare">{body}</div>
  if (page) return <section className="case-panel is-page" aria-label="Assisa’s case">{body}</section>
  return <section className="sp-block case-panel" aria-label="Assisa’s case">{body}</section>
}
