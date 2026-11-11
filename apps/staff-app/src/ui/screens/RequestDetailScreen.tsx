import FieldList from '../molecules/FieldList'
import SendPanel from '../organisms/SendPanel'
import RequestBadge from '../atoms/RequestBadge'
import DeskPanel from '../organisms/DeskPanel'
import { DESK_STAGE, deskStage } from '../../features/kiosk/desk'
import { formOf } from '../../data/forms'
import { formatDateTime, STATUS } from '../../lib/format'
import { useStore } from '../../app/store'
import RequestHistory from '../organisms/RequestHistory'
import CasePanel from '../organisms/CasePanel'
import { CaseDecision } from '../molecules/DecisionBar'
import { PinnedDecision } from '../molecules/decisionFlow'

const IDENTITY = {
  'not-checked': 'Not checked',
  verified: 'Verified by the bank’s own check',
  'needs-review': 'Verified, but the customer disputes the name on record: staff to review',
  'not-verified': 'Not verified by the bank’s check',
  unavailable: 'Bank check unavailable',
}
const NOTICE = { 'voice-or-text': 'Speak or type', 'text-touch': 'Type or tap only', 'staff-assisted': 'Staff fills it in with them' }
const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

export default function RequestDetailScreen({ id }: { id: string }) {
  const { requests, go } = useStore()
  const request = requests.find((r) => r.id === id)
  // A form from the kiosk on its way to the desk (until it is sent or the reference recorded).
  // A complaint Assisa looked into stays here too: it is logged at once, then finished at the desk.
  const desk = request?.channel === 'kiosk' && (request.status === 'draft' || request.status === 'printed' || !!request.caseFile) && request.phase !== 'closed'
  if (!request) {
    return (
      <div className="panel">
        <h2>Request not found</h2>
        <p className="muted">It may be from another branch, or the draft was discarded.</p>
        <button type="button" className="link" onClick={() => go({ name: 'requests' })}>← Back to requests</button>
      </div>
    )
  }

  const stage = deskStage(request)
  // Waiting for a staff member's decision: it stays in sight at the top while the page scrolls.
  const deciding = request.caseFile?.state === 'approval'

  return (
    <PinnedDecision.Provider value={deciding}>
      <button type="button" className="link back" onClick={() => go({ name: 'requests' })}>← Requests</button>
      <header className="top">
        <div>
          <p className="mono">{formOf(request).name.toUpperCase()} · {request.branch.toUpperCase()}</p>
          <h1 className="h-ref">{request.id}</h1>
          <p className="muted">{stage ? DESK_STAGE[stage].hint : STATUS[request.status].hint}</p>
          {request.example && <p className="small example-note"><span className="tag-example">Example</span> Synthetic, to show how the console works. Changes to it aren’t saved.</p>}
        </div>
        <RequestBadge request={request} />
      </header>

      {deciding && <CaseDecision request={request} />}

      {/* What to do comes first: check the customer's ID, then print. */}
      {desk && <DeskPanel id={request.id} />}

      <div className="detail">
        <div className="detail-main">
          {!desk && request.caseFile && <CasePanel request={request} />}
          {!desk && !request.caseFile && (
            <section className="panel">
              <h2>Send and status</h2>
              {request.status === 'draft' ? (
                <>
                  <p className="muted">This request is still a draft.</p>
                  <button type="button" className="primary" onClick={() => go({ name: 'new', id: request.id })}>Continue the request</button>
                </>
              ) : (
                <SendPanel request={request} />
              )}
            </section>
          )}

          <section className="panel">
            <h2>What will be submitted</h2>
            <FieldList request={request} />
          </section>

          {/* The record, folded away: the case and what to do come first. */}
          {request.chat.length > 0 && (
            <details className="panel fold">
              <summary>
                <h2>Conversation <span className="fold-count">{count(request.chat.length, 'message')}</span></h2>
              </summary>
              <p className="small muted">As shown to the customer. Sensitive numbers were removed before anything was processed.</p>
              <ol className="transcript">
                {request.chat.map((m) => (
                  <li key={m.id} className={`t-${m.from}`}>
                    <b>{m.from === 'assistant' ? 'Assisa' : 'Customer'}</b>
                    <span>{m.text}</span>
                  </li>
                ))}
              </ol>
            </details>
          )}
        </div>

        <aside className="detail-side">
          <section className="panel">
            <h2>Checks</h2>
            <dl className="facts">
              <div><dt>Notice</dt><dd>{request.notice ? NOTICE[request.notice.choice] : 'Not shown yet'}</dd></div>
              <div><dt>Identity</dt><dd>{IDENTITY[request.identity.state]}{request.identity.ref && <span className="mono-ref small"> {request.identity.ref}</span>}</dd></div>
              <div><dt>Customer confirmed</dt><dd>{request.confirmedVersion !== null && request.confirmedVersion === request.version ? `Yes, version ${request.confirmedVersion}` : 'No'}</dd></div>
              <div><dt>Hidden from Assisa</dt><dd>{request.quarantined ? `${request.quarantined} sensitive value${request.quarantined > 1 ? 's' : ''}` : 'None found'}</dd></div>
            </dl>
          </section>
          <details className="panel fold">
            <summary>
              <h2>Audit trail <span className="fold-count">{count(request.audit.length, 'entry', 'entries')}</span></h2>
            </summary>
            <ol className="audit">
              {[...request.audit].reverse().map((event, i) => (
                <li key={i}>
                  <span className="mono">{formatDateTime(event.at)}</span>
                  <b>{event.action}</b>
                  <span>{event.actor}{event.detail ? ` · ${event.detail}` : ''}</span>
                </li>
              ))}
            </ol>
          </details>
          <details className="panel fold fold-history">
            <summary>
              <h2>History <span className="fold-count">who saved what, when</span></h2>
            </summary>
            <RequestHistory id={request.id} />
          </details>
        </aside>
      </div>
    </PinnedDecision.Provider>
  )
}
