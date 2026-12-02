import { useEffect, useRef } from 'react'
import { useStore } from '../../app/store'
import { needsDesk, urgentForStaff } from '../../features/case/caseRules'
import { confirmationNote } from '../../features/guest/formFirstEnd'
import { bankDone, type BankNeed } from '../../features/guest/kioskDemo'
import { firstName } from '../../features/kiosk/desk'
import { opaqueRef } from '../../features/request/fields'
import { formatTime } from '../../lib/format'
import type { AssistedRequest } from '../../types'
import ThemeToggle from '../atoms/ThemeToggle'
import CasePanel from './CasePanel'
import PrintSheet from './PrintSheet'

// "Now see what the bank sees": in the kiosk demo, the visitor steps behind the counter and plays the
// bank's staff member, the same steps as the desk (DeskPanel): the customer's ID, checked with the
// bank's own check; then Assisa's case, with each check and the bank's rule, and the decision she
// prepared (approve, or "I'll handle it", through the guest route: nothing is saved); then back to
// the customer, where Assisa tells them, aloud. In the staff console's own colours, so it is plainly
// the other side of the counter.

const Back = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path fill="currentColor" d="M10.8 5.3 12.2 6.7 7.9 11H20v2H7.9l4.3 4.3-1.4 1.4L4 12l6.8-6.7Z" />
  </svg>
)

