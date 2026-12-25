import { useEffect, useMemo, useRef, useState, type DragEvent, type ReactNode } from 'react'
import { linesFor, type Language } from '../../features/language/lines'
import { ACCEPT, prepare, warmUp, closeReader } from '../../features/forms/prepare'
import { loadOwner, useOwner } from '../../features/guest/owner'
import { OwnFormError, placeOwnForm, readOwnForm, type OwnForm } from '../../features/guest/demoForms'
import { riseTo } from '../../lib/riseBridge'

// "Upload your own form", in "Try the demo".
//
// The demo's promise has always been that any form a bank has is filled in by talking. Staff could
// test that from the console, but a visitor had to take it on trust: the only forms on offer were
// the example, or whatever the bank had published. This is the visitor's own document, dropped
// straight in — so someone can bring their own form and watch it fill in.
//
// Three steps, each with the same heading above a white sheet that runs to the foot of the screen:
// put the form on the page, watch it being read, then "Your form is ready" with one button to start.
// Several photos get one more step before the reading: each page as a numbered tile, to put in order.
//
// What it will not do: add the document to the institution's forms (it never touches that list), or
// show it to anyone else. Each form belongs to one visitor (server/guestForms.ts), is read once a
// day because reading is paid, and is dropped when a restart or a day clears it. The rules that
// apply to every form apply here too: PINs, passwords, card numbers, BVN and NIN are left out.

/** What she is doing while the form is read, in the order it happens. */
const STEPS = ['Reading the pages', 'Finding the boxes', 'Writing the questions']
const MAX_BYTES = 4 * 1024 * 1024
/** As many photos as the reader takes (features/forms/prepare.ts): one for each page. */
const MAX_PHOTOS = 6
/** A page with no picture to show: grey lines, as wide as these (in hundredths). */
const BARS = [60, 100, 100, 45, 100, 100, 70, 100]
const fileKey = (f: File) => `${f.name}:${f.size}:${f.lastModified}`
const sizeOf = (bytes: number) => (bytes >= 104858 ? `${(bytes / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`)
/** The drawn page's eight boxes: how wide each printed label is. */
const LABELS = [70, 86, 132, 104, 118, 54, 96, 140]

type Pages = Array<{ type: string; data: string; preview?: string }>

