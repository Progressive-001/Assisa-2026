import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import CustomerData from '../molecules/CustomerData'
import { exportRequest, mayHandleData } from '../../features/request/saved'
import FieldList from '../molecules/FieldList'
import SendPanel from '../organisms/SendPanel'
import DeskPanel from '../organisms/DeskPanel'
import { formOf } from '../../data/forms'
import { formatDateTime } from '../../lib/format'
import { useStore } from '../../app/store'
import Opening from '../atoms/Opening'
import RequestHistory from '../organisms/RequestHistory'
import CasePanel from '../organisms/CasePanel'
import { CaseDecision } from '../molecules/DecisionBar'
import { copyText } from '../../lib/copyText'
import { PinnedDecision } from '../molecules/decisionFlow'
import { Avatar, RowChip } from '../organisms/RequestTable'
import { chipOf, shortName } from '../../features/case/caseView'
import type { AssistedRequest } from '../../types'

const IDENTITY = {
  'not-checked': 'Not checked',
  verified: 'Verified',
  'needs-review': 'Verified · name to review',
  'not-verified': 'Not verified',
  unavailable: 'Check unavailable',
}
const NOTICE = { 'voice-or-text': 'Speak or type', 'text-touch': 'Type or tap', 'staff-assisted': 'Staff fills it in' }
const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

/** The ticket, with a copy button named on hover. */
function Ticket({ ticket }: { ticket: string }) {
  const [copied, setCopied] = useState(false)
  const timer = useRef(0)
  useEffect(() => () => window.clearTimeout(timer.current), [])
  const copy = async () => {
    try {
      await copyText(ticket)
      setCopied(true)
      window.clearTimeout(timer.current)
      timer.current = window.setTimeout(() => setCopied(false), 1800)
    } catch {
      setCopied(false)
    }
  }
  return (
    <span className="rq-ticket">
      <span className="mono-ref">{ticket}</span>
      <button type="button" className={`rq-copy${copied ? ' is-copied' : ''}`} onClick={copy} aria-label="Copy the ticket" data-tip={copied ? 'Copied' : 'Copy the ticket'}>
        {copied ? (
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5" /></svg>
        ) : (
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <rect x="8.5" y="8.5" width="11" height="11" rx="2.2" />
            <path d="M15.5 8.5V6.7a2.2 2.2 0 0 0-2.2-2.2H6.7a2.2 2.2 0 0 0-2.2 2.2v6.6a2.2 2.2 0 0 0 2.2 2.2h1.8" />
          </svg>
        )}
      </button>
      <span className="sr-only" role="status">{copied ? 'Ticket copied' : ''}</span>
    </span>
  )
}

/** One check in the side list: a tick when it's settled, a dash when not. */
function Check({ label, ok, children }: { label: string; ok: boolean; children: ReactNode }) {
  return (
    <li className={ok ? 'is-ok' : ''}>
      <span className="rq-tick" aria-hidden="true">{ok ? '✓' : '–'}</span>
      <span className="rq-check-k">{label}</span>
      <span className="rq-check-v">{children}</span>
    </li>
  )
}

function Checks({ request: r }: { request: AssistedRequest }) {
  const confirmed = r.confirmedVersion !== null && r.confirmedVersion === r.version
  const verified = r.identity.state === 'verified' || r.identity.state === 'needs-review'
  return (
    <section className="rq-side-block" aria-labelledby="rq-checks">
      <h2 id="rq-checks">Checks</h2>
      <ul className="rq-checks">
        <Check label="Notice" ok={!!r.notice}>{r.notice ? NOTICE[r.notice.choice] : 'Not shown yet'}</Check>
        <Check label="Identity" ok={verified}>
          {IDENTITY[r.identity.state]}
          {r.identity.ref && <small className="mono-ref">{r.identity.ref}</small>}
        </Check>
        <Check label="Confirmed" ok={confirmed}>{confirmed ? `Yes · version ${r.confirmedVersion}` : 'Not yet'}</Check>
        <Check label="Hidden from Assisa" ok>{r.quarantined ? count(r.quarantined, 'value') : 'Nothing'}</Check>
      </ul>
    </section>
  )
}

