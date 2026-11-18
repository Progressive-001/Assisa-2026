import { useEffect, useMemo, useRef, useState } from 'react'
import { useStore } from '../../app/store'
import { formOf } from '../../data/forms'
import { absoluteLink } from '../../features/case/approvePath'
import { approvalLink } from '../../features/case/casesApi'
import { countsExamples, needState, needsYou, takeable, waitWords, type NeedRow } from '../../features/case/caseList'
import { naira, REFUSAL } from '../../features/case/caseWords'
import { isGuest } from '../../features/guest/guest'
import { useApprovalLimit, useManagerAbove } from '../../features/case/useManagerAbove'
import { firstName } from '../../features/kiosk/desk'
import { useDecision, type Decide } from '../molecules/decisionFlow'

/** Copies text; on a page that isn't secure (a phone on the branch network), the old way. */
async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text)
  } catch {
    const box = document.createElement('textarea')
    box.value = text
    box.setAttribute('readonly', '')
    box.style.position = 'fixed'
    box.style.opacity = '0'
    document.body.append(box)
    box.select()
    const ok = document.execCommand('copy')
    box.remove()
    if (!ok) throw new Error('copy')
  }
}

const whose = (row: NeedRow) => (row.group === 'mine' ? 'For you' : row.group === 'others' ? `For ${row.request.assignedTo}` : '')

export const CheckIcon = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <circle cx="12" cy="12" r="9" />
    <path d="m8 12.5 2.7 2.7L16 9.8" />
  </svg>
)

// "Needs you": every customer waiting on a person, in one list. An ID check at the desk and a refund
// to approve are one row when they are the same customer. The longest wait first. Each row has one
// main action; the rest is under "⋯". Decided on another console or a phone, the row leaves by itself.
// The longest wait glows amber, and the money is the row's largest figure. With the demo sign-in the
// example requests are listed too, but there is nothing to approve on them.
export default function NeedsYou({ loading = false }: { loading?: boolean }) {
  const { requests, session } = useStore()
  const rows = needsYou(requests, session, countsExamples(session))
  // Who was just approved here, said for a few seconds after their row leaves.
  const [said, setSaid] = useState<string | null>(null)
  // The waits keep counting while the dashboard is open.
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

  if (loading) {
    return (
      <ol className="nx" aria-busy="true" aria-label="Loading">
        {[0, 1].map((i) => (
          <li key={i} className="nx-row is-loading">
            <span className="nx-avatar shimmer" />
            <span className="nx-main">
              <span className="shimmer shimmer-line" />
              <span className="shimmer shimmer-line is-short" />
            </span>
          </li>
        ))}
      </ol>
    )
  }

  return (
    <>
      {said && (
        <p className="nx-said" role="status">
          <CheckIcon />
          {said}
        </p>
      )}
      {rows.length === 0 ? (
        !said && (
          <p className="nx-clear">
            <CheckIcon />
            <b>All clear.</b>
            <span>Assisa will bring customers here when they need you.</span>
          </p>
        )
      ) : (
        <ol className="nx" aria-labelledby="needs-line">
          {rows.map((row, i) => (
            <NeedItem key={row.request.id} row={row} now={now} onApproved={setSaid} longest={i === 0 && row.group !== 'others'} />
          ))}
        </ol>
      )}
    </>
  )
}

