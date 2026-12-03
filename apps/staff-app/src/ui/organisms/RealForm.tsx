import { useEffect, useRef, useState, type ReactNode } from 'react'
import { at, fit, nameParts, tickedFor, unplacedAnswers, usePages, writtenOnScreen } from '../../features/forms/realPage'
import { inBoxes } from '../../features/forms/cells'
import type { AssistedRequest, FieldDef, Workflow } from '../../types'

// The bank's real form: the pages staff uploaded, with each answer written in its own box, as if
// filled in by hand in blue ink. Used wherever the form is shown or printed, for an uploaded form
// kept as page images (BankForm decides).

/** How long a page is waited for before it is said to have failed (never an endless loader). */
const PAGE_WAIT_MS = 12_000

/** One page of the real form, with whatever goes on it. */
export function RealPage({ form, n, url, children, label }: { form: Workflow; n: number; url?: string; children?: ReactNode; label?: string }) {
  const size = form.pages![n - 1]
  // What goes on the page shows once the page itself is there, never boxes on an empty sheet.
  const [shown, setShown] = useState<string>()
  // A page that cannot be fetched never fires `onLoad`, so the loader below used to run for ever
  // with no way out (seen on /try, 24 Nov 2026: four pages sketching away under a conversation).
  // After a wait, a page that has not arrived is said to have failed, and the sheet says so instead
  // of pretending to work.
  const [late, setLate] = useState(false)
  const image = useRef<HTMLImageElement>(null)
  useEffect(() => {
    if (url && image.current?.complete && image.current.naturalWidth) setShown(url)
  }, [url])
  const ready = !!url && shown === url
  useEffect(() => {
    if (ready || late) return
    const t = window.setTimeout(() => setLate(true), PAGE_WAIT_MS)
    return () => window.clearTimeout(t)
  }, [ready, late, url])
  return (
    <div className="rf-page" style={{ aspectRatio: `${size.w} / ${size.h}` }} aria-label={label ?? `${form.name}, page ${n}`}>
      {url && <img ref={image} src={url} alt="" draggable={false} onLoad={() => setShown(url)} onError={() => setLate(true)} />}
      {/* Not there yet: the shape of a form, soft and out of focus, and the loader. Never a blank sheet.
          A page that has already failed is not sketched again, waiting on nothing. */}
      {!ready && !late && (
        <div className="rf-loading" role="status" aria-label={`Loading page ${n}`}>
          <span className="rf-sketch" aria-hidden="true">
            {Array.from({ length: 12 }, (_, i) => (
              <i key={i} />
            ))}
          </span>
          <span className="rf-wait" aria-hidden="true" />
        </div>
      )}
      {!ready && late && (
        <p className="rf-late" role="alert">
          This page of the form didn’t come through. The questions still work — carry on in the chat.
        </p>
      )}
      {ready && children}
    </div>
  )
}

type Props = {
  request: AssistedRequest
  form: Workflow
  live: boolean
  /** On a public screen (the kiosk): private details are written masked, as on the read-back card. */
  hide?: boolean
  /** The box Assisa is asking about now, and the one she's about to fill. */
  asked?: string
  filling?: string
  /** Staff may correct a box on screen: click it. */
  canEdit: boolean
  onEditKey: (key: string) => void
  editing: string | null
  editor: (def: FieldDef) => ReactNode
  stateOf: (def: FieldDef) => string
}