export default function DemoBankView({ request, need, formName, onBack }: { request: AssistedRequest; need: BankNeed; /** One of the bank's own forms (not the complaint). */ formName?: string; onBack: () => void }) {
  const { identity } = useStore()
  const name = firstName(request) || 'The customer'
  const verified = request.identity.state === 'verified'
  const c = request.caseFile
  const decided = need === 'approve' && !!c && c.state !== 'approval'
  const done = bankDone(request)
  // Logged for the bank to look into, and nothing needs the customer's ID: they were told they can go.
  const noDesk = need === 'case' && !!c && !needsDesk(c)
  const idDone = verified || noDesk
  const title = useRef<HTMLHeadingElement>(null)
  useEffect(() => title.current?.focus({ preventScroll: true }), [])

  // Assisa says what the staff member's part is, and names the buttons.
  const said = noDesk
    ? `I logged it in the bank’s systems, and nothing in it needs ${name}’s ID, so I told them they can go: the bank contacts them. My checks are below, for whoever takes it.`
    : done
    ? need === 'case'
      ? `Done. Go back to ${name}: their screen now shows how it ended.`
      : `Done. Go back to ${name}, and I’ll tell them, aloud.`
    : need === 'approve'
      ? verified
        ? `The ID is checked. Approve the refund I prepared, or choose “I’ll handle it”. Either way, I’ll tell ${name}.`
        : 'I’ve done the checks and prepared a refund. Your part: check the ID first, then approve it, or choose “I’ll handle it”.'
      : need === 'case'
        ? c?.state === 'staff'
          ? `${urgentForStaff(c) ? 'This one is urgent. ' : ''}I checked it in the bank’s systems, and the next step is yours: you’ll find it under my checks. Check the ID first.`
          : 'I found the answer in the bank’s own records, and nothing needed doing at the bank. Check the ID, then see each check I made.'
        : formName
          ? `I filled in the bank’s own “${formName}” form with ${name}, by talking, and each answer is in its box. Check the ID, then it’s ready to print for them to sign.`
          : 'I couldn’t look into this one in the bank’s systems, so the form comes to you. Check the ID, then it’s ready to print for them to sign.'
  const second = need === 'approve' ? (decided ? 'The refund, decided' : 'Approve the refund Assisa prepared') : need === 'case' ? 'What Assisa checked, and found' : 'The form, ready to print for them to sign'
  const recent = [...request.audit].reverse()
  // What the customer did on their side: when they said yes, and which boxes they corrected first.
  const confirmation = confirmationNote(request)

  return (
    <section className="kd-bank" aria-labelledby="kd-bank-title">
      <div className="kd-turn" aria-hidden="true">
        <span>You’re the bank’s staff member now</span>
      </div>
      <header className="kd-bank-bar">
        <span className="kd-bank-mark" aria-hidden="true">A</span>
        <span className="kd-bank-where">
          <b>Staff view</b>
          <small>Sandbox Bank · the desk</small>
        </span>
        <span className="kd-role">
          <i aria-hidden="true" />
          You’re the staff member
        </span>
        <span className="kd-bank-tools">
          <ThemeToggle className="kd-icon" />
          <button type="button" className="kd-icon" onClick={onBack} aria-label="Back to the customer" data-tip="Back to the customer’s screen">
            <Back />
          </button>
        </span>
      </header>

      <div className="kd-bank-scroll">
        <div className="kd-bank-col">
          <div className="kd-hero">
            <p className="kd-eyebrow">Now see what the bank sees</p>
            <h1 id="kd-bank-title" ref={title} tabIndex={-1}>
              You’re the bank’s staff member now
            </h1>
            <p className="kd-lede">{name} filled in {formName ? `the “${formName}” form` : 'a complaint'} at the kiosk on their own{noDesk ? '. It’s in your queue: they didn’t need to come to the desk.' : ', and is nearby to show you their ID. They don’t need to queue.'}</p>
            {confirmation.at !== undefined && (
              <p className="kd-note">
                Confirmed by {name} at {formatTime(confirmation.at)}.{' '}
                {confirmation.corrected.length ? `Boxes they corrected: ${confirmation.corrected.join(', ')}.` : 'They corrected nothing.'}
              </p>
            )}
            <p className="kd-assisa" aria-live="polite">
              <span className="kd-a" aria-hidden="true">A</span>
              <span>
                <b>Assisa</b>
                {said}
              </span>
            </p>
          </div>

          <ol className="kd-steps">
            <li className={`kd-step${idDone ? ' is-done' : ' is-now'}`}>
              <span className="kd-num" aria-hidden="true">{idDone ? '✓' : '1'}</span>
              <div className="kd-step-body">
                <h2>Check {name}’s ID</h2>
                {noDesk && !verified ? (
                  <p className="kd-note">Not needed for this one: nothing in it moves money or touches the card.</p>
                ) : verified ? (
                  <p className="kd-ok">
                    Verified by the bank’s check
                    {request.identity.ref && <span className="mono-ref"> {request.identity.ref}</span>}
                  </p>
                ) : (
                  <>
                    <p className="kd-note">At a real desk you use the bank’s own ID check. Never type a BVN or NIN into Assisa.</p>
                    <button type="button" className="primary kd-verify" onClick={() => identity(request.id, 'verified', opaqueRef())}>
                      Verified (example)
                    </button>
                  </>
                )}
              </div>
            </li>
            <li className={`kd-step${need !== 'approve' || decided ? (idDone ? ' is-done' : '') : verified ? ' is-now' : ''}`}>
              <span className="kd-num" aria-hidden="true">{(need !== 'approve' || decided) && idDone ? '✓' : '2'}</span>
              <div className="kd-step-body">
                <h2>{second}</h2>
                {c ? (
                  <CasePanel request={request} bare />
                ) : (
                  <div className="kd-paper" tabIndex={0} aria-label="The bank’s form, filled in">
                    <PrintSheet request={request} />
                  </div>
                )}
              </div>
            </li>
            <li className={`kd-step${done ? ' is-now' : ''}`}>
              <span className="kd-num" aria-hidden="true">3</span>
              <div className="kd-step-body">
                <h2>Back to {name}</h2>
                <p className="kd-note">{noDesk ? 'Assisa has already told them they can go, and how the bank will reach them.' : done ? (need === 'case' ? 'Their screen shows how it ended.' : 'Assisa tells them how it ended, aloud, on the kiosk.') : `Once you’ve checked the ID${need === 'approve' ? ' and decided' : ''}.`}</p>
                <button type="button" className={done ? 'primary kd-back' : 'secondary kd-back'} onClick={onBack}>
                  <Back />
                  Back to the customer
                </button>
              </div>
            </li>
          </ol>

          <details className="kd-audit">
            <summary>The audit trail · {recent.length} entries</summary>
            <ol>
              {recent.map((e, i) => (
                <li key={`${e.at}-${i}`}>
                  <time>{formatTime(e.at)}</time>
                  <span>
                    <b>{e.actor}</b> · {e.action}
                    {e.detail && <small>{e.detail}</small>}
                  </span>
                </li>
              ))}
            </ol>
          </details>
        </div>
      </div>
    </section>
  )
}
