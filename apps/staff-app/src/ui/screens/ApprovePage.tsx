import { useCallback, useEffect, useMemo, useState } from 'react'
import { useStore } from '../../app/store'
import { approveToken, loadLink, type LinkState } from '../../features/case/approvePath'
import { decideByLink, type LinkSummary } from '../../features/case/casesApi'
import { naira, REFUSAL, staffCheckName, whenWords } from '../../features/case/caseWords'
import { useManagerAbove } from '../../features/case/useManagerAbove'
import { linesFor } from '../../features/language/lines'
import type { Staff } from '../../types'
import DecisionBar from '../molecules/DecisionBar'
import type { Decide } from '../molecules/decisionFlow'
import ThemeToggle from '../atoms/ThemeToggle'
import LoginScreen from './LoginScreen'

/** The customer's account, last 4 digits, from what Assisa found on it ("••••6789"). */
const accountIn = (s: LinkSummary) => s.caseFile.checks.find((c) => c.kind === 'account')?.fact?.match(/••••(\d{4})/)?.[1]

// The supervisor's phone, from a one-tap approval link: what Assisa found and prepared, and the one
// decision. Signed in first (the normal sign-in), then straight back here. No sidebar, nothing else.
export default function ApprovePage() {
  const { session } = useStore()
  if (!session) return <LoginScreen />
  return <LinkApproval staff={session} token={approveToken()} />
}

function LinkApproval({ staff, token }: { staff: Staff; token: string }) {
  const [state, setState] = useState<LinkState>({ kind: 'loading' })
  const [attempt, setAttempt] = useState(0)
  // “Yesterday, 3:12 pm” is said from when the page opened.
  const [now] = useState(() => Date.now())
  useEffect(() => {
    let live = true
    void loadLink(staff, token).then((got) => live && setState(got))
    return () => {
      live = false
    }
  }, [staff, token, attempt])
  const retry = useCallback(() => {
    setState({ kind: 'loading' })
    setAttempt((n) => n + 1)
  }, [])
  const summary = state.kind === 'summary' ? state.summary : undefined
  // A staff member opened a link for a refund above their limit: it is for a manager.
  const above = useManagerAbove(staff, summary?.caseFile.action?.amount ?? summary?.caseFile.txn?.amount ?? 0)
  const run = useMemo<Decide>(() => {
    const decide = (decision: 'approve' | 'decline') => async () => {
      const result = await decideByLink(staff, token, decision)
      // Decided: the page says so. Already decided or no longer valid: the link is done with too.
      if (result.ok && summary) setState({ kind: 'done', decision, summary })
      else if (!result.ok && (result.refusal === 'already-decided' || result.refusal === 'link-not-valid')) setState({ kind: 'refused', refusal: result.refusal })
      return result
    }
    return { approve: decide('approve'), decline: decide('decline') }
  }, [staff, token, summary])
  return <ApproveView state={state} run={run} onRetry={retry} now={now} managerAbove={above} />
}

/** The page itself, for each state. */
export function ApproveView({ state, run, onRetry, now, managerAbove }: { state: LinkState; run: Decide; onRetry: () => void; now: number; managerAbove?: number }) {
  return (
    <main className="ap" id="main">
      <header className="ap-top">
        <span className="logo">
          <span className="logo-mark">A</span>Assisa
        </span>
        <ThemeToggle className="ap-theme" />
      </header>
      <div className="ap-card" aria-busy={state.kind === 'loading'}>
        {state.kind === 'loading' && (
          <p className="ap-loading" role="status">
            <span className="login-spinner" aria-hidden="true" />
            Opening the case…
          </p>
        )}
        {state.kind === 'offline' && (
          <div className="ap-end">
            <h1>Can’t reach Assisa right now</h1>
            <p className="muted">Check the connection, then try again. Nothing has been decided.</p>
            <button type="button" className="secondary" onClick={onRetry}>Try again</button>
          </div>
        )}
        {state.kind === 'refused' && (
          <div className="ap-end">
            <span className="ap-seal is-stop" aria-hidden="true">!</span>
            <h1>{state.refusal === 'already-decided' ? 'Already decided' : 'This link can’t be used'}</h1>
            <p className="muted">{REFUSAL[state.refusal]}</p>
            <a className="secondary ap-console" href="/">Open the console</a>
          </div>
        )}
        {state.kind === 'done' && <Done state={state} />}
        {state.kind === 'summary' && <Summary summary={state.summary} run={run} now={now} managerAbove={managerAbove} />}
      </div>
    </main>
  )
}

function Summary({ summary: s, run, now, managerAbove }: { summary: LinkSummary; run: Decide; now: number; managerAbove?: number }) {
  const c = s.caseFile
  const txn = c.txn
  const minutes = Math.max(1, Math.round(s.expiresIn / 60))
  return (
    <>
      <p className="mono ap-kicker">
        {s.branch.toUpperCase()}
        {s.ticket && (
          <>
            {' · '}
            <span className="mono-ref">{s.ticket}</span>
          </>
        )}
      </p>
      <div className="ap-who">
        <span className="ap-avatar" aria-hidden="true">{s.customer ? s.customer[0].toUpperCase() : '?'}</span>
        <h1>{s.customer || 'The customer'}’s complaint</h1>
        {txn && (
          <p className="muted">
            {naira(txn.amount)}
            {txn.to ? ` to ${txn.to}` : ''}
            {txn.toBank ? `, ${txn.toBank}` : ''} · {whenWords(txn.at, now, linesFor('en'))}
          </p>
        )}
      </div>

      <section className="ap-found" aria-labelledby="ap-found">
        <h2 id="ap-found">What Assisa found</h2>
        <ol>
          {c.checks.map((check, i) => (
            <li key={`${check.kind}-${i}`} className={`is-${check.state}`}>
              <span className="ap-tick" aria-hidden="true">{check.state === 'problem' ? '!' : '✓'}</span>
              <span>
                <b>{staffCheckName(c, i)}</b>
                {check.fact && <span>{check.fact}</span>}
              </span>
            </li>
          ))}
        </ol>
      </section>

      <DecisionBar caseFile={c} account={accountIn(s)} run={run} declineWords="Hand back to the branch" declineAsk={{ ask: 'Hand it back to the branch? Nothing will be paid.', yes: 'Yes, hand it back' }} managerAbove={managerAbove} managerHint="Pass this link on to a manager: it still works." />
      <p className="ap-foot small muted">This link works once, for the next {minutes} min. Approving twice never pays twice.</p>
    </>
  )
}

function Done({ state }: { state: Extract<LinkState, { kind: 'done' }> }) {
  const c = state.summary.caseFile
  const amount = naira(c.action?.amount ?? c.txn?.amount ?? 0)
  const name = state.summary.customer || 'the customer'
  const approved = state.decision === 'approve'
  return (
    <div className="ap-end" role="status">
      <span className={`ap-seal${approved ? ' is-good' : ''}`} aria-hidden="true">{approved ? '✓' : '↩'}</span>
      <h1>{approved ? 'Approved.' : 'Handed back to the branch.'}</h1>
      <p>{approved ? `${amount} is on its way back to ${name}. The customer has been told.` : 'Nothing was paid. The branch has the case, with everything Assisa found.'}</p>
      {state.summary.ticket && <p className="small muted">Ticket <span className="mono-ref">{state.summary.ticket}</span></p>}
    </div>
  )
}
