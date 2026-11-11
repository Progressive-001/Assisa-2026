import { useStore } from '../../app/store'
import { formOf } from '../../data/forms'
import { caseNote, deskStage, firstName, ID_CHECKS, waitingSince } from '../../features/kiosk/desk'
import { opaqueRef } from '../../features/request/fields'
import { formatTime } from '../../lib/format'
import SendPanel from './SendPanel'
import CasePanel from './CasePanel'

// At the desk: a form the customer filled at the kiosk on their own. What to do comes first, in two
// steps: the bank's own ID check (the same check as in the console), then printing the form for the
// customer to sign. A different name on the bank's record waits for the staff member's review.
export default function DeskPanel({ id }: { id: string }) {
  const { requests, session, identity, reviewName, take } = useStore()
  const request = requests.find((r) => r.id === id)
  if (!request) return null
  const stage = deskStage(request)

  if (stage === 'at-kiosk') {
    return (
      <section className="desk desk-wait" aria-label="At the kiosk">
        <span className="desk-pulse" aria-hidden="true" />
        <p>
          <b>The customer is filling this in at the kiosk now.</b> It moves to “Waiting for ID check” on your dashboard as soon as they confirm it.
        </p>
      </section>
    )
  }

  const form = formOf(request)
  const checked = request.identity.state === 'verified' || request.identity.state === 'needs-review'
  const canPrint = request.identity.state === 'verified'
  const name = firstName(request)
  // A complaint Assisa looked into while the customer walked over: step 2 is her case, not printing.
  const c = request.caseFile
  const caseDone = !!c && (c.state === 'done' || c.state === 'staff')

  return (
    <section className="desk" aria-labelledby="desk-title">
      <header className="desk-head">
        <span className="desk-tag">Kiosk</span>
        <h2 id="desk-title">At the desk</h2>
        <p className="desk-lead">
          {c ? 'The customer filled this at the kiosk, and Assisa has already looked into it. Check their ID, then finish the case with them.' : 'The customer filled this at the kiosk. Check their ID, then print the form for them to sign.'}
        </p>
        <dl className="desk-facts">
          <div>
            <dt>Customer</dt>
            <dd>{name || 'Not given'}</dd>
          </div>
          <div>
            <dt>For</dt>
            <dd>
              {request.assignedTo === session?.name ? 'You' : request.assignedTo ?? 'Anyone available'}
              {!request.assignedTo && request.status === 'draft' && (
                <button type="button" className="ghost small-btn desk-take" onClick={() => take(request.id)}>Take this one</button>
              )}
            </dd>
          </div>
          <div>
            <dt>Language</dt>
            <dd>{request.language === 'pcm' ? 'Pidgin' : 'English'}</dd>
          </div>
          <div>
            <dt>Waiting since</dt>
            <dd>{formatTime(waitingSince(request))}</dd>
          </div>
          {c && (
            <div>
              <dt>Assisa’s case</dt>
              <dd>{caseNote(request)}</dd>
            </div>
          )}
        </dl>
      </header>

      <ol className="desk-steps">
        <li className={`desk-step${checked ? ' is-done' : ' is-now'}`}>
          <span className="desk-num" aria-hidden="true">{checked ? '✓' : '1'}</span>
          <div className="desk-body">
            <h3>Check their ID</h3>
            {request.identity.state === 'verified' ? (
              <p className="desk-ok">
                Verified by the bank’s check{request.identity.ref && <span className="mono-ref small"> {request.identity.ref}</span>}
              </p>
            ) : request.identity.state === 'needs-review' ? (
              <>
                {(request.staffChecks ?? []).filter((c) => c.key === 'customerName').map((c, i) => (
                  <p key={i} className="desk-alert" role="status">
                    The name on the bank’s record, <b>{request.identity.bankName ?? 'on file'}</b>, differs from the one the customer gave{c.said ? `, “${c.said}”` : ''}. Check it with them, correct the form if needed, then mark it reviewed.
                  </p>
                ))}
                <div className="send-row">
                  <button type="button" className="primary" onClick={() => reviewName(request.id)}>Name reviewed</button>
                </div>
              </>
            ) : (
              <>
                {(request.identity.state === 'not-verified' || request.identity.state === 'unavailable') && (
                  <p className="desk-alert is-stop" role="status">
                    {request.identity.state === 'not-verified'
                      ? 'The bank’s check didn’t verify the customer. Don’t print the form: help them the bank’s usual way.'
                      : 'The bank’s check couldn’t be done. Try it again, or help the customer the bank’s usual way.'}
                  </p>
                )}
                <p className="small">{form.identityReason ? `${form.identityReason} ` : ''}Use the bank’s own system. Never type a BVN or NIN into Assisa.</p>
                <p className="small muted">Demo: the bank’s check returned…</p>
                <div className="send-row">
                  {ID_CHECKS.map((c) => (
                    <button
                      key={c.state}
                      type="button"
                      className={c.state === 'verified' ? 'primary' : 'ghost'}
                      onClick={() => identity(request.id, c.state, c.state === 'verified' ? opaqueRef() : undefined)}
                    >
                      {c.label}
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>
        </li>
        {c ? (
          <li className={`desk-step${caseDone ? ' is-done' : canPrint ? ' is-now' : ''}`}>
            <span className="desk-num" aria-hidden="true">{caseDone ? '✓' : '2'}</span>
            <div className="desk-body">
              <h3>{c.state === 'approval' ? 'Approve the refund Assisa prepared' : 'Go through Assisa’s case with them'}</h3>
              <CasePanel request={request} bare />
            </div>
          </li>
        ) : (
          <li className={`desk-step${request.status === 'printed' ? ' is-done' : canPrint ? ' is-now' : ''}`}>
            <span className="desk-num" aria-hidden="true">{request.status === 'printed' ? '✓' : '2'}</span>
            <div className="desk-body">
              <h3>Print the form for them to sign</h3>
              {canPrint ? <SendPanel request={request} /> : <p className="small muted">Once their ID is checked.</p>}
            </div>
          </li>
        )}
      </ol>
    </section>
  )
}
