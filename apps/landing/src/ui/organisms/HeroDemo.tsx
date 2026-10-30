import { useEffect, useState, type KeyboardEvent } from 'react'
import ArrowIcon from '../atoms/ArrowIcon'
import useInView from '../../lib/hooks/useInView'
import usePrefersReducedMotion from '../../lib/hooks/usePrefersReducedMotion'

// Illustrative, synthetic requests. One loop:
// customer input -> understanding (intent) -> extracting -> staff check -> customer confirms -> awaiting bank -> submitted.
type Field = { label: string; value: string; conf: number; heard?: string }
type Scenario = {
  id: string
  name: string
  said: string
  /** Words in `said` that each field was taken from. */
  spans: { text: string; field: number }[]
  intent: { label: string; conf: number }
  fields: Field[]
  readback: { k: string; v: string }[]
  reference: string
}

const SCENARIOS: Scenario[] = [
  {
    id: 'debit',
    name: 'Unauthorised debit',
    said: '₦50,000 left my account yesterday and I did not authorise it.',
    spans: [
      { text: '₦50,000', field: 1 },
      { text: 'yesterday', field: 2 },
      { text: 'did not authorise it', field: 0 },
    ],
    intent: { label: 'Report an unauthorised debit', conf: 94 },
    fields: [
      { label: 'Complaint', value: 'Unauthorised transaction', conf: 96 },
      { label: 'Amount', value: '₦50,000', conf: 99 },
      { label: 'Date', value: '27 Oct 2026', heard: 'Yesterday', conf: 71 },
    ],
    readback: [
      { k: 'Amount', v: '₦50,000' },
      { k: 'Date', v: '27 Oct 2026' },
      { k: 'Type', v: 'Unauthorised transaction' },
    ],
    reference: 'CMP-48213',
  },
  {
    id: 'transfer',
    name: 'Failed transfer',
    said: 'I sent ₦12,500 to my sister on Monday but she never received it.',
    spans: [
      { text: '₦12,500', field: 1 },
      { text: 'Monday', field: 2 },
      { text: 'never received it', field: 0 },
    ],
    intent: { label: 'Trace a failed transfer', conf: 91 },
    fields: [
      { label: 'Complaint', value: 'Failed transfer', conf: 93 },
      { label: 'Amount', value: '₦12,500', conf: 99 },
      { label: 'Date', value: '26 Oct 2026', heard: 'Monday', conf: 68 },
    ],
    readback: [
      { k: 'Amount', v: '₦12,500' },
      { k: 'Date', v: '26 Oct 2026' },
      { k: 'Type', v: 'Failed transfer' },
    ],
    reference: 'CMP-48247',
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
    intent: { label: 'Recover a card kept by an ATM', conf: 96 },
    fields: [
      { label: 'Complaint', value: 'Card retained by ATM', conf: 97 },
      { label: 'Location', value: 'Branch ATM', conf: 92 },
      { label: 'Date', value: '29 Oct 2026', heard: 'This morning', conf: 74 },
    ],
    readback: [
      { k: 'Type', v: 'Card retained by ATM' },
      { k: 'Location', v: 'Branch ATM' },
      { k: 'Date', v: '29 Oct 2026' },
    ],
    reference: 'CMP-48251',
  },
]

type Channel = 'voice' | 'text' | 'staff'
const CHANNELS: { id: Channel; label: string; head: string; doing: string; ms: number }[] = [
  { id: 'voice', label: 'Voice', head: 'Customer said', doing: 'Listening', ms: 30 },
  { id: 'text', label: 'Text', head: 'Customer typed', doing: 'Customer typing', ms: 22 },
  { id: 'staff', label: 'Staff help', head: 'Staff entered, with the customer', doing: 'Staff entering', ms: 26 },
]