/** Every page, with each answer in its box. */
export default function RealForm({ request, form, live, hide = false, canEdit, onEditKey, editing, editor, stateOf }: Props) {
  const urls = usePages(form)
  /** What is written in a box: the answer as on paper, a private detail masked on a public screen. */
  const inked = (def: FieldDef) => writtenOnScreen(def, request.values[def.key], hide)
  const pages = form.pages ?? []
  // Details Assisa could not find a box for are not written on the pages: they are listed after them.
  const extra = unplacedAnswers(form, request)
  return (
    <div className="rf">
      {pages.map((size, i) => {
        const n = i + 1
        const ratio = size.h / size.w
        const here = form.fields.filter((d) => d.place?.page === n)
        return (
          <RealPage key={n} form={form} n={n} url={urls[i]}>
            {here.map((def) => {
              const place = def.place!
              const v = request.values[def.key]
              const text = inked(def)
              const state = live ? stateOf(def) : ''
              /** The states worth a mark: the ones that say where the answer is, or is about to be. */
              const marks = state.split(' ').filter((c) => ['is-asked', 'is-filling', 'is-check', 'is-written'].includes(c))
              // On a row of squares the mark belongs to one square: the one that was ticked.
              const squareMarks = marks
                .filter((c) => c !== 'is-asked')
                .flatMap((c) => chosen.map((option) => ({ option, state: c })))
              const ink: ReactNode[] = []
              // More than one may be ticked: a group read as `multi_choice` is a text answer with
              // boxes to tick, so its answer stays in the customer's words and every option they
              // named is ticked. A group read as `choice` is one square only.
              const multi = def.kind !== 'choice'
              const chosen = place.ticks && v?.value && !v.skipped ? tickedFor(place.ticks, v.value, multi) : []
              // "Others: Amex Gold": what was specified, in the space beside the option.
              const specified = v?.value && !v.skipped ? v.value.match(/^([^:]+):\s*(.+)$/) : null
              const writeIn = specified && place.writeIn?.[specified[1]]
              if (writeIn) ink.push(<span key="write-in" className="rf-ink" style={{ ...at(writeIn), fontSize: fit(writeIn, ratio, specified[2]) }}>{specified[2]}</span>)
              // One character to a box, laid out by words and rows. Too long for the boxes: written whole, smaller,
              // across them (a cut-off answer would lose part of it).
              const letters = place.cells?.length && text ? (inBoxes(def, text, place.cells) ?? []) : []
              if (chosen.length) {
                // A tick in the box for each option chosen.
                for (const o of chosen) {
                  const t = place.ticks![o]
                  ink.push(<span key={`tick-${o}`} className="rf-tick" style={{ ...at(t), fontSize: `${(t.h * ratio * 100 * 0.95).toFixed(3)}cqw` }}>✓</span>)
                }
              } else if (letters.length) {
                // One letter to a cell, as the form asks.
                letters.forEach((ch, i) => {
                  const c = place.cells![i]
                  if (c && ch?.trim()) ink.push(<span key={`cell-${i}`} className="rf-ink is-cell" style={{ ...at(c), fontSize: `${(c.h * ratio * 100 * 0.62).toFixed(3)}cqw` }}>{ch}</span>)
                })
              } else if (def.key === 'customerName' && place.parts?.length && text) {
                const split = nameParts(text)
                // Words with no box of their own go with the first name.
                const has = new Set(place.parts.map((p) => p.part))
                if (!has.has('other') && split.other) split.first = `${split.first} ${split.other}`
                if (!has.has('surname') && split.surname) split.first = `${split.first} ${split.surname}`
                for (const p of place.parts) {
                  const word = split[p.part]
                  if (word) ink.push(<span key={p.part} className="rf-ink" style={{ ...at(p.box), fontSize: fit(p.box, ratio, word) }}>{word}</span>)
                }
              } else if ((place.ticks || place.writeIn) && v?.value && (def.options?.includes(v.value) || (specified && place.writeIn?.[specified[1]]))) {
                // An option with no square of its own (a "no" by a single square), or one written in
                // its own space beside it: nothing here.
              } else if (text) {
                const tall = place.box.h * ratio > place.box.w * 0.18
                ink.push(<span key="text" className={`rf-ink${tall ? ' is-tall' : ''}`} style={{ ...at(place.box), fontSize: fit(place.box, ratio, text, tall) }}>{text}</span>)
              }
              return (
                <div key={def.key} className="rf-field">
                  {ink}
                  {live && (
                    <button
                      type="button"
                      // A row of squares is marked on its squares, not on the row's whole width.
                      className={`rf-box ${place.ticks ? '' : state}`}
                      data-cf={def.key}
                      style={at(place.box)}
                      disabled={!canEdit}
                      title={canEdit ? `${def.label}: correct this` : def.label}
                      aria-label={`${def.label}${text ? `: ${text}` : ''}`}
                      onClick={() => onEditKey(def.key)}
                    />
                  )}
                  {/* A row of squares to tick has no box of its own: its `box` spans the whole
                      printed row, so marking it drew a band across the labels beside the squares.
                      The mark goes on the square that answers it — the one chosen, the one about to
                      be written — and on no other; being asked is marked by no square at all. */}
                  {live && place.ticks && squareMarks.length > 0 && (
                    <span className={`rf-squares ${squareMarks.map((m) => m.state).join(' ')}`} aria-hidden="true">
                      {squareMarks.map(({ option, state: s }) => (
                        <span key={option} className={`rf-box ${s}`} style={at(place.ticks![option])} />
                      ))}
                    </span>
                  )}
                  {editing === def.key && (
                    <div className="rf-edit" style={{ left: `${Math.min(place.box.x, 0.6) * 100}%`, top: `${(place.box.y + place.box.h) * 100}%` }}>
                      <span className="rf-edit-label">{def.label}</span>
                      {editor(def)}
                    </div>
                  )}
                </div>
              )
            })}
            {/* The same answer written again on this page (the customer's name at the end of the terms). */}
            {form.fields.flatMap((def) =>
              (def.place?.also ?? []).flatMap((a, j) => {
                const text = a.page === n ? inked(def) : ''
                return text ? [<span key={`${def.key}-also-${j}`} className="rf-ink" style={{ ...at(a.box), fontSize: fit(a.box, ratio, text) }}>{text}</span>] : []
              }),
            )}
          </RealPage>
        )
      })}
      {extra.length > 0 && (
        <section className="rf-extra" aria-label="Extra details">
          <h3>Extra details</h3>
          <p>Answers that have no box on the form</p>
          <dl>
            {extra.map((def) => {
              const text = inked(def)
              const said = request.values[def.key]
              const shown = text || (said?.skipped ? 'Skipped' : 'Not answered')
              return (
                <div key={def.key} className="rf-extra-row" data-cf={def.key}>
                  <dt>{def.label}</dt>
                  <dd>
                    {canEdit ? (
                      <button type="button" className="rf-extra-answer" title={`${def.label}: correct this`} onClick={() => onEditKey(def.key)}>
                        {shown}
                      </button>
                    ) : (
                      shown
                    )}
                    {editing === def.key && <div className="rf-extra-edit">{editor(def)}</div>}
                  </dd>
                </div>
              )
            })}
          </dl>
        </section>
      )}
    </div>
  )
}
