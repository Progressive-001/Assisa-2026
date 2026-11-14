import { useEffect, useRef, useState, type DragEvent } from 'react'
import { useStore } from '../../app/store'
import { FormsError, placeForm, readUploadedForm, type FormRecord } from '../../features/forms/formsApi'
import type { Spot } from '../../features/forms/layout'
import { ACCEPT, closeReader, prepare, warmUp } from '../../features/forms/prepare'

/** What Assisa does with an upload. The page's lines and boxes are found here in the browser while
 *  Assisa reads the questions, at the same time; then each answer is put in its box. */
type Step = 'open' | 'find' | 'read' | 'place'
const STEPS: { key: Step; label: string; after: Step[] }[] = [
  { key: 'open', label: 'Opening the form', after: [] },
  { key: 'find', label: 'Finding every line, box and tick square', after: ['open'] },
  { key: 'read', label: 'Working out each question, leaving out PINs and other secrets', after: ['open'] },
  { key: 'place', label: 'Putting each answer in its box', after: ['find', 'read'] },
]
/** At most this many found spots are drawn on the page while it is read. */
const SHOWN_SPOTS = 160

/** What Assisa promises with every form: a few words each, the whole promise on hover. */
const PROMISES = [
  { short: 'Never asks for secrets', tip: 'PINs, passwords, card numbers, BVN and NIN are left for the customer to fill in by hand.', icon: <><rect x="5.5" y="10.5" width="13" height="9.5" rx="2" /><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5" /></> },
  { short: 'Private details stay private', tip: 'Phone and account numbers are said only by their last 4 digits; the email and address are never said aloud.', icon: <><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z" /><circle cx="12" cy="12" r="2.8" /></> },
  { short: 'You decide', tip: 'Nothing reaches a customer until you check the questions and publish the form.', icon: <path d="m5 12.5 4.5 4.5L19 7.5" /> },
]

type Busy = { name: string; started: number; done: Step[]; page?: string; spots?: Spot[] }

// The upload box: drop a blank form (a PDF, a Word document, or photos of the pages), or choose it.
export default function FormUpload({ onRead }: { onRead: (record: FormRecord) => void }) {
  const { session } = useStore()
  const input = useRef<HTMLInputElement>(null)
  const [over, setOver] = useState(false)
  const [busy, setBusy] = useState<Busy | null>(null)
  const [now, setNow] = useState(() => Date.now())
  const [error, setError] = useState<{ message: string; problems: string[] } | null>(null)

  // Get the PDF opener while staff choose the file (the page readers come only if a page needs them).
  useEffect(() => {
    warmUp()
    return () => void closeReader()
  }, [])

  useEffect(() => {
    if (!busy) return
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [busy])

  const update = (change: Partial<Busy> | ((b: Busy) => Partial<Busy>)) => setBusy((b) => (b ? { ...b, ...(typeof change === 'function' ? change(b) : change) } : b))
  const finished = (step: Step) => update((b) => ({ done: [...b.done, step] }))

  const upload = async (chosen: File[]) => {
    if (!session || busy || !chosen.length) return
    setError(null)
    setNow(Date.now())
    setBusy({ name: chosen.length > 1 ? `${chosen.length} photos` : chosen[0].name, started: Date.now(), done: [] })
    try {
      const ready = await prepare(chosen, (page) => update({ page }))
      if (!ready.ok) return setError({ message: ready.error, problems: [] })
      finished('open')
      void ready.layouts.then((layouts) => {
        update({ spots: layouts[0]?.spots.slice(0, SHOWN_SPOTS) })
        finished('find')
      })
      // Assisa reads the questions while the page's lines and boxes are being found.
      const record = await readUploadedForm(session, ready.files)
      finished('read')
      let placed = record
      if (record.form.pages?.length) {
        const layouts = await ready.layouts
        if (layouts.some(Boolean)) placed = await placeForm(session, record.form.id, layouts).catch(() => record)
      }
      finished('place')
      onRead(placed)
    } catch (e) {
      setError(e instanceof FormsError ? { message: e.message, problems: e.problems } : { message: 'The form couldn’t be read just now. Please try again.', problems: [] })
    } finally {
      setBusy(null)
    }
  }
  const dropped = (e: DragEvent) => {
    e.preventDefault()
    setOver(false)
    void upload([...e.dataTransfer.files])
  }

  if (busy) {
    const seconds = Math.max(0, Math.round((now - busy.started) / 1000))
    const state = (step: (typeof STEPS)[number]) => (busy.done.includes(step.key) ? 'is-done' : step.after.every((a) => busy.done.includes(a)) ? 'is-now' : '')
    return (
      <section className="fm-reading" aria-live="polite">
        <div className={`fm-scan${busy.page ? '' : ' is-empty'}`} aria-hidden="true">
          {busy.page && <img className="fm-scan-page" src={busy.page} alt="" />}
          {busy.spots && (
            <svg className="fm-scan-spots" viewBox="0 0 100 100" preserveAspectRatio="none">
              {busy.spots.map((s, i) => (
                <rect
                  key={i}
                  className={`is-${s.kind}`}
                  x={s.box.x * 100}
                  y={(s.kind === 'line' ? s.box.y + s.box.h : s.box.y) * 100}
                  width={s.box.w * 100}
                  height={s.kind === 'line' ? 0.25 : s.box.h * 100}
                  style={{ animationDelay: `${i * 14}ms` }}
                />
              ))}
            </svg>
          )}
          <span className="fm-scan-beam" />
        </div>
        <div className="fm-scan-side">
          <div className="fm-reading-head">
            <span className="fm-spinner" aria-hidden="true" />
            <div>
              <h2>Assisa is reading your form, front to back…</h2>
              <p>
                {busy.name} · <span className="fm-clock">{Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, '0')}</span>
              </p>
            </div>
          </div>
          <ol className="fm-steps">
            {STEPS.map((step, i) => (
              <li key={step.key} className={state(step)}>
                <i aria-hidden="true">{busy.done.includes(step.key) ? '✓' : i + 1}</i>
                {step.label}
              </li>
            ))}
          </ol>
          <p className="fm-scan-note">Up to a minute. You can stay on this page while it works.</p>
        </div>
      </section>
    )
  }

  return (
    <section className="fu" aria-label="Upload a blank form">
      <div
        className={`fu-drop${over ? ' is-over' : ''}`}
        onDragOver={(e) => {
          e.preventDefault()
          setOver(true)
        }}
        onDragLeave={() => setOver(false)}
        onDrop={dropped}
      >
        <span className="fu-mark" aria-hidden="true">
          <svg viewBox="0 0 24 24">
            <path d="M7 3.5h7l4 4V20.5H7v-17ZM14 3.5V8h4" />
            <path d="M12.5 17.5v-6M10 14l2.5-2.5L15 14" />
          </svg>
        </span>
        <h2>Upload a blank form</h2>
        <p className="fu-what">A PDF, a Word document or photos of each page (up to 6). Drop it here, or choose it.</p>
        <button type="button" className="primary" onClick={() => input.current?.click()}>Choose the form</button>
        <input
          ref={input}
          type="file"
          accept={ACCEPT}
          multiple
          hidden
          onChange={(e) => {
            void upload([...(e.target.files ?? [])])
            e.target.value = ''
          }}
        />
        <ul className="fu-promises" aria-label="What Assisa does with a form">
          {PROMISES.map((p) => (
            <li key={p.short} tabIndex={0} data-tip={p.tip}>
              <svg viewBox="0 0 24 24" aria-hidden="true">{p.icon}</svg>
              {p.short}
              <span className="sr-only">: {p.tip}</span>
            </li>
          ))}
        </ul>
      </div>
      {error && (
        <div className="fu-error" role="alert">
          <b>{error.message}</b>
          {error.problems.length > 0 && (
            <ul>
              {error.problems.map((p) => <li key={p}>{p}</li>)}
            </ul>
          )}
        </div>
      )}
    </section>
  )
}