const TYPE_MS = 34 // per character typed into a field
const EXTRACT_MS = 520 // "Extracting…" shimmer before a value appears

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
  const checked = fieldsDone + 1600
  const rows = s.readback.map((_, i) => checked + 400 + i * 280)
  const ready = checked + 400 + s.readback.length * 280 + 150
  const press = ready + 2800
  const submitted = press + 1700
  const end = submitted + 3200
  return { saidEnd, intentStart, intentEnd, fields, fieldsDone, checked, rows, ready, press, submitted, end }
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
  const [clock, setClock] = useState({ index: 0, t: 0 })
  const [channel, setChannel] = useState<Channel>('voice')
  const [paused, setPaused] = useState(false)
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
        if (t >= schedules[channel][c.index].end) return { index: (c.index + 1) % SCENARIOS.length, t: 0 }
        return { index: c.index, t }
      })
    }, 40)
    return () => window.clearInterval(id)
  }, [running, channel])

  const s = SCENARIOS[clock.index]
  const sch = schedules[channel][clock.index]
  const ch = CHANNELS.find((c) => c.id === channel)!
  // With reduced motion, show the finished form waiting for the customer.
  const t = reducedMotion ? sch.ready : clock.t

  const inputting = t < sch.saidEnd
  const understanding = t >= sch.saidEnd && t < sch.intentEnd
  const intentShown = t >= sch.intentStart + 450
  const flagged = s.fields.findIndex((f) => f.heard)
  const flagShown = flagged >= 0 && t >= sch.fields[flagged].end
  const checked = t >= sch.checked
  const ready = t >= sch.ready && t < sch.press
  const pressed = t >= sch.press
  const submitted = t >= sch.submitted
  const focusField = pinnedField ?? hoverField

  const phase = inputting
    ? { key: 'listen', label: ch.doing }
    : understanding
      ? { key: 'extract', label: 'Understanding' }
      : t < sch.fieldsDone
        ? { key: 'extract', label: 'Extracting' }
        : !checked
          ? { key: 'check', label: 'Staff check' }
          : !pressed
            ? { key: 'confirm', label: 'Customer confirming' }
            : !submitted
              ? { key: 'await', label: 'Awaiting bank' }
              : { key: 'done', label: 'Submitted' }

  const restart = (index: number, nextChannel: Channel = channel) => {
    setClock({ index, t: 0 })
    setChannel(nextChannel)
    setHoverField(null)
    setPinnedField(null)
  }

  const onConfirm = () => {
    if (ready) setClock((c) => ({ ...c, t: schedules[channel][c.index].press }))
    else showToast('Demo only, this landing page does not submit anything')
  }
  const onWrong = () => {
    showToast('In the product, this returns to that one answer')
    if (ready) setClock((c) => ({ ...c, t: schedules[channel][c.index].fieldsDone }))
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
              onClick={() => setPaused((p) => !p)}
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
                  const isFlag = Boolean(s.fields[seg.field].heard) && !checked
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
                  <span className="intent-conf">
                    <span className="meter"><span style={{ width: `${s.intent.conf}%` }} /></span>
                    {s.intent.conf}%
                  </span>
                </>
              ) : (
                <span className="intent-wait">{understanding ? 'Understanding…' : 'Waiting for the customer'}</span>
              )}
            </div>

            {s.fields.map((f, i) => {
              const fs = sch.fields[i]
              const state = t < fs.start ? 'empty' : t < fs.typeStart ? 'extracting' : 'filled'
              const typing = state === 'filled' && t < fs.end
              const isFlagged = Boolean(f.heard) && t >= fs.end && !checked
              const isChecked = Boolean(f.heard) && checked
              const canFocus = state === 'filled' && !typing
              const cls = [
                state === 'extracting' ? 'is-extracting' : '',
                isFlagged ? 'warn' : '',
                isChecked ? 'ok' : '',
                canFocus ? 'is-clickable' : '',
                canFocus && focusField === i ? 'is-focus' : '',
              ]
                .filter(Boolean)
                .join(' ')
              return (
                <div className="field" key={f.label}>
                  <label>
                    {f.label}{f.heard && !checked ? ' (please check)' : ''}
                    {isChecked && <span className="label-tag">✓ Checked by staff</span>}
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
                        {!typing && !isChecked && (
                          <span className="src">{`${f.heard ? 'AI-inferred' : 'AI'} · ${f.conf}%`}</span>
                        )}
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
                  {flagShown && !checked && <span className="badge b-amber"><i style={{ background: 'var(--color-amber)' }} />1 field needs checking</span>}
                  {checked && <span className="badge b-ok"><i />All fields checked</span>}
                  <span className="badge">All edits logged</span>
                </>
              )}
            </div>
          </div>

          <div className="panel cust-mock">
            <h4>Customer read-back</h4>
            <p className="sub">Check before we send</p>
            {s.readback.map((row, i) => (
              <div className={`kv${t >= sch.rows[i] ? ' is-in' : ' is-pending'}`} key={row.k}>
                <span>{row.k}</span>
                <b>{t >= sch.rows[i] ? row.v : ''}</b>
              </div>
            ))}
            <button
              className={`cust-btn cust-confirm${ready ? ' is-ready' : ''}${pressed ? ' is-done' : ''}${t < sch.ready ? ' is-waiting' : ''}`}
              type="button"
              onClick={onConfirm}
            >
              {pressed ? '✓ Confirmed by customer' : '✓ Yes, this is correct'}
            </button>
            {!pressed ? (
              <button className={`cust-btn cust-alt${t < sch.ready ? ' is-waiting' : ''}`} type="button" onClick={onWrong}>
                Something is wrong
              </button>
            ) : (
              <div className={`cust-status${submitted ? ' is-sub' : ''}`} aria-hidden="true">
                {submitted ? <>✓ Submitted · Ref {s.reference}</> : <><span className="cust-wait" />Waiting for the bank…</>}
              </div>
            )}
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