const stroke = { fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round' } as const

export default function OwnFormUpload({ lang, open = 0, onRead, onSkip, onBack }: { lang: Language; open?: number; onRead: (own: OwnForm, pages: Pages) => void; onSkip: () => void; onBack?: () => void }) {
  const T = linesFor(lang)
  const input = useRef<HTMLInputElement>(null)
  /** A phone: the camera, for photos of the pages. */
  const camera = useRef<HTMLInputElement>(null)
  const [over, setOver] = useState(false)
  const [busy, setBusy] = useState<{ name: string; step: number; pages: number } | null>(null)
  /** The form is read: held here until the visitor taps "Start filling". */
  const [ready, setReady] = useState<{ name: string; own: OwnForm; pages: Pages; count: number } | null>(null)
  /** Several photos, held here while the visitor puts the pages in the order she should read them. */
  const [order, setOrder] = useState<File[] | null>(null)
  const more = useRef<HTMLInputElement>(null)
  /** The page being dragged to a new place. */
  const [held, setHeld] = useState<number | null>(null)
  // A small picture of each photo. (A browser that can't make one shows grey lines.)
  const thumbs = useMemo(() => (order && typeof URL.createObjectURL === 'function' ? order.map((f) => URL.createObjectURL(f)) : []), [order])
  useEffect(() => () => thumbs.forEach((u) => URL.revokeObjectURL(u)), [thumbs])
  // Each reading has a number: one that was cancelled, or replaced, is not acted on when it comes back.
  const run = useRef(0)
  const [spent, setSpent] = useState(false)
  // The owner tries this many times a day: only the server's own limit (its message is shown) stops them.
  const owner = useOwner()
  useEffect(() => {
    loadOwner()
  }, [])
  const [error, setError] = useState<string | null>(null)

  // The PDF opener is fetched while the visitor is still choosing the file.
  useEffect(() => {
    warmUp()
    return () => void closeReader()
  }, [])

  // Asked for by name (spoken, or tapped elsewhere): open the chooser.
  useEffect(() => {
    if (open > 0) input.current?.click()
  }, [open])

  const upload = async (chosen: File[]) => {
    if (busy || !chosen.length) return
    setOrder(null)
    setError(null)
    const tooBig = chosen.find((f) => f.size > MAX_BYTES)
    if (tooBig) return setError(T.demoOwnFormTooBig)
    const mine = ++run.current
    const live = () => run.current === mine
    const name = chosen.length > 1 ? `${chosen.length} photos` : chosen[0].name
    setReady(null)
    setBusy({ name, step: 0, pages: 0 })
    try {
      const made = await prepare(chosen)
      if (!live()) return
      if (!made.ok) {
        setBusy(null)
        return setError(made.error)
      }
      setBusy((b) => (b ? { ...b, step: 1, pages: made.files.length } : b))
      // The boxes are found in the browser while the form is read; each answer is then put in its own box.
      void made.layouts.catch(() => undefined)
      const read = await readOwnForm(made.files)
      if (!live()) return
      setBusy((b) => (b ? { ...b, step: 2 } : b))
      const own = await placeOwnForm(read, made.layouts)
      if (!live()) return
      // Keep the exact pages for the same-tab handover before we leave the kiosk. The server's
      // temporary upload cache may not be shared between serverless invocations.
      setBusy(null)
      setReady({ name, own, pages: made.files.map(({ type, data, preview }) => ({ type, data, preview })), count: own.form.pages?.length || made.files.length })
    } catch (e) {
      if (!live()) return
      setBusy(null)
      // Out of readings for today: say so plainly, and offer the example instead of a dead end.
      if (e instanceof OwnFormError) {
        if (!owner && /today|tomorrow/i.test(e.message)) setSpent(true)
        setError(e.message)
      } else setError('The form couldn’t be read just now. Please try again.')
    }
  }

  /** What was chosen: several photos are put in order first, anything else is read straight away. */
  const take = (chosen: File[]) => {
    if (busy || !chosen.length) return
    if (chosen.length > 1 && chosen.every((f) => f.type.startsWith('image/'))) {
      // Checked now, not at "Read my form": an order she has set is never thrown away for a file's size.
      if (chosen.some((f) => f.size > MAX_BYTES)) return setError(T.demoOwnFormTooBig)
      // Six pages at most. The ones left out are said, never dropped without a word.
      setError(chosen.length > MAX_PHOTOS ? T.demoOwnFormSix : null)
      return setOrder(chosen.slice(0, MAX_PHOTOS))
    }
    void upload(chosen)
  }

  /** Back to the first step: what was being read, or was read, is let go. */
  const again = () => {
    run.current += 1
    setOrder(null)
    setBusy(null)
    setReady(null)
    setError(null)
  }

  const dropped = (e: DragEvent) => {
    e.preventDefault()
    setOver(false)
    if (!busy && !ready && !order) take([...e.dataTransfer.files])
  }

  const back = (label: string, go: () => void) => (
    <button type="button" className="kdo-backlink" onClick={go}>
      <svg viewBox="0 0 24 24" aria-hidden="true" {...stroke}>
        <path d="M15 6l-6 6 6 6" />
      </svg>
      {label}
    </button>
  )

  /** The uploaded page as a drawing: its name, then bars and boxes, with the first `found` boxes lit. */
  const page = (name: string, count: number, found: number, extra?: ReactNode, step?: number) => (
    <div className="kdo-sheet is-page" data-step={step} data-rise-target>
      <div className="kdo-file">
        <span className="kdo-file-name">
          <svg viewBox="0 0 24 24" aria-hidden="true" {...stroke}>
            <path d="M7 3h8l4 4v14H7z" />
            <path d="M15 3v4h4" />
          </svg>
          {name}
        </span>
        {count > 0 && <span className="kdo-file-pages">{T.demoOwnFormPage({ page: 1, pages: count })}</span>}
      </div>
      <div className="kdo-draw" aria-hidden="true">
        <div className="kdo-draw-head">
          <i />
          <span>
            <b />
            <em />
          </span>
        </div>
        <div className="kdo-draw-band" />
        <div className="kdo-draw-grid">
          {LABELS.map((width, i) => (
            <div key={width} className={i < found ? 'is-found' : undefined}>
              <span style={{ width }} />
              <div>{i === 0 && extra}</div>
            </div>
          ))}
        </div>
      </div>
      {/* The line that passes down the page while it is read. */}
      {step !== undefined && <span className="kdo-scan-line" aria-hidden="true" />}
    </div>
  )

  const head = (title: string, under?: ReactNode) => (
    <div className="kdo-head">
      <span className="kdo-eyebrow">{T.demoOwnFormTitle}</span>
      <h2 className="kdo-title">{title}</h2>
      {under}
    </div>
  )

  if (busy) {
    // The boxes light up as she gets further: none while the pages open, half while she finds them, all at the end.
    const found = busy.step === 0 ? 0 : busy.step === 1 ? 4 : LABELS.length
    return (
      <div className="kdo is-reading" role="status" aria-live="polite">
        <div className="kdo-top">
          {back(T.demoOwnFormCancel, again)}
          {head(
            T.demoOwnFormBusy,
            <ol className="kdo-steps">
              {STEPS.map((label, i) => (
                <li key={label} className={i < busy.step ? 'is-done' : i === busy.step ? 'is-now' : undefined}>
                  {i < busy.step ? (
                    <svg viewBox="0 0 24 24" aria-hidden="true" {...stroke} strokeWidth={3}>
                      <path d="M5 12l5 5 9-10" />
                    </svg>
                  ) : i === busy.step ? (
                    <i aria-hidden="true" />
                  ) : null}
                  {label}
                </li>
              ))}
            </ol>,
          )}
        </div>
        {page(busy.name, busy.pages, found, undefined, busy.step)}
      </div>
    )
  }

  if (order) {
    const move = (from: number, to: number) => {
      if (to < 0 || to >= order.length || from === to) return
      const next = [...order]
      const [held] = next.splice(from, 1)
      next.splice(to, 0, held)
      setOrder(next)
    }
    const remove = (i: number) => {
      const next = order.filter((_, k) => k !== i)
      if (next.length) setOrder(next)
      else again()
    }
    return (
      <div className="kdo is-order">
        <div className="kdo-top">
          {back(T.demoBack, again)}
          {head(T.demoOwnFormOrderTitle({ pages: order.length }), <p className="kdo-lead">{T.demoOwnFormOrderLead}</p>)}
        </div>
        <div className="kdo-sheet is-order" data-rise-target>
          <ol className="kdo-pages">
            {order.map((f, i) => (
              <li
                key={fileKey(f)}
                className={held === i ? 'is-held' : undefined}
                draggable
                onDragStart={() => setHeld(i)}
                onDragEnd={() => setHeld(null)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault()
                  if (held !== null) move(held, i)
                  setHeld(null)
                }}
              >
                <div className="kdo-thumb" aria-hidden="true">
                  {thumbs[i] ? <img src={thumbs[i]} alt="" draggable={false} /> : BARS.map((width, k) => <i key={k} style={{ width: `${width}%` }} />)}
                  <span className="kdo-num">{i + 1}</span>
                </div>
                <div className="kdo-page-name">
                  <b>{T.demoOwnFormPageN({ page: i + 1 })}</b>
                  <span>{`${f.name} · ${sizeOf(f.size)}`}</span>
                </div>
                <div className="kdo-page-tools">
                  <button type="button" aria-label={T.demoOwnFormEarlier({ page: i + 1 })} disabled={i === 0} onClick={() => move(i, i - 1)}>
                    <svg viewBox="0 0 24 24" aria-hidden="true" {...stroke}>
                      <path d="M15 6l-6 6 6 6" />
                    </svg>
                  </button>
                  <button type="button" aria-label={T.demoOwnFormLater({ page: i + 1 })} disabled={i === order.length - 1} onClick={() => move(i, i + 1)}>
                    <svg viewBox="0 0 24 24" aria-hidden="true" {...stroke}>
                      <path d="M9 6l6 6-6 6" />
                    </svg>
                  </button>
                  <button type="button" aria-label={T.demoOwnFormRemove({ page: i + 1 })} onClick={() => remove(i)}>
                    <svg viewBox="0 0 24 24" aria-hidden="true" {...stroke}>
                      <path d="M6 6l12 12" />
                      <path d="M18 6L6 18" />
                    </svg>
                  </button>
                </div>
              </li>
            ))}
            {order.length < MAX_PHOTOS && (
              <li className="kdo-add">
                <button type="button" onClick={() => more.current?.click()}>
                  <svg viewBox="0 0 24 24" aria-hidden="true" {...stroke}>
                    <path d="M12 5v14" />
                    <path d="M5 12h14" />
                  </svg>
                  {T.demoOwnFormAddPage}
                </button>
              </li>
            )}
          </ol>
          <button type="button" className="kdo-open" onClick={() => void upload(order)}>
            <span>{T.demoOwnFormReadMine}</span>
            <svg viewBox="0 0 24 24" aria-hidden="true" {...stroke}>
              <path d="M5 12h14" />
              <path d="M13 6l6 6-6 6" />
            </svg>
          </button>
          {error && (
            <p className="kdo-error" role="alert">
              {error}
            </p>
          )}
          <p className="kdo-note">{T.demoOwnFormOrderNote}</p>
        </div>
        <input
          ref={more}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          multiple
          hidden
          style={{ display: 'none' }}
          onChange={(e) => {
            const added = [...(e.target.files ?? [])]
            e.target.value = ''
            const have = new Set(order.map(fileKey))
            const fresh = added.filter((f) => !have.has(fileKey(f)))
            const small = fresh.filter((f) => f.size <= MAX_BYTES)
            const next = [...order, ...small]
            // What could not be added is said: a photo over 4 MB, or more than six pages.
            setError(small.length < fresh.length ? T.demoOwnFormTooBig : next.length > MAX_PHOTOS ? T.demoOwnFormSix : null)
            setOrder(next.slice(0, MAX_PHOTOS))
          }}
        />
      </div>
    )
  }

  if (ready) {
    return (
      <div className="kdo is-ready">
        <div className="kdo-top">
          {back(T.demoBack, again)}
          {head(
            T.demoOwnFormReady,
            <>
              <p className="kdo-lead">{T.demoOwnFormReadyLead({ pages: ready.count })}</p>
              <div className="kdo-actions">
                <button
                  type="button"
                  className="kdo-open"
                  onClick={(e) => {
                    // Their page rises to where the form screen puts it, and the real form shows on it (riseBridge.ts).
                    const sheet = e.currentTarget.closest('.kdo')?.querySelector<HTMLElement>('.kdo-sheet')
                    const go = () => onRead(ready.own, ready.pages)
                    if (sheet) riseTo(sheet, go)
                    else go()
                  }}
                >
                  <span>{T.demoOwnFormStart}</span>
                  <svg viewBox="0 0 24 24" aria-hidden="true" {...stroke}>
                    <path d="M5 12h14" />
                    <path d="M13 6l6 6-6 6" />
                  </svg>
                </button>
                <button type="button" className="kdo-other" onClick={again}>
                  {T.demoOwnFormAnother}
                </button>
              </div>
            </>,
          )}
        </div>
        {page(
          ready.name,
          ready.count,
          LABELS.length,
          <>
            <svg className="kdo-arrow" width="20" height="22" viewBox="24 12 68 68">
              <path d="M31.1 13.1C27.5 12.1 24.2 15.6 25.4 19.1L41.3 73.2C42.8 78.4 46.2 81.1 50.1 80.1C53.1 79.3 55 77.1 56.1 73.2L62.1 52.1L85.8 43.8C89.7 42.4 92.3 39.7 92.1 36.1C91.9 32.8 89.8 30.4 86.3 29.3L31.1 13.1Z" />
            </svg>
            <span className="kdo-tag">Assisa pilot</span>
          </>,
        )}
      </div>
    )
  }

  return (
    <div
      className={`kdo${over ? ' is-over' : ''}`}
      onDragOver={(e) => {
        e.preventDefault()
        setOver(true)
      }}
      onDragLeave={() => setOver(false)}
      onDrop={dropped}
    >
      <div className="kdo-top">
        {onBack && back(T.demoBack, onBack)}
        {head(T.demoOwnFormHeading, <p className="kdo-lead">{T.demoOwnFormLead}</p>)}
        {error && (
          <p className="kdo-error" role="alert">
            {spent && !owner ? T.demoOwnFormSpent : error}
          </p>
        )}
        {spent && !owner && (
          <button type="button" className="kdo-back" onClick={onSkip}>
            {T.demoOwnFormBack}
          </button>
        )}
      </div>
      <div className="kdo-sheet" data-rise-target>
        <div className="kdo-zone">
          <span className="kdo-plate" aria-hidden="true">
            <svg viewBox="0 0 24 24" {...stroke}>
              <path d="M12 16V5" />
              <path d="M7 10l5-5 5 5" />
              <path d="M5 19h14" />
            </svg>
          </span>
          {/* A wide screen is told to drop the file; a phone, which cannot, is told to choose it. */}
          <h3 className="kdo-drop">
            <span className="kdo-wide">{T.demoOwnFormDrop}</span>
            <span className="kdo-phone">{T.demoOwnFormChoosePhone}</span>
          </h3>
          <span className="kdo-or">{T.demoOwnFormOr}</span>
          <button type="button" className="kdo-open" onClick={() => input.current?.click()}>
            <svg viewBox="0 0 24 24" aria-hidden="true" {...stroke}>
              <path d="M7 3h8l4 4v14H7z" />
              <path d="M15 3v4h4" />
            </svg>
            <span>{T.demoOwnFormChoose}</span>
          </button>
          <button type="button" className="kdo-photos kdo-phone" onClick={() => camera.current?.click()}>
            {T.demoOwnFormPhotos}
          </button>
          <p className="kdo-hint kdo-phone">{T.demoOwnFormTypesShort}</p>
          <p className="kdo-hint kdo-wide">{T.demoOwnFormTypes}</p>
          <p className="kdo-blank kdo-wide">
            <svg viewBox="0 0 24 24" aria-hidden="true" {...stroke}>
              <rect x="5" y="11" width="14" height="9" rx="2" />
              <path d="M8 11V8a4 4 0 0 1 8 0v3" />
            </svg>
            <span>{T.demoOwnFormBlank}</span>
          </p>
        </div>
      </div>
      <input
        ref={input}
        type="file"
        accept={ACCEPT}
        multiple
        hidden
        style={{ display: 'none' }}
        onChange={(e) => {
          const chosen = [...(e.target.files ?? [])]
          e.target.value = ''
          take(chosen)
        }}
      />
      <input
        ref={camera}
        type="file"
        accept="image/*"
        capture="environment"
        multiple
        hidden
        style={{ display: 'none' }}
        onChange={(e) => {
          const chosen = [...(e.target.files ?? [])]
          e.target.value = ''
          take(chosen)
        }}
      />
    </div>
  )
}
