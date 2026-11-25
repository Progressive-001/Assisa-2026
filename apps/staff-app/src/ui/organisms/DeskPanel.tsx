import { useStore } from '../../app/store'
import { formOf } from '../../data/forms'
import { deskStage, firstName, ID_CHECKS, waitingSince } from '../../features/kiosk/desk'
import { useIdCheck } from '../../features/request/useIdCheck'
import { formatTime } from '../../lib/format'
import SendPanel from './SendPanel'
import CasePanel from './CasePanel'

// At the desk: a form the customer filled at the kiosk on their own. What to do comes first, in two
// steps: the bank's own ID check (the same check as in the console), then printing the form for the
// customer to sign, or Assisa's case. A different name on the bank's record waits for review.
export default function DeskPanel({ id }: { id: string }) {
  const { requests, session, reviewName, take } = useStore()
  // The ID check is recorded on the server, as the signed-in staff member.
  const idCheck = useIdCheck(id)
  const request = requests.find((r) => r.id === id)
  if (!request) return null
  const stage = deskStage(request)

  if (stage === 'at-kiosk') {
    return (
      <section className="dk dk-wait" aria-label="At the kiosk">
        <span className="dk-pulse" aria-hidden="true" />
        <p>
          <b>Filling it in at the kiosk now.</b> It moves to “Waiting for ID check” once they confirm.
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
    <section className="dk" aria-labelledby="desk-title">
      <header className="dk-head">
        <div className="dk-title">
          <h2 id="desk-title">At the desk</h2>
          <p className="dk-lead">
            Check {name ? `${name}’s` : 'their'} ID, then {c ? 'finish the case with them.' : 'print the form to sign.'}
          </p>
        </div>
        <dl className="dk-facts">
          <div>
            <dt>For</dt>
            <dd>
              {request.assignedTo === session?.name ? 'You' : request.assignedTo ?? 'Anyone available'}
              {!request.assignedTo && request.status === 'draft' && (
                <button type="button" className="ghost small-btn dk-take" onClick={() => take(request.id)}>Take this one</button>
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
        </dl>
      </header>

      <ol className="dk-steps">
        <li className={`dk-step${checked ? ' is-done' : ' is-now'}`}>
          <span className="dk-num" aria-hidden="true">{checked ? '✓' : '1'}</span>
          <div className="dk-body">
            <h3>Check their ID</h3>
            {request.identity.state === 'verified' ? (
              <p className="dk-ok">
                Verified by the bank’s check{request.identity.ref && <span className="mono-ref small"> {request.identity.ref}</span>}
              </p>
            ) : request.identity.state === 'needs-review' ? (
              <>
                {(request.staffChecks ?? []).filter((c) => c.key === 'customerName').map((c, i) => (
                  <p key={i} className="dk-alert" role="status">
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
                  <p className="dk-alert is-stop" role="status">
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
                      disabled={idCheck.busy}
                      onClick={() => void idCheck.check(c.state)}
                    >
                      {c.label}
                    </button>
                  ))}
                </div>
                {idCheck.trouble && <p className="dk-alert is-stop" role="alert">{idCheck.trouble}</p>}
              </>
            )}
          </div>
        </li>
        {c ? (
          <li className={`dk-step${caseDone ? ' is-done' : canPrint ? ' is-now' : ''}`}>
            <span className="dk-num" aria-hidden="true">{caseDone ? '✓' : '2'}</span>
            <div className="dk-body">
              <h3>{c.state === 'approval' ? 'Approve the refund Assisa prepared' : 'Go through Assisa’s case with them'}</h3>
              <CasePanel request={request} bare />
            </div>
          </li>
        ) : (
          <li className={`dk-step${request.status === 'printed' ? ' is-done' : canPrint ? ' is-now' : ''}`}>
            <span className="dk-num" aria-hidden="true">{request.status === 'printed' ? '✓' : '2'}</span>
            <div className="dk-body">
              <h3>Print the form for them to sign</h3>
              {canPrint ? <SendPanel request={request} /> : <p className="small muted">Once their ID is checked.</p>}
            </div>
          </li>
        )}
      </ol>
    </section>
  )
}