function NeedItem({ row, now, onApproved, longest }: { row: NeedRow; now: number; onApproved: (said: string) => void; longest: boolean }) {
  const { approveCase, declineCase, go, take, session, saving } = useStore()
  const r = row.request
  const id = r.id
  const name = firstName(r)
  const amount = naira(row.amount ?? 0)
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
  const busy = flow.step === 'busy'
  const asking = flow.step === 'confirm'
  const open = () => go({ name: 'request', id })
  // A refund above what this person may approve needs a manager: the row offers the link for one,
  // not an Approve button the server would refuse. A manager is told why it has come to them.
  const limit = useApprovalLimit()
  const above = useManagerAbove(r.example ? null : session, row.amount ?? 0)
  const forManager = row.kind === 'approve' && above !== undefined
  const aboveStaff = row.kind === 'approve' && session?.access === 'manager' && !r.example && (row.amount ?? 0) > limit
  const [copied, setCopied] = useState<'no' | 'yes' | 'failed'>('no')
  useEffect(() => {
    if (copied === 'no') return
    const t = window.setTimeout(() => setCopied('no'), 2400)
    return () => window.clearTimeout(t)
  }, [copied])
  const what = r.values.complaintType?.value ?? formOf(r).name
  const tag = whose(row)
  // A supervisor's one-tap link, once the server has the request.
  const linkable = row.kind === 'approve' && !!session && !isGuest() && !r.example && saving.savedIds.has(id)
  const copyLink = async () => copyText(absoluteLink((await approvalLink(session!, id)).url))
  const more = [
    ...(row.kind === 'approve' || takeable(row) ? [{ label: 'Open', run: open }] : []),
    // (When the row's own button is the link for a manager, it isn't listed twice.)
    ...(linkable && !forManager ? [{ label: 'Copy approval link', run: copyLink }] : []),
  ]
  const copyForManager = () =>
    void copyLink().then(
      () => setCopied('yes'),
      () => setCopied('failed'),
    )

  return (
    <li className={`nx-row is-${row.kind}${row.group === 'others' ? ' is-others' : ''}${asking ? ' is-asking' : ''}${longest ? ' is-longest' : ''}`}>
      <span className="nx-avatar" aria-hidden="true">{name ? name[0].toUpperCase() : '?'}</span>
      <div className="nx-main">
        <p className="nx-title">
          <b>{name || 'Customer'}</b>
          <span className="nx-wait" title={longest ? 'The longest wait' : 'Waiting'}>
            {longest && <i aria-hidden="true" />}
            {waitWords(now - row.since)}
          </span>
          {session?.access === 'manager' && <span>{r.branch}</span>}
          {tag && <em className={`nx-for for-${row.group}`}>{tag}</em>}
          {forManager && <em className="nx-for for-manager">Needs a manager</em>}
          {aboveStaff && <em className="nx-for for-manager" title={`Above the ${naira(limit)} a staff member can approve`}>Above staff limit</em>}
        </p>
        <p className="nx-state">
          <i aria-hidden="true" />
          {needState(row)}
          <span className="nx-what">{what}</span>
        </p>
        {flow.step === 'refused' && <p className="nx-refusal" role="alert">{REFUSAL[flow.refusal]}</p>}
      </div>
      {row.amount !== undefined ? <span className="nx-amount">{amount}</span> : <span className="nx-amount is-none" aria-hidden="true" />}
      <div className="nx-act">
        {row.kind === 'approve' ? (
          asking ? (
            <>
              <span className="nx-ask">Approve {amount}?</span>
              <button type="button" className="primary" onClick={() => pressed('yes')} autoFocus>Yes</button>
              <button type="button" className="ghost" onClick={() => pressed('cancel')}>Cancel</button>
            </>
          ) : r.example ? (
            // An example: shown as it would be, but there is nothing to approve.
            <span className="nx-tipped" data-tip="Example: nothing to approve" tabIndex={0}>
              <button type="button" className="primary" disabled aria-describedby={`nx-ex-${id}`}>{`Approve ${amount}`}</button>
              <span id={`nx-ex-${id}`} className="sr-only">Example: nothing to approve</span>
            </span>
          ) : forManager ? (
            linkable ? (
              <button type="button" className="secondary" onClick={copyForManager} title={`Above the ${naira(above)} you can approve`}>
                {copied === 'yes' ? 'Link copied' : copied === 'failed' ? 'Couldn’t make the link' : 'Copy link for a manager'}
              </button>
            ) : (
              <button type="button" className="secondary" onClick={open}>Open</button>
            )
          ) : (
            <button type="button" className="primary" onClick={() => pressed('approve')} disabled={busy}>
              {busy ? 'Paying it back…' : `Approve ${amount}`}
            </button>
          )
        ) : takeable(row) ? (
          <button type="button" className="secondary" onClick={() => take(id)}>Take this one</button>
        ) : (
          <button type="button" className="secondary" onClick={open}>Open</button>
        )}
      </div>
      {more.length > 0 && !asking ? <More who={name || 'this customer'} items={more} /> : <span className="nx-more-gap" aria-hidden="true" />}
    </li>
  )
}

/** "⋯": the row's other actions, in a small menu. */
function More({ who, items }: { who: string; items: { label: string; run: () => void | Promise<void> }[] }) {
  const [open, setOpen] = useState(false)
  const [note, setNote] = useState('')
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const away = (e: PointerEvent) => !box.current?.contains(e.target as Node) && setOpen(false)
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('pointerdown', away)
    document.addEventListener('keydown', esc)
    return () => {
      document.removeEventListener('pointerdown', away)
      document.removeEventListener('keydown', esc)
    }
  }, [open])
  useEffect(() => {
    if (!note) return
    const t = window.setTimeout(() => setNote(''), 2400)
    return () => window.clearTimeout(t)
  }, [note])
  const pick = async (item: (typeof items)[number]) => {
    setOpen(false)
    try {
      await item.run()
      if (item.label.startsWith('Copy')) setNote('Link copied')
    } catch {
      setNote('Couldn’t make the link. Try again.')
    }
  }
  return (
    <div className="nx-more" ref={box}>
      <button type="button" className="nx-more-btn" aria-label={`More for ${who}`} data-tip={note || 'More'} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="5.5" cy="12" r="1.4" />
          <circle cx="12" cy="12" r="1.4" />
          <circle cx="18.5" cy="12" r="1.4" />
        </svg>
      </button>
      {open && (
        <div className="nx-menu" role="menu" aria-label={`More for ${who}`}>
          {items.map((item) => (
            <button key={item.label} type="button" role="menuitem" onClick={() => void pick(item)}>{item.label}</button>
          ))}
        </div>
      )}
      <span className="sr-only" role="status">{note}</span>
    </div>
  )
}
