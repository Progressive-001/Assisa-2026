import { useEffect, useState, type KeyboardEvent } from 'react'
import ArrowIcon from '../atoms/ArrowIcon'
import useInView from '../../lib/hooks/useInView'
import usePrefersReducedMotion from '../../lib/hooks/usePrefersReducedMotion'

// Illustrative, synthetic requests. This preview never submits to an institution.
type Field = { label: string; value: string; status: 'Understood' | 'Needs confirmation' | 'Optional'; heard?: string }
type Scenario = {
  id: string
  name: string
  said: string
  /** Words in `said` that each field was taken from. */
  spans: { text: string; field: number }[]
  intent: { label: string }
  fields: Field[]
  readback: { k: string; v: string }[]
}

const SCENARIOS: Scenario[] = [
  {
    id: 'transfer',
    name: 'Failed transfer',
    said: 'I sent ₦12,500 to my sister in the mobile app on Monday, but she never received it.',
    spans: [
      { text: '₦12,500', field: 1 },
      { text: 'mobile app', field: 3 },
      { text: 'Monday', field: 2 },
      { text: 'never received it', field: 0 },
    ],
    intent: { label: 'Trace a failed transfer' },
    fields: [
      { label: 'Type', value: 'Failed transfer', status: 'Understood', heard: 'never received it' },
      { label: 'Amount', value: '₦12,500', status: 'Understood', heard: '₦12,500' },
      { label: 'Date', value: '26 Oct 2026', status: 'Needs confirmation', heard: 'Monday' },
      { label: 'Channel', value: 'Mobile app', status: 'Understood', heard: 'mobile app' },
      { label: 'Reference', value: 'Not provided', status: 'Optional' },
    ],
    readback: [
      { k: 'Amount', v: '₦12,500' },
      { k: 'Date', v: '26 Oct 2026' },
      { k: 'Type', v: 'Failed transfer' },
      { k: 'Channel', v: 'Mobile app' },
      { k: 'Reference', v: 'Not provided' },
    ],
  },
  {
    id: 'debit',
    name: 'Unauthorised debit',
    said: '₦50,000 left my account yesterday and I did not authorise it.',
    spans: [
      { text: '₦50,000', field: 1 },
      { text: 'yesterday', field: 2 },
      { text: 'did not authorise it', field: 0 },
    ],
    intent: { label: 'Report an unauthorised debit' },
    fields: [
      { label: 'Type', value: 'Unauthorised transaction', status: 'Understood', heard: 'did not authorise it' },
      { label: 'Amount', value: '₦50,000', status: 'Understood', heard: '₦50,000' },
      { label: 'Date', value: '1 Nov 2026', status: 'Needs confirmation', heard: 'yesterday' },
      { label: 'Reference', value: 'Not provided', status: 'Optional' },
    ],
    readback: [
      { k: 'Amount', v: '₦50,000' },
      { k: 'Date', v: '1 Nov 2026' },
      { k: 'Type', v: 'Unauthorised transaction' },
      { k: 'Reference', v: 'Not provided' },
    ],
  },
  {
    id: 'atm',
    name: 'Card kept by ATM',
    said: 'The ATM outside the branch kept my card this morning.',
    spans: [
      { text: 'ATM outside the branch', field: 1 },
      { text: 'kept my card', field: 0 },
      { text: 'this morning', field: 2 },
    ],
    intent: { label: 'Report a card kept by an ATM' },
    fields: [
      { label: 'Type', value: 'Card retained by ATM', status: 'Understood', heard: 'kept my card' },
      { label: 'Location', value: 'Branch ATM', status: 'Understood', heard: 'ATM outside the branch' },
      { label: 'Date', value: '2 Nov 2026', status: 'Needs confirmation', heard: 'this morning' },
      { label: 'Reference', value: 'Not provided', status: 'Optional' },
    ],
    readback: [
      { k: 'Type', v: 'Card retained by ATM' },
      { k: 'Location', v: 'Branch ATM' },
      { k: 'Date', v: '2 Nov 2026' },
      { k: 'Reference', v: 'Not provided' },
    ],
  },
]

type Channel = 'voice' | 'text' | 'staff'
const CHANNELS: { id: Channel; label: string; head: string; doing: string; ms: number }[] = [
  { id: 'voice', label: 'Voice', head: 'Customer said', doing: 'Listening', ms: 25 },
  { id: 'text', label: 'Text', head: 'Customer typed', doing: 'Customer typing', ms: 19 },
  { id: 'staff', label: 'Staff help', head: 'Staff entered, with the customer', doing: 'Staff entering', ms: 22 },
]

const TYPE_MS = 22 // per character typed into a field
const EXTRACT_MS = 340 // "Extracting…" shimmer before a value appears
/** How long the finished read-back waits for the customer, then how long "confirmed" shows before the next example. */
const HOLD_MS = 3600
const CONFIRMED_MS = 2800

