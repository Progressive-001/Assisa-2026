import { useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import type { Box, FieldDef, Place, Workflow } from '../../types'
import { at, usePages } from '../../features/forms/realPage'
import { RealPage } from '../organisms/RealForm'

// Where each answer goes on the real form, for staff to check before publishing: every box Assisa
// found is outlined on the page with its name. On a draft, drag a box to move it, or its corner to
// size it; a detail Assisa couldn't place can be put on the page and dragged to its line.

type Part = 'box' | `tick:${string}` | `part:${number}` | `write:${string}` | `also:${number}`
type Drag = { key: string; part: Part; resize: boolean; x: number; y: number; start: Box; page: DOMRect }

const PART_LABEL = { surname: 'Surname', first: 'First name', other: 'Other names' }

const boxOfPart = (place: Place, part: Part): Box =>
  part === 'box' ? place.box
  : part.startsWith('tick:') ? place.ticks![part.slice(5)]
  : part.startsWith('write:') ? place.writeIn![part.slice(6)]
  : part.startsWith('also:') ? place.also![Number(part.slice(5))].box
  : place.parts![Number(part.slice(5))].box

function withPart(place: Place, part: Part, box: Box): Place {
  if (part === 'box') {
    // Letter cells move with their box; a box made another size is written in plainly.
    const { cells, ...rest } = place
    if (!cells || box.w !== place.box.w || box.h !== place.box.h) return { ...rest, box }
    const dx = box.x - place.box.x
    const dy = box.y - place.box.y
    return { ...rest, box, cells: cells.map((c) => ({ ...c, x: r4(c.x + dx), y: r4(c.y + dy) })) }
  }
  if (part.startsWith('tick:')) return { ...place, ticks: { ...place.ticks, [part.slice(5)]: box } }
  if (part.startsWith('write:')) return { ...place, writeIn: { ...place.writeIn, [part.slice(6)]: box } }
  if (part.startsWith('also:')) return { ...place, also: place.also!.map((a, j) => (j === Number(part.slice(5)) ? { ...a, box } : a)) }
  const i = Number(part.slice(5))
  return { ...place, parts: place.parts!.map((p, j) => (j === i ? { ...p, box } : p)) }
}

const clamp = (n: number, lo: number, hi: number) => Math.min(Math.max(n, lo), hi)
const r4 = (n: number) => Math.round(n * 10000) / 10000

type Props = {
  form: Workflow
  editable: boolean
  onPlace: (key: string, place: Place) => Promise<string | undefined>
}

export default function PlaceEditor({ form, editable, onPlace }: Props) {
  const urls = usePages(form)
  // Moves not saved yet show at once; the saved form replaces them.
  const [moving, setMoving] = useState<{ key: string; place: Place } | null>(null)
  const [error, setError] = useState<string>()
  const drag = useRef<Drag | null>(null)
  const placeOf = (def: FieldDef) => (moving?.key === def.key ? moving.place : def.place)

  const start = (e: ReactPointerEvent, def: FieldDef, part: Part, resize: boolean) => {
    if (!editable || !def.place) return
    e.preventDefault()
    e.stopPropagation()
    const page = (e.currentTarget as HTMLElement).closest('.rf-page')!.getBoundingClientRect()
    ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
    drag.current = { key: def.key, part, resize, x: e.clientX, y: e.clientY, start: boxOfPart(def.place, part), page }
  }
  const move = (e: ReactPointerEvent, def: FieldDef) => {
    const d = drag.current
    if (!d || d.key !== def.key || !def.place) return
    const dx = (e.clientX - d.x) / d.page.width
    const dy = (e.clientY - d.y) / d.page.height
    const b = d.start
    const box = d.resize
      ? { ...b, w: r4(clamp(b.w + dx, 0.01, 1 - b.x)), h: r4(clamp(b.h + dy, 0.006, 1 - b.y)) }
      : { ...b, x: r4(clamp(b.x + dx, 0, 1 - b.w)), y: r4(clamp(b.y + dy, 0, 1 - b.h)) }
    setMoving({ key: def.key, place: withPart(placeOf(def) ?? def.place, d.part, box) })
  }
  const end = async (def: FieldDef) => {
    const d = drag.current
    drag.current = null
    if (!d || !moving || moving.key !== def.key) return
    setError(undefined)
    const wrong = await onPlace(def.key, moving.place)
    if (wrong) setError(wrong)
    setMoving(null)
  }

  const numbers = new Map(form.fields.map((f, i) => [f.key, i + 1]))
  const rect = (def: FieldDef, part: Part, box: Box, label: string, kind: string, numbered = !part.startsWith('tick:')) => (
    <div
      key={`${def.key}-${part}`}
      className={`pe-box ${kind}${editable ? ' is-movable' : ''}${moving?.key === def.key ? ' is-moving' : ''}`}
      style={at(box)}
      onPointerDown={(e) => start(e, def, part, false)}
      onPointerMove={(e) => move(e, def)}
      onPointerUp={() => void end(def)}
      title={editable ? `${label}: drag to move` : label}
    >
      {numbered && <span className="pe-n" aria-hidden="true">{numbers.get(def.key)}</span>}
      <span className="pe-label">{label}</span>
      {editable && !part.startsWith('tick:') && <span className="pe-size" aria-hidden="true" onPointerDown={(e) => start(e, def, part, true)} />}
    </div>
  )

  const lost = form.fields.filter((d) => !d.place)
  return (
    <div className="pe">
      {error && <p className="small fq-error" role="alert">{error}</p>}
      <div className="pe-pages">
        {(form.pages ?? []).map((_, i) => (
          <RealPage key={i} form={form} n={i + 1} url={urls[i]} label={`Page ${i + 1}, with where each answer goes`}>
            {form.fields.map((def) => {
              const place = placeOf(def)
              if (!place) return null
              const kind = def.route === 'staff-only' ? 'is-staff' : 'is-customer'
              // The same answer written again on this page.
              const again = (place.also ?? []).flatMap((a, j) => (a.page === i + 1 ? [rect(def, `also:${j}`, a.box, `${def.label} (written again)`, `${kind} is-part`)] : []))
              if (place.page !== i + 1) return again
              // A question answered by ticking: only its squares (and any space to write in), the
              // first one numbered; never one box over the printed words.
              const ticks = Object.entries(place.ticks ?? {})
              const writeIns = Object.entries(place.writeIn ?? {})
              const ticked = ticks.length + writeIns.length > 0
              const boxes = ticked ? [] : [rect(def, 'box', place.box, def.label, kind)]
              place.parts?.forEach((p, j) => p.box !== place.box && boxes.push(rect(def, `part:${j}`, p.box, PART_LABEL[p.part], `${kind} is-part`)))
              ticks.forEach(([option, box], j) => boxes.push(rect(def, `tick:${option}`, box, `${def.label}: ${option}`, `${kind} is-tick`, j === 0)))
              writeIns.forEach(([option, box]) => boxes.push(rect(def, `write:${option}`, box, `${def.label}: ${option}, written in`, `${kind} is-part`, !ticks.length)))
              return [...boxes, ...again]
            })}
          </RealPage>
        ))}
      </div>
      {lost.length > 0 && (
        <div className="alert alert-warn pe-lost">
          <b>{lost.length === 1 ? 'One detail isn’t on the page yet' : `${lost.length} details aren’t on the page yet`}</b>
          <ul>
            {lost.map((def) => (
              <li key={def.key}>
                {def.label}
                {editable && (
                  <button type="button" className="ghost small-btn" onClick={() => void onPlace(def.key, { page: 1, box: { x: 0.1, y: 0.1, w: 0.35, h: 0.025 } }).then((wrong) => wrong && setError(wrong))}>
                    Put it on page 1
                  </button>
                )}
              </li>
            ))}
          </ul>
          <span className="small">Until it is, its answer is kept and sent, but not written on the printed page.</span>
        </div>
      )}
    </div>
  )
}
