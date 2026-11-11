import { useEffect, useMemo, useState } from 'react'
import { useStore } from '../../app/store'
import { approvalRows, type ApprovalRow } from '../../features/case/caseList'
import { CASE_STATE, naira, REFUSAL, ruleShort } from '../../features/case/caseWords'
import { firstName } from '../../features/kiosk/desk'
import { formatTime } from '../../lib/format'
import { useDecision, type Decide } from '../molecules/decisionFlow'

/** "4 min", "1 h 5 min": how long a case has waited. */
const waited = (ms: number) => {
  const min = Math.max(0, Math.floor(ms / 60_000))
  if (min < 1) return 'just now'
  return min < 60 ? `${min} min` : `${Math.floor(min / 60)} h ${min % 60} min`
}

const amountOf = (row: ApprovalRow) => {
  const c = row.request.caseFile
  return naira(c?.action?.amount ?? c?.txn?.amount ?? 0)
}

// The dashboard's "Needs your approval": refunds Assisa prepared that need a staff member. Approve
// from here (it asks once more first), or open the case. The same case can be decided from another
// console or a supervisor's phone; whoever is first, the row leaves every screen.
export default function ApprovalQueue() {
  const { requests } = useStore()
  const rows = approvalRows(requests)
  // Who was just approved here, said for a few seconds after their row leaves.
  const [said, setSaid] = useState<string | null>(null)
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 30_000)
    return () => window.clearInterval(t)
  }, [])
  useEffect(() => {
    if (!said) return
    const t = window.setTimeout(() => setSaid(null), 6000)
    return () => window.clearTimeout(t)
  }, [said])

  if (!rows.length && !said) return null
  return (
    <section className="apq" aria-labelledby="apq-title">
      <div className="idq-head">
        <span className="apq-icon" aria-hidden="true">
          <svg viewBox="0 0 24 24">
            <path d="M4 12a8 8 0 1 0 2.35-5.66" />
            <path d="M4 4.5v4h4" />
            <path d="M9.5 9.5h4a1.75 1.75 0 0 1 0 3.5h-3a1.75 1.75 0 0 0 0 3.5h4M12 8v1.5M12 16.5V18" />
          </svg>
        </span>
        <div className="idq-title">
          <h2 id="apq-title">
            {CASE_STATE.approval.label}
            <span className="apq-count" aria-label={`${rows.length} waiting`}>{rows.length}</span>
          </h2>
          <p>Refunds Assisa prepared after checking the bank’s systems. Moving money needs a person: approve it, or open the case to see what she found.</p>
        </div>
        <span className="idq-live" title="Decisions made on another console or a phone show here by themselves, every 20 seconds">
          <i aria-hidden="true" />
          Live
        </span>
      </div>

      {said && (
        <p className="apq-said" role="status">
          <span aria-hidden="true">✓</span>
          {said}
        </p>
      )}
      {rows.length > 0 && (
        <ol className="idq-list">
          {rows.map((row) => (
            <ApprovalItem key={row.request.id} row={row} now={now} onApproved={setSaid} />
          ))}
        </ol>
      )}
    </section>
  )
}

function ApprovalItem({ row, now, onApproved }: { row: ApprovalRow; now: number; onApproved: (said: string) => void }) {
  const { approveCase, declineCase, go, session } = useStore()
  const r = row.request
  const id = r.id
  const name = firstName(r)
  const amount = amountOf(row)
  const run = useMemo<Decide>(
    () => ({
      approve: async () => {
        const result = await approveCase(id)
        if (result?.ok) onApproved(`Approved. ${amount} is on its way back to ${name || 'the customer'}.`)
        return result
      },
      decline: () => declineCase(id),
    }),
    [approveCase, declineCase, id, amount, name, onApproved],
  )
  const [flow, pressed] = useDecision(run)
  const c = r.caseFile
  const what = r.values.complaintType?.value
  const busy = flow.step === 'busy'

  return (
    <li className={`idq-row apq-row${row.idFirst ? ' is-waiting' : ''}${flow.step === 'confirm' ? ' is-asking' : ''}`}>
      <span className="idq-avatar" aria-hidden="true">{name ? name[0].toUpperCase() : '?'}</span>
      <div className="idq-who">
        <b className="idq-name">{name || 'Customer'}</b>
        <span className="idq-meta">
          {what && <span>{what}</span>}
          {what && <span aria-hidden="true">·</span>}
          <b className="apq-amount">{amount}</b>
          {c?.ticket && <span aria-hidden="true">·</span>}
          {c?.ticket && <span className="mono-ref">{c.ticket}</span>}
          {session?.access === 'manager' && <span aria-hidden="true">·</span>}
          {session?.access === 'manager' && <span>{r.branch}</span>}
        </span>
        <span className="idq-meta">
          <span>{formatTime(row.since)}, waiting {waited(now - row.since)}</span>
          {r.channel === 'kiosk' && <span className="tag-kiosk">Kiosk</span>}
        </span>
        {c && <span className="apq-rule">{ruleShort(c)}</span>}
      </div>
      <div className="idq-actions apq-actions">
        {row.idFirst ? (
          <span className="apq-wait" title={REFUSAL['id-not-checked']}>Check ID first</span>
        ) : flow.step === 'confirm' ? (
          <>
            <span className="apq-ask">Approve {amount}?</span>
            <button type="button" className="primary" onClick={() => pressed('yes')} autoFocus>Yes</button>
            <button type="button" className="ghost" onClick={() => pressed('cancel')}>Cancel</button>
          </>
        ) : (
          <button type="button" className="primary" onClick={() => pressed('approve')} disabled={busy}>
            {busy ? 'Paying it back…' : `Approve ${amount}`}
          </button>
        )}
        {flow.step !== 'confirm' && (
          <button type="button" className="secondary" onClick={() => go({ name: 'request', id })}>
            Open
          </button>
        )}
      </div>
      {flow.step === 'refused' && (
        <p className="apq-refusal" role="alert">{REFUSAL[flow.refusal]}</p>
      )}
    </li>
  )
}