function buildSchedule(s: Scenario, sayMs: number) {
  const saidEnd = 300 + s.said.length * sayMs
  const intentStart = saidEnd + 250
  const intentEnd = intentStart + 950
  let cursor = intentEnd + 300
  const fields = s.fields.map((f) => {
    const start = cursor
    const typeStart = start + EXTRACT_MS
    const end = typeStart + f.value.length * TYPE_MS
    cursor = end + 240
    return { start, typeStart, end }
  })
  const fieldsDone = cursor
  const reviewEnd = fieldsDone + 900
  const rows = s.readback.map((_, i) => reviewEnd + 300 + i * 240)
  const ready = reviewEnd + 300 + s.readback.length * 240 + 150
  const confirmAt = ready + HOLD_MS
  return { saidEnd, intentStart, intentEnd, fields, fieldsDone, reviewEnd, rows, ready, confirmAt, end: confirmAt + CONFIRMED_MS }
}

const schedules = Object.fromEntries(
  CHANNELS.map((c) => [c.id, SCENARIOS.map((s) => buildSchedule(s, c.ms))]),
) as Record<Channel, ReturnType<typeof buildSchedule>[]>

const typed = (text: string, start: number, msPer: number, t: number) =>
  text.slice(0, Math.max(0, Math.min(text.length, Math.floor((t - start) / msPer))))

/** Split the customer's words into plain text and the spans each field came from. */
function segments(s: Scenario) {
  const marks = s.spans
    .map((sp) => ({ start: s.said.indexOf(sp.text), end: s.said.indexOf(sp.text) + sp.text.length, field: sp.field }))
    .filter((m) => m.start >= 0)
    .sort((a, b) => a.start - b.start)
  const out: { text: string; start: number; field?: number }[] = []
  let pos = 0
  for (const m of marks) {
    if (m.start > pos) out.push({ text: s.said.slice(pos, m.start), start: pos })
    out.push({ text: s.said.slice(m.start, m.end), start: m.start, field: m.field })
    pos = m.end
  }
  if (pos < s.said.length) out.push({ text: s.said.slice(pos), start: pos })
  return out
}

function ChannelIcon({ id }: { id: Channel }) {
  if (id === 'voice')
    return (
      <span className="wave" aria-hidden="true">
        <i /><i /><i /><i /><i />
      </span>
    )
  return (
    <svg className="said-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
      {id === 'text' ? (
        <>
          <rect x="3" y="6" width="18" height="12" rx="2.5" />
          <path d="M7 10h.01M11 10h.01M15 10h.01M8 14h8" />
        </>
      ) : (
        <>
          <circle cx="12" cy="8" r="3.5" />
          <path d="M5 20a7 7 0 0 1 14 0" />
        </>
      )}
    </svg>
  )
}

type HeroDemoProps = { showToast: (message: string) => void }

