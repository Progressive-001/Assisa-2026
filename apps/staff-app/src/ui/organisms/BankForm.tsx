import { fillingKey } from '../../features/kiosk/filling'
import { centreScroll, firstWritten, nearCentre } from '../../features/kiosk/follow'
import { Fragment, useEffect, useRef, useState, type ReactNode } from 'react'
import { field, formOf, isComplaint } from '../../data/forms'
import { display, needsCheck } from '../../features/request/fields'
import { isKiosk } from '../../features/kiosk/kiosk'
import { onScreen } from '../../features/kiosk/reveal'
import { glideWithin } from '../../lib/smoothScroll'
import { useRevealed } from '../../features/kiosk/useReveal'
import { formatDateTime } from '../../lib/format'
import type { AssistedRequest, FieldDef, FieldValue } from '../../types'
import EditField from '../molecules/EditField'
import RealForm from './RealForm'

// The bank's own form, laid out like the paper original. The complaint form keeps the sections
// Nigerian banks and the CBN ask for (customer details, complaint details, resolution,
// declaration, bank use); any other form follows its own printed sections, with the boxes the
// customer fills in by hand (a signature, a PIN box) listed for the counter.
// On screen it fills in live as the customer talks (and staff can correct any box);
// printed, it is the same form for the customer to sign.

type Props = {
  request: AssistedRequest
  mode: 'live' | 'print'
  onEdit?: (key: string, value: string) => void
  /** The boxes an answer just landed in, while a phone shows the paper: brought to the middle, and marked. */
  written?: readonly string[]
  /** The paper is on screen (a phone turns between it and the conversation). */
  paperShown?: boolean
  /** Form-first (features/kiosk/formFirst.ts, stage two): a pen rests on the box she is asking about,
   *  so the eye is led to it the way a person across the counter would point. Purely additive: the
   *  spotlight and the fresh-ink colour stay exactly as they were, and nothing about the answer
   *  changes. With reduced motion the pen is drawn where it belongs and never travels. */
  pen?: boolean
}

const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'

/** A wide box for details that run long. */
const wideFor = (def: FieldDef) => ['longtext', 'address', 'email'].includes(def.kind) || def.key === 'customerName' || def.label.length > 28

/** A finger on the paper just now: it is the customer's to move, not ours. */
const HANDS_OFF_MS = 1500

const reduceMotion = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches

