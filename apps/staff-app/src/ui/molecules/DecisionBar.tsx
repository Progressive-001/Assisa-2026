import { useEffect, useMemo, useRef, useState } from 'react'
import { useStore } from '../../app/store'
import { absoluteLink } from '../../features/case/approvePath'
import { approvalLink } from '../../features/case/casesApi'
import { accountEnd, CASE_STATE, naira, preparedWords, REFUSAL, ruleShort, unverifiedAtKiosk } from '../../features/case/caseWords'
import { isGuest } from '../../features/guest/guest'
import { useManagerAbove } from '../../features/case/useManagerAbove'
import type { AssistedRequest, CaseFile } from '../../types'
import { useDecision, type Decide } from './decisionFlow'
import { copyText } from '../../lib/copyText'

type Props = {
  caseFile: CaseFile
  /** The customer's account, last 4 digits, when known. */
  account?: string
  /** At the kiosk, before the desk has checked the customer's ID: approving waits. */
  idFirst?: boolean
  run: Decide
  /** "Copy approval link": the link's full address, for a supervisor's phone. */
  onCopyLink?: () => Promise<string>
  /** Pinned to the top while the page scrolls (the request page, the live screen). */
  sticky?: boolean
  /** What the buttons say after the decision. The phone page shows its own. */
  doneWords?: { approve: string; decline: string }
  /** The second button: "I'll handle it" at the desk; on a supervisor's phone, back to the branch. */
  declineWords?: string
  /** What it asks before it goes (it can't be taken back), and the button that says yes. */
  declineAsk?: { ask: string; yes: string }
  /** The staff limit, when this refund is above what the signed-in person may approve: a manager
   *  must. There is no Approve button then (the server would refuse it): the way forward is the
   *  link for a manager, or handling it themselves. */
  managerAbove?: number
  /** What to do about it, where there is no link to copy (the phone page: pass this one on). */
  managerHint?: string
}

const DONE = { approve: 'Approved. Assisa is telling the customer.', decline: 'It’s yours now. Nothing was paid.' }
const DECLINE_ASK = { ask: 'Handle it yourself? Nothing will be paid.', yes: 'Yes, I’ll handle it' }

