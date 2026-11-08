import { useEffect, useRef, useState, type ReactNode } from 'react'
import { at, fit, inCells, nameParts, tickedFor, usePages, written } from '../../features/forms/realPage'
import type { AssistedRequest, FieldDef, Workflow } from '../../types'

// The bank's real form: the pages staff uploaded, with each answer written in its own box, as if
// filled in by hand in blue ink. Used wherever the form is shown or printed, for an uploaded form
// kept as page images (BankForm decides).

/** One page of the real form, with whatever goes on it. */
export function RealPage({ form, n, url, children, label }: { form: Workflow; n: number; url?: string; children?: ReactNode; label?: string }) {
  const size = form.pages![n - 1]
  // What goes on the page shows once the page itself is there, never boxes on an empty sheet.
  const [shown, setShown] = useState<string>()
  const image = useRef<HTMLImageElement>(null)
  useEffect(() => {
    if (url && image.current?.complete && image.current.naturalWidth) setShown(url)
  }, [url])
  const ready = !!url && shown === url
  return (
    <div className="rf-page" style={{ aspectRatio: `${size.w} / ${size.h}` }} aria-label={label ?? `${form.name}, page ${n}`}>
      {url && <img ref={image} src={url} alt="" draggable={false} onLoad={() => setShown(url)} />}
      {!ready && <p className="rf-loading">Loading page {n}…</p>}
      {ready && children}
    </div>
  )
}

type Props = {
  request: AssistedRequest
  form: Workflow
  live: boolean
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
export default function RealForm({ request, form, live, canEdit, onEditKey, editing, editor, stateOf }: Props) {
  const urls = usePages(form)
  const pages = form.pages ?? []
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
              const text = written(def, v)
              const state = live ? stateOf(def) : ''
              const ink: ReactNode[] = []
              const chosen = place.ticks && v?.value && !v.skipped ? tickedFor(place.ticks, v.value) : []
              const letters = place.cells?.length && text ? inCells(def, text, place.cells.length) : ''
              if (chosen.length) {
                // A tick in the box for each option chosen.
                for (const o of chosen) {
                  const t = place.ticks![o]
                  ink.push(<span key={`tick-${o}`} className="rf-tick" style={{ ...at(t), fontSize: `${(t.h * ratio * 100 * 0.95).toFixed(3)}cqw` }}>✓</span>)
                }
              } else if (letters && letters.length <= place.cells!.length) {
                // One letter to a cell, as the form asks.
                ;[...letters].forEach((ch, i) => {
                  const c = place.cells![i]
                  if (ch.trim()) ink.push(<span key={`cell-${i}`} className="rf-ink is-cell" style={{ ...at(c), fontSize: `${(c.h * ratio * 100 * 0.62).toFixed(3)}cqw` }}>{ch}</span>)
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
              } else if (place.ticks && v?.value && def.options?.includes(v.value)) {
                // An option with no square of its own (a "no" by a single square): nothing to write.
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
                      className={`rf-box ${state}`}
                      style={at(place.box)}
                      disabled={!canEdit}
                      title={canEdit ? `${def.label}: correct this` : def.label}
                      aria-label={`${def.label}${text ? `: ${text}` : ''}`}
                      onClick={() => onEditKey(def.key)}
                    />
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
          </RealPage>
        )
      })}
    </div>
  )
}