export default function BankForm({ request, mode, onEdit, written, paperShown, pen = false }: Props) {
  const [editing, setEditing] = useState<string | null>(null)
  const form = formOf(request)
  const complaint = isComplaint(form)
  // The complaint form and the sample form are made up for the demo; an uploaded form is the bank's own.
  const synthetic = complaint || form.id.startsWith('sample-')
  const live = mode === 'live'
  const canEdit = live && !!onEdit && request.status === 'draft'
  // At the kiosk the form is on a public screen, beside the conversation: private details are masked
  // the same way as on the read-back card, until the customer asks to see them there ("Show my
  // details", features/kiosk/reveal.ts). Staff (the console) and the printed form show everything.
  const guarded = live && !onEdit && isKiosk()
  const revealed = useRevealed(request.id)
  /** A box's value as this screen shows it. */
  const shown = (def: FieldDef, v?: FieldValue) => (guarded ? onScreen(def, v, revealed) : display(def, v))
  const asked = request.phase === 'ask' ? request.asking?.key : undefined
  // While Assisa reads the customer's latest message, the box it's about to fill shimmers:
  // the box she asked about, the name, or the description while the customer tells what happened.
  // (One definition, shared with the phone's turn to the paper: features/kiosk/filling.ts.)
  const filling = live ? fillingKey(request) : undefined
  /*
   * Keep the box she is asking about in view. On the landing page the form is a panel the length of a
   * sheet of paper with only its first third on screen, so the box being filled could be well below the
   * fold: the visitor watching saw a form that never changed while she asked about a field they could
   * not see. It now slides that box into view, smoothly, and leaves it there. Only when the box is
   * outside the panel's window — never a nudge while it is already visible.
   */
  const formRef = useRef<HTMLElement>(null)
  /*
   * On a phone the paper and the conversation take turns on the screen. When an answer lands, the
   * screen turns to the paper, and this brings the box that was just written (the first, in the
   * form's order, when one message filled several; a correction higher up the page the same) to the
   * middle of the window, with the answer in it. It waits until the paper is on screen: a hidden
   * window has no size, and a scroll worked out on it was lost. Opened with nothing just written (the
   * Form button), it opens at the box she is asking about now. Never while a finger is on the paper.
   */
  const wasShown = useRef(true)
  const lastWritten = useRef<readonly string[] | undefined>(undefined)
  const handsOn = useRef({ down: false, at: 0 })
  useEffect(() => {
    const window_ = live ? formRef.current?.closest<HTMLElement>('.kb-form-page, .fp-paper') : null
    if (!window_) return
    const down = () => (handsOn.current = { down: true, at: Date.now() })
    const up = () => (handsOn.current = { down: false, at: Date.now() })
    const moved = () => (handsOn.current.at = Date.now())
    const events: [string, () => void][] = [
      ['touchstart', down],
      ['pointerdown', down],
      ['touchend', up],
      ['touchcancel', up],
      ['pointerup', up],
      ['touchmove', moved],
      ['wheel', moved],
    ]
    for (const [name, fn] of events) window_.addEventListener(name, fn, { passive: true })
    return () => {
      for (const [name, fn] of events) window_.removeEventListener(name, fn)
    }
  }, [live])
  useEffect(() => {
    const root = formRef.current
    const window_ = live ? root?.closest<HTMLElement>('.kb-form-page, .fp-paper') : null
    if (!root || !window_) return
    const visible = window_.clientHeight > 0
    const opened = visible && !wasShown.current
    wasShown.current = visible
    if (!visible) return
    const fresh = written !== lastWritten.current
    lastWritten.current = written
    const hands = handsOn.current
    if (hands.down || Date.now() - hands.at < HANDS_OFF_MS) return
    const order = [...root.querySelectorAll<HTMLElement>('[data-cf]')].map((e) => e.dataset.cf ?? '')
    const focus = written?.length ? firstWritten(written, order) : (filling ?? asked)
    if (!focus) return
    const box = root.querySelector<HTMLElement>(`[data-cf="${focus}"]`)
    if (!box) return
    const b = box.getBoundingClientRect()
    const w = window_.getBoundingClientRect()
    const behavior = reduceMotion() ? 'auto' : 'smooth'
    // Just written, or just turned to: to the middle.
    if (opened || (written?.length && fresh)) {
      const at = { top: b.top - w.top, height: b.height }
      if (nearCentre(at, { height: window_.clientHeight })) return
      window_.scrollTo({ top: centreScroll(at, { scrollTop: window_.scrollTop, height: window_.clientHeight, scrollHeight: window_.scrollHeight }), behavior })
      return
    }
    // While an answer is on show, the next question waits its turn.
    if (written?.length) return
    // Otherwise (beside the conversation, or held open): the box she is asking about, only when it is
    // outside the window — never a nudge while it is already visible.
    const below = b.bottom > w.bottom - 12
    const above = b.top < w.top + 12
    if (!below && !above) return
    window_.scrollTo({ top: window_.scrollTop + (b.top - w.top) - w.height * 0.34, behavior })
  }, [filling, asked, live, written, paperShown])
  /*
   * "Show my details" is about the whole sheet, not one box: the customer asks to see the private
   * values, and the sheet beside the card can be longer than the space it is drawn in. So when they
   * ask, the form travels down its own window to the end — slowly, a little at a time, so the eye can
   * follow the paper moving rather than find itself somewhere else. Once, per tap: it does not repeat
   * while they stay revealed.
   */
  const wasRevealed = useRef(false)
  useEffect(() => {
    const askedToSee = revealed && !wasRevealed.current
    wasRevealed.current = revealed
    if (!askedToSee || !live || !guarded) return
    const window_ = formRef.current?.closest<HTMLElement>('.kb-form-page')
    if (!window_) return
    glideWithin(window_, window_.scrollHeight - window_.clientHeight, { ms: 1600 })
  }, [revealed, live, guarded])
  const bank = form.institution ?? 'Sandbox Bank Plc'
  // A blank form at the kiosk, before the conversation, has no draft yet ('—'): no number on it.
  const serial = /\w/.test(request.id) ? request.id : ''
  const confirmed = request.confirmedVersion !== null && request.confirmedVersion === request.version
  const printed = [...request.audit].reverse().find((e) => e.action === 'Printed the form' || e.action === 'Reprinted the form')

  const stateOf = (def: FieldDef) => {
    const v = request.values[def.key]
    return [
      def.key === asked ? 'is-asked' : '',
      live && written?.includes(def.key) ? 'is-written' : '',
      def.key === filling ? 'is-filling' : '',
      needsCheck(def, v) ? 'is-check' : '',
      live && v?.source === 'ai-inferred' && !v.checked ? 'is-ai' : '',
      !v?.value && !v?.skipped ? 'is-empty' : '',
    ]
      .filter(Boolean)
      .join(' ')
  }

  /** One labelled box with its value; click to correct it on screen. */
  const box = (k: string, wide = false, tall = false) => {
    const def = field(form, k)
    if (!def) return null
    const v = request.values[k]
    // The account number goes in ten cells, a figure to each, as the paper form prints it.
    const comb = def.kind === 'account' && [...(canEdit ? display(def, v) || (k === asked ? 'Asking now…' : '') : shown(def, v))].length <= 10 ? ' cf-comb' : ''
    return (
      <div className={`cf-box ${wide ? 'cf-wide' : ''} ${stateOf(def)}`} data-cf={k}>
        {pen && def.key === asked && <span className="cf-pen" aria-hidden="true" />}
        <span className="cf-label">
          {def.label}
          {!def.required && <em> (optional)</em>}
          {live && def.route === 'staff-only' && <em> (staff)</em>}
          {live && v?.source === 'ai-inferred' && !v.checked && <i className="cf-ai" title="Understood from the customer's words: needs confirmation">Assisa</i>}
        </span>
        {editing === k ? (
          <EditField
            def={def}
            id={`cf-${k}`}
            value={v?.value ?? ''}
            onCommit={(value) => {
              onEdit?.(k, value)
              setEditing(null)
            }}
          />
        ) : canEdit ? (
          <button key={display(def, v)} type="button" className={`cf-value${tall ? ' cf-tall' : ''}${comb}${live && v?.value ? ' cf-pop' : ''}`} onClick={() => setEditing(k)} title="Correct this">
            {display(def, v) || (k === asked ? 'Asking now…' : '')}
          </button>
        ) : (
          <span key={shown(def, v)} className={`cf-value${tall ? ' cf-tall' : ''}${comb}${live && v?.value ? ' cf-pop' : ''}`}>{shown(def, v)}</span>
        )}
      </div>
    )
  }

  /** Tick boxes, like the paper form. Staff can tick a different one on screen. */
  const ticks = (k: string) => {
    const def = field(form, k)
    if (!def) return null
    const current = request.values[k]?.value
    return (
      <div className={`cf-box cf-wide ${stateOf(def)}`} data-cf={def.key}>
        <span className="cf-label">
          {def.label}
          {!complaint && !def.required && <em> (optional)</em>}
          {live && request.values[k]?.source === 'ai-inferred' && !request.values[k]?.checked && <i className="cf-ai">Assisa</i>}
        </span>
        <div className="cf-ticks" role={canEdit ? 'radiogroup' : undefined} aria-label={def.label}>
          {def.options?.map((option) =>
            canEdit ? (
              <button key={option} type="button" role="radio" aria-checked={current === option} className={`cf-tick${current === option ? ' is-on' : ''}`} onClick={() => current !== option && onEdit?.(k, option)}>
                <i aria-hidden="true" />{option}
              </button>
            ) : (
              <span key={`${option}${current === option}`} className={`cf-tick${current === option ? ' is-on' : ''}${live && current === option ? ' cf-pop' : ''}`}><i aria-hidden="true" />{option}</span>
            ),
          )}
        </div>
      </div>
    )
  }

  const section = (title: string, children: ReactNode) => (
    <section className="cf-section">
      <h3>{title}</h3>
      <div className="cf-grid">{children}</div>
    </section>
  )

  /** Any form other than the complaint: its own sections, in its own order. */
  const sections = form.sections?.length ? form.sections : [{ title: 'Details', keys: form.fields.map((f) => f.key) }]
  // The declaration below already has the signature line.
  const handwritten = (form.handwritten ?? []).filter((label) => !/signature|sign here|thumb ?print/i.test(label))
  const declare = LETTERS[complaint ? 3 : sections.length + (handwritten.length ? 1 : 0)]

  const footer = (
    <footer className="cf-foot">
      Prepared with Assisa · {confirmed ? `confirmed by customer (version ${request.confirmedVersion})` : 'not yet confirmed'}
      {!live && ` · ${printed ? `${printed.action === 'Reprinted the form' ? 'Reprinted' : 'Printed'} ${formatDateTime(printed.at)}` : 'Preview, not printed'}`} · Draft ID {request.id}
      {synthetic && (
        <>
          <br />
          PROTOTYPE: synthetic data. Not a real bank form.
        </>
      )}
    </footer>
  )

  // The bank's own form, kept as page images: each answer is written in its box on the real pages.
  if (form.pages?.length) {
    return (
      <div className={`cf-sheet${mode === 'print' ? ' cf-sheet-print' : ''}`}>
      <article ref={formRef} className={`cf cf-${mode} cf-real`} aria-label={`${form.name} form`}>
        <RealForm
          request={request}
          form={form}
          live={live}
          hide={guarded && !revealed}
          canEdit={canEdit}
          editing={editing}
          onEditKey={(key) => setEditing((now) => (now === key ? null : key))}
          stateOf={stateOf}
          editor={(def) => (
            <EditField
              def={def}
              id={`rf-${def.key}`}
              value={request.values[def.key]?.value ?? ''}
              onCommit={(value) => {
                onEdit?.(def.key, value)
                setEditing(null)
              }}
            />
          )}
        />
        {live && (
          <p className={`cf-confirm${confirmed ? ' is-on' : ''}`}>
            {confirmed ? `✓ Confirmed by the customer on screen (version ${request.confirmedVersion})` : 'Not yet confirmed by the customer'}
          </p>
        )}
        {footer}
      </article>
      </div>
    )
  }

  return (
    <div className={`cf-sheet${mode === 'print' ? ' cf-sheet-print' : ''}`}>
    <article ref={formRef} className={`cf cf-${mode}`} aria-label={complaint ? 'Customer complaint form' : `${form.name} form`}>
      <header className="cf-head">
        <div className="cf-brand">
          <span className="cf-logo" aria-hidden="true">{bank.trim().charAt(0).toUpperCase()}</span>
          <div>
            <p className="cf-bank">{bank} {synthetic && <span>(synthetic)</span>}</p>
            <h2>{complaint ? 'Customer complaint form' : form.name}</h2>
            <p className="cf-sub">{complaint ? 'Transaction complaint' : form.summary} · {request.branch}</p>
          </div>
        </div>
        <div className="cf-head-side">
          {/* The form's own number, where a bank's numbering machine prints it: this draft's ID. */}
          {serial && <p className="cf-serial">Nº {serial}</p>}
          <div className="cf-ref">
            <span>Bank reference</span>
            <b>{request.reference ?? ''}</b>
            <small>For bank use</small>
          </div>
        </div>
      </header>

      {complaint ? (
        <>
          {section('A. Customer details', <>
            {box('customerName', true)}
            {box('accountNumber')}
            {box('phone')}
            {box('email', true)}
            {box('address', true)}
          </>)}

          {section('B. Complaint details', <>
            {ticks('complaintType')}
            {box('txnDate')}
            {box('amount')}
            {ticks('txnType')}
            {ticks('channel')}
            {box('txnRef', true)}
            {box('description', true, true)}
          </>)}

          {section('C. What the customer would like', ticks('resolution'))}
        </>
      ) : (
        <>
          {sections.map((s, i) => (
            <Fragment key={s.title}>
              {section(`${LETTERS[i]}. ${s.title}`, s.keys.map((k) => {
                const def = field(form, k)
                if (!def) return null
                return <Fragment key={k}>{def.kind === 'choice' ? ticks(k) : box(k, wideFor(def), def.kind === 'longtext')}</Fragment>
              }))}
            </Fragment>
          ))}
          {handwritten.length > 0 && (
            <section className="cf-section cf-hand">
              <h3>{LETTERS[sections.length]}. To fill in by hand at the counter</h3>
              {live && <p className="cf-declare">Assisa never asks for these. The customer fills them in on the printed form.</p>}
              <div className="cf-grid">
                {handwritten.map((label) => (
                  <div key={label} className="cf-box"><span className="cf-label">{label}</span><span className="cf-value" /></div>
                ))}
              </div>
            </section>
          )}
        </>
      )}

      <section className="cf-section">
        <h3>{declare}. Declaration</h3>
        <p className="cf-declare">I confirm that the information above is correct.</p>
        {live ? (
          <p className={`cf-confirm${confirmed ? ' is-on' : ''}`}>
            {confirmed ? `✓ Confirmed by the customer on screen (version ${request.confirmedVersion})` : 'Not yet confirmed by the customer'}
          </p>
        ) : (
          <div className="cf-sign">
            <div><span /> Customer signature</div>
            <div><span /> Date</div>
          </div>
        )}
      </section>

      <section className="cf-section cf-bankuse">
        <h3>For bank use</h3>
        <div className="cf-grid">
          <div className="cf-box"><span className="cf-label">Received by</span><span className="cf-value">{request.staffName}</span></div>
          <div className="cf-box">
            <span className="cf-label">Identity check</span>
            <span className="cf-value">{request.identity.state === 'verified' ? `Verified · ${request.identity.ref ?? ''}` : request.identity.state === 'not-checked' ? '' : 'Not verified'}</span>
          </div>
          {!live && <div className="cf-box cf-wide"><span className="cf-label">Staff signature</span><span className="cf-value" /></div>}
        </div>
      </section>

      {footer}
    </article>
    </div>
  )
}