export default function HeroDemo({ showToast }: HeroDemoProps) {
  const [ref, inView] = useInView<HTMLDivElement>(0.3)
  const reducedMotion = usePrefersReducedMotion()
  // It plays by itself: each example fills in, waits for the customer, is confirmed, then the next begins.
  const [clock, setClock] = useState({ index: 0, t: 0 })
  const [channel, setChannel] = useState<Channel>('voice')
  const [paused, setPaused] = useState(false)
  const [confirmed, setConfirmed] = useState(false)
  const [correctionRequested, setCorrectionRequested] = useState(false)
  const [hoverField, setHoverField] = useState<number | null>(null)
  const [pinnedField, setPinnedField] = useState<number | null>(null)

  const running = !reducedMotion && inView && !paused && pinnedField === null

  useEffect(() => {
    if (!running) return
    let last = performance.now()
    const id = window.setInterval(() => {
      const now = performance.now()
      const dt = now - last
      last = now
      setClock((c) => {
        const t = c.t + dt
        // At the end of one example, the next one begins.
        if (t >= schedules[channel][c.index].end) return { index: (c.index + 1) % SCENARIOS.length, t: 0 }
        return { index: c.index, t }
      })
    }, 40)
    return () => window.clearInterval(id)
  }, [running, channel])

  const s = SCENARIOS[clock.index]
  const sch = schedules[channel][clock.index]
  const ch = CHANNELS.find((c) => c.id === channel)!
  // With reduced motion, a still, finished example waiting for the customer.
  const t = reducedMotion ? sch.ready : clock.t

  const inputting = t < sch.saidEnd
  const understanding = t >= sch.saidEnd && t < sch.intentEnd
  const intentShown = t >= sch.intentStart + 450
  const flagged = s.fields.findIndex((f) => f.status === 'Needs confirmation')
  const flagShown = flagged >= 0 && t >= sch.fields[flagged].end
  const ready = t >= sch.ready
  // Confirmed by the visitor's click, or by the example as it plays.
  const isConfirmed = confirmed || (!reducedMotion && !correctionRequested && t >= sch.confirmAt)
  const focusField = pinnedField ?? hoverField

  const phase = inputting
    ? { key: 'listen', label: ch.doing }
    : understanding
      ? { key: 'extract', label: 'Understanding' }
      : t < sch.fieldsDone
        ? { key: 'extract', label: 'Extracting' }
        : t < sch.reviewEnd
          ? { key: 'check', label: 'Staff review' }
          : isConfirmed
            ? { key: 'done', label: 'Confirmed · staff take over' }
            : { key: 'confirm', label: ready ? 'Awaiting confirmation' : 'Customer reviewing' }

  const restart = (index: number, nextChannel: Channel = channel) => {
    setClock({ index, t: 0 })
    setChannel(nextChannel)
    setPaused(false)
    setConfirmed(false)
    setCorrectionRequested(false)
    setHoverField(null)
    setPinnedField(null)
  }

  // The visitor's answer holds the example still; Play carries on with the next one.
  const onConfirm = () => {
    if (!ready) return
    setConfirmed(true)
    setCorrectionRequested(false)
    setPaused(true)
    showToast('Preview only: nothing is sent. In the product, staff take it from here.')
  }
  const onWrong = () => {
    if (!ready) return
    setCorrectionRequested(true)
    setConfirmed(false)
    setPaused(true)
    showToast('Preview only. In the product, Assisa goes back to just that detail.')
  }

  const togglePin = (i: number) => setPinnedField((p) => (p === i ? null : i))
  const onFieldKey = (i: number) => (event: KeyboardEvent) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      togglePin(i)
    }
  }

  const typedLength = Math.max(0, Math.min(s.said.length, Math.floor((t - 300) / ch.ms)))

  return (
    <div className="hero-demo">
      <div ref={ref} className="mock-shell" aria-label="Interactive illustration of the Assisa staff and customer screens">
        <div className="mock-top">
          <i /><i /><i />
          <span className="mono" style={{ marginLeft: 8 }}>assisa · new assisted request</span>
          <span className="mock-phase" data-phase={phase.key} aria-hidden="true"><span />{phase.label}</span>
          {!reducedMotion && (
            <button
              className="mock-ctl"
              type="button"
              aria-label={paused ? 'Play the demo' : 'Pause the demo'}
              onClick={() => {
                if (paused && (confirmed || correctionRequested)) {
                  // After the visitor answered, carry on with the next example.
                  setClock({ index: (clock.index + 1) % SCENARIOS.length, t: 0 })
                  setConfirmed(false)
                  setCorrectionRequested(false)
                }
                setPaused((p) => !p)
              }}
            >
              <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                {paused ? <path d="M8 5.5v13l10.5-6.5z" /> : <path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z" />}
              </svg>
            </button>
          )}
        </div>

        <div className="mock-app">
          <div className="panel">
            <div className="panel-head">
              <h4>Staff review</h4>
              <div className="channel" role="group" aria-label="How the customer explains">
                {CHANNELS.map((c) => (
                  <button key={c.id} type="button" aria-pressed={channel === c.id} onClick={() => restart(clock.index, c.id)}>
                    {c.label}
                  </button>
                ))}
              </div>
            </div>

            <div className={`said${inputting ? ' is-live' : ''}`} data-channel={channel}>
              <div className="said-head">
                <ChannelIcon id={channel} />
                {ch.head}
              </div>
              <p>
                “
                {segments(s).map((seg) => {
                  const visible = seg.text.slice(0, Math.max(0, Math.min(seg.text.length, typedLength - seg.start)))
                  if (!visible) return null
                  if (seg.field === undefined) return <span key={seg.start}>{visible}</span>
                  const fs = sch.fields[seg.field]
                  const picked = t >= fs.typeStart
                  const isFlag = s.fields[seg.field].status === 'Needs confirmation'
                  const cls = ['hl', picked ? 'is-picked' : '', picked && isFlag ? 'is-flag' : '', focusField === seg.field ? 'is-focus' : '']
                    .filter(Boolean)
                    .join(' ')
                  return <mark key={seg.start} className={cls}>{visible}</mark>
                })}
                {inputting && <span className="caret" />}
                {!inputting && '”'}
              </p>
            </div>

            <div className={`intent${understanding && !intentShown ? ' is-thinking' : ''}${intentShown ? ' is-in' : ''}`}>
              <span className="intent-k">Intent</span>
              {intentShown ? (
                <>
                  <span className="intent-v">{s.intent.label}</span>
                  <span className="src">Understood</span>
                </>
              ) : (
                <span className="intent-wait">{understanding ? 'Understanding…' : 'Waiting for the customer'}</span>
              )}
            </div>

            {s.fields.map((f, i) => {
              const fs = sch.fields[i]
              const state = t < fs.start ? 'empty' : t < fs.typeStart ? 'extracting' : 'filled'
              const typing = state === 'filled' && t < fs.end
              const isFlagged = f.status === 'Needs confirmation' && t >= fs.end
              const canFocus = state === 'filled' && !typing
              const cls = [
                state === 'extracting' ? 'is-extracting' : '',
                isFlagged ? 'warn' : '',
                canFocus ? 'is-clickable' : '',
                canFocus && focusField === i ? 'is-focus' : '',
              ]
                .filter(Boolean)
                .join(' ')
              return (
                <div className="field" key={f.label}>
                  <label>
                    {f.label}
                    {state === 'filled' && !typing && (
                      <span className={`label-tag${f.status === 'Needs confirmation' ? ' is-check' : f.status === 'Optional' ? ' is-optional' : ''}`}>{f.status}</span>
                    )}
                  </label>
                  <div
                    className={cls}
                    {...(canFocus
                      ? {
                          role: 'button',
                          tabIndex: 0,
                          'aria-pressed': pinnedField === i,
                          'aria-label': `${f.label}: show where this value came from`,
                          onMouseEnter: () => setHoverField(i),
                          onMouseLeave: () => setHoverField(null),
                          onClick: () => togglePin(i),
                          onKeyDown: onFieldKey(i),
                        }
                      : {})}
                  >
                    {state === 'extracting' && <span className="extracting">Extracting…</span>}
                    {state === 'filled' && (
                      <>
                        {f.heard && <span className="heard">“{f.heard}” <ArrowIcon /></span>}
                        <span>{typed(f.value, fs.typeStart, TYPE_MS, t)}</span>
                        {typing && <span className="caret" />}
                      </>
                    )}
                  </div>
                </div>
              )
            })}

            <div className="mock-badges">
              {pinnedField !== null ? (
                <span className="badge b-ok"><i />Showing the source · click the field to resume</span>
              ) : (
                <>
                  {flagShown && <span className="badge b-amber"><i style={{ background: 'var(--color-amber)' }} />Needs confirmation</span>}
                  {correctionRequested && <span className="badge b-amber"><i style={{ background: 'var(--color-amber)' }} />Correction requested</span>}
                  <span className="badge">Synthetic example · not submitted</span>
                </>
              )}
            </div>
          </div>

          <div className="panel cust-mock">
            <h4>Customer read-back</h4>
            <p className="sub">Illustrative details · synthetic data</p>
            {s.readback.map((row, i) => (
              <div className={`kv${t >= sch.rows[i] ? ' is-in' : ' is-pending'}`} key={row.k}>
                <span>
                  {row.k}
                  {t >= sch.rows[i] && s.fields.find((field) => field.label === row.k)?.status === 'Needs confirmation' && (
                    <small className="kv-needs-confirm">Needs confirmation</small>
                  )}
                </span>
                <b>{t >= sch.rows[i] ? row.v : ''}</b>
              </div>
            ))}
            <button
              className={`cust-btn cust-confirm${ready && !isConfirmed ? ' is-ready' : ''}${isConfirmed ? ' is-done' : ''}${!ready ? ' is-waiting' : ''}`}
              type="button"
              onClick={onConfirm}
              disabled={!ready}
              aria-pressed={isConfirmed}
            >
              {isConfirmed ? '✓ Confirmed' : '✓ Yes, this is correct'}
            </button>
            <button
              className={`cust-btn cust-alt${!ready ? ' is-waiting' : ''}`}
              type="button"
              onClick={onWrong}
              disabled={!ready}
              aria-pressed={correctionRequested}
            >
              Something is wrong
            </button>
            <p className={`cust-status${isConfirmed ? ' is-done' : correctionRequested ? ' is-fix' : ''}`} role="status">
              <i aria-hidden="true" />
              {isConfirmed
                ? 'Confirmed by the customer. Staff take it from here.'
                : correctionRequested
                  ? 'Back to that one detail; nothing else changes.'
                  : ready
                    ? 'Waiting for the customer to confirm.'
                    : 'Preparing the read-back…'}
            </p>
            <p className="sub cust-note">Preview only: nothing is submitted and no reference is created.</p>
          </div>
        </div>
      </div>

      <div className="demo-picker" role="group" aria-label="Try another request">
        <span>Try a request</span>
        {SCENARIOS.map((sc, i) => (
          <button key={sc.id} type="button" aria-pressed={clock.index === i} onClick={() => restart(i)}>
            {sc.name}
          </button>
        ))}
      </div>
    </div>
  )
}