// What Assisa prepared and the one decision it needs, kept in sight: Approve, or "I'll handle it".
// The request page, the live screen and the phone approval page all use it.
export default function DecisionBar({ caseFile: c, account, idFirst = false, run, onCopyLink, sticky = false, doneWords = DONE, declineWords = 'I’ll handle it', declineAsk = DECLINE_ASK, managerAbove, managerHint }: Props) {
  const [flow, pressed] = useDecision(run)
  const [copy, setCopy] = useState<'idle' | 'busy' | 'copied' | 'failed'>('idle')
  const timer = useRef(0)
  useEffect(() => () => window.clearTimeout(timer.current), [])
  const amount = naira(c.action?.amount ?? c.txn?.amount ?? 0)
  const busy = flow.step === 'busy'
  const forManager = managerAbove !== undefined

  const copyLink = async () => {
    if (!onCopyLink || copy === 'busy') return
    setCopy('busy')
    try {
      await copyText(await onCopyLink())
      setCopy('copied')
    } catch {
      setCopy('failed')
    }
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setCopy('idle'), 2400)
  }
  const tip = copy === 'copied' ? 'Copied' : copy === 'failed' ? 'Couldn’t make the link. Try again.' : 'Copy a one-tap approval link, for a supervisor’s phone'

  return (
    <section className={`db${sticky ? ' is-sticky' : ''}${flow.step === 'confirm' ? ' is-asking' : ''}${flow.step === 'done' ? ' is-done' : ''}`} aria-label={CASE_STATE.approval.label}>
      <div className="db-main">
        <span className="db-mark" aria-hidden="true">
          <svg viewBox="0 0 24 24">
            <path d="M4 12a8 8 0 1 0 2.35-5.66" />
            <path d="M4 4.5v4h4" />
            <path d="M9.5 9.5h4a1.75 1.75 0 0 1 0 3.5h-3a1.75 1.75 0 0 0 0 3.5h4M12 8v1.5M12 16.5V18" />
          </svg>
        </span>
        <div className="db-what">
          <p className="db-k">{flow.step === 'done' ? 'Decided' : forManager ? 'Needs a manager' : CASE_STATE.approval.label}</p>
          <p className="db-v">{preparedWords(c, account)}</p>
          <p className="db-rule">{forManager && flow.step !== 'done' ? `Above the ${naira(managerAbove)} you can approve.` : ruleShort(c)}</p>
        </div>
      </div>

      <div className="db-actions">
        {flow.step === 'done' ? (
          <p className="db-done" role="status">
            <span aria-hidden="true">✓</span>
            {doneWords[flow.decision]}
          </p>
        ) : flow.step === 'confirm' ? (
          // Either decision is final: one more question, with Cancel beside it (and on Escape).
          <span className="db-sure" role="group" aria-label={flow.decision === 'approve' ? `Approve ${amount}?` : declineAsk.ask} onKeyDown={(e) => e.key === 'Escape' && pressed('cancel')}>
            <span className="db-ask">{flow.decision === 'approve' ? `Approve ${amount}?` : declineAsk.ask}</span>
            <button type="button" className={flow.decision === 'approve' ? 'primary' : 'secondary'} onClick={() => pressed('yes')} autoFocus>
              {flow.decision === 'approve' ? 'Yes, approve' : declineAsk.yes}
            </button>
            <button type="button" className="ghost" onClick={() => pressed('cancel')}>Cancel</button>
          </span>
        ) : forManager ? (
          // Above what this person may approve: the link for a manager is the way forward.
          <>
            {onCopyLink && (
              <button type="button" className="primary db-approve db-link" onClick={copyLink} disabled={copy === 'busy'}>
                {copy === 'copied' ? 'Link copied' : copy === 'failed' ? 'Couldn’t make the link. Try again' : 'Copy link for a manager'}
              </button>
            )}
            <button type="button" className="secondary" onClick={() => pressed('decline')} disabled={busy}>
              {busy && flow.decision === 'decline' ? 'Handing it over…' : declineWords}
            </button>
          </>
        ) : (
          <>
            <button type="button" className="primary db-approve" onClick={() => pressed('approve')} disabled={busy || idFirst} title={idFirst ? REFUSAL['id-not-checked'] : undefined}>
              {busy && flow.decision === 'approve' ? 'Paying it back…' : 'Approve'}
            </button>
            <button type="button" className="secondary" onClick={() => pressed('decline')} disabled={busy}>
              {busy && flow.decision === 'decline' ? 'Handing it over…' : declineWords}
            </button>
            {onCopyLink && (
              <button type="button" className={`db-icon${copy === 'copied' ? ' is-copied' : ''}`} onClick={copyLink} aria-label="Copy approval link" data-tip={tip}>
                {copy === 'copied' ? (
                  <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5" /></svg>
                ) : (
                  <svg viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M10 14a4.5 4.5 0 0 0 6.36 0l3-3a4.5 4.5 0 0 0-6.36-6.36l-1.25 1.25" />
                    <path d="M14 10a4.5 4.5 0 0 0-6.36 0l-3 3a4.5 4.5 0 0 0 6.36 6.36l1.25-1.25" />
                  </svg>
                )}
              </button>
            )}
          </>
        )}
      </div>

      {idFirst && flow.step !== 'done' && <p className="db-note">{REFUSAL['id-not-checked']} They filled this in at the kiosk, so the refund waits for the bank’s ID check.</p>}
      {forManager && flow.step !== 'done' && (
        <p className="db-note">{managerHint ?? (onCopyLink ? 'Send a manager the link: it opens this case on their phone.' : 'Ask a manager to open this case.')}</p>
      )}
      <p className="db-refusal" role="alert">{flow.step === 'refused' ? REFUSAL[flow.refusal] : ''}</p>
      <span className="sr-only" role="status">{copy === 'copied' ? 'Approval link copied' : ''}</span>
    </section>
  )
}

/** The decision bar for a request in this console: decided through the store, which catches every
 *  screen up. The link to copy only once the request is saved (the server makes it). */
export function CaseDecision({ request, sticky = true }: { request: AssistedRequest; sticky?: boolean }) {
  const { approveCase, declineCase, session, saving } = useStore()
  const id = request.id
  const run = useMemo<Decide>(() => ({ approve: () => approveCase(id), decline: () => declineCase(id) }), [approveCase, declineCase, id])
  // Above what this staff member may approve: a manager must (never on an example: nothing is approved there).
  const above = useManagerAbove(request.example ? null : session, request.caseFile?.action?.amount ?? request.caseFile?.txn?.amount ?? 0)
  if (!request.caseFile) return null
  const linkable = !!session && !isGuest() && !request.example && saving.savedIds.has(id)
  const copy = linkable ? async () => absoluteLink((await approvalLink(session, id)).url) : undefined
  return <DecisionBar caseFile={request.caseFile} account={accountEnd(request)} idFirst={unverifiedAtKiosk(request)} run={run} onCopyLink={copy} sticky={sticky} managerAbove={above} />
}