export default function RequestDetailScreen({ id }: { id: string }) {
  const { requests, go, saving, session, erase } = useStore()
  const [saves, setSaves] = useState<number | undefined>()
  const request = requests.find((r) => r.id === id)
  // A customer's right to their data: a copy of everything held, or all of it deleted.
  const data = useMemo(
    () => ({
      copy: async () => {
        if (!session) return
        const { name, blob } = await exportRequest(session, id)
        const link = document.createElement('a')
        link.href = URL.createObjectURL(blob)
        link.download = name
        link.click()
        window.setTimeout(() => URL.revokeObjectURL(link.href), 1000)
      },
      erase: () => erase(id),
    }),
    [session, id, erase],
  )
  // Opened by its address (a reload, a colleague's link): the requests are still on their way.
  if (!request && saving.state === 'loading') return <Opening what="request" />
  if (!request) {
    return (
      <div className="rq-missing">
        <h1>Request not found</h1>
        <p className="muted">It may be from another branch, or the draft was discarded.</p>
        <button type="button" className="link" onClick={() => go({ name: 'requests' })}>← Requests</button>
      </div>
    )
  }

  // A form from the kiosk on its way to the desk (until it is sent or the reference recorded).
  // A complaint Assisa looked into stays here too: it is logged at once, then finished at the desk.
  const desk = request.channel === 'kiosk' && (request.status === 'draft' || request.status === 'printed' || !!request.caseFile) && request.phase !== 'closed'
  // Waiting for a staff member's decision: it stays in sight at the top while the page scrolls.
  const deciding = request.caseFile?.state === 'approval'
  const name = shortName(request)
  const ticket = request.caseFile?.ticket ?? request.reference

  return (
    <PinnedDecision.Provider value={deciding}>
      <div className="rq">
        <div className="rq-top">
          <button type="button" className="rq-back" onClick={() => go({ name: 'requests' })}>← Requests</button>
          {/* For a manager at this branch, once the server has the request. */}
          {mayHandleData(session, request) && saving.savedIds.has(request.id) && <CustomerData name={name} id={request.id} run={data} />}
        </div>
        <header className="rq-head">
          <Avatar request={request} />
          <div className="rq-title">
            <h1>{name || 'No name yet'}</h1>
            <p className="rq-meta">
              <span>{formOf(request).name}</span>
              <span>{request.branch}</span>
              <span className="mono-ref">{request.id}</span>
              {ticket && <Ticket ticket={ticket} />}
              <RowChip chip={chipOf(request)} />
            </p>
            {request.example && <p className="rq-example small"><span className="ib-tag">Example</span> Made up to show the console. Changes aren’t saved.</p>}
          </div>
        </header>

        {deciding && <CaseDecision request={request} />}

        {/* What to do comes first: check the customer's ID, then print. */}
        {desk && <DeskPanel id={request.id} />}

        <div className="rq-body">
          <div className="rq-main">
            {!desk && request.caseFile && <CasePanel request={request} page />}
            {!desk && !request.caseFile && (
              <section className="rq-section" aria-labelledby="rq-send">
                <h2 id="rq-send">Send</h2>
                {request.status === 'draft' ? (
                  <div className="rq-draft">
                    <p className="muted">Still a draft.</p>
                    <button type="button" className="primary" onClick={() => go({ name: 'new', id: request.id })}>Continue the request</button>
                  </div>
                ) : (
                  <SendPanel request={request} />
                )}
              </section>
            )}

            {/* What the customer said, in their own words. It used to be reachable only by reading
                the whole conversation, which is no longer kept (features/request/stored.ts) — and a
                complaint settled from boxes alone reads as if nobody was listened to. The story is
                kept for exactly this, with the details that belong in boxes already taken out of it
                and any secret replaced as it was heard. */}
            {request.narrative && (
              <section className="rq-section" aria-labelledby="rq-told">
                <h2 id="rq-told">What the customer said</h2>
                <blockquote className="rq-told">{request.narrative}</blockquote>
              </section>
            )}

            <section className="rq-section" aria-labelledby="rq-details">
              <h2 id="rq-details">Details</h2>
              <FieldList request={request} />
            </section>

            {/* The record, folded away: the case and what to do come first. */}
            <div className="rq-folds">
              {/* The conversation is not kept (features/request/stored.ts), so there is none to fold
                  away. What staff need of it is on the form: the customer's own account is `narrative`
                  below, and every answer is in the right box. An empty fold labelled "Conversation"
                  would say something was lost; there is nothing to say. */}
              <details className="rq-fold">
                <summary>
                  <span>Audit trail</span>
                  <span className="rq-fold-count">{request.audit.length}</span>
                </summary>
                <ol className="rq-log">
                  {[...request.audit].reverse().map((event, i) => (
                    <li key={i}>
                      <time>{formatDateTime(event.at)}</time>
                      <b>{event.action}</b>
                      <span>
                        {event.actor}{event.detail ? ` · ${event.detail}` : ''}
                        {/* Who was signed in on the screen that saved it, when the line itself names someone else. */}
                        {event.by && event.by !== event.actor ? ` · saved from ${event.by === 'Kiosk' ? 'the kiosk' : `${event.by}’s sign-in`}` : ''}
                      </span>
                    </li>
                  ))}
                </ol>
                {!request.audit.length && <p className="small muted">Nothing yet.</p>}
              </details>
              <details className="rq-fold">
                <summary>
                  <span>History</span>
                  {saves !== undefined && <span className="rq-fold-count">{saves}</span>}
                </summary>
                <RequestHistory id={request.id} onCount={setSaves} />
              </details>
            </div>
          </div>

          <aside className="rq-side">
            <Checks request={request} />
          </aside>
        </div>
      </div>
    </PinnedDecision.Provider>
  )
}
