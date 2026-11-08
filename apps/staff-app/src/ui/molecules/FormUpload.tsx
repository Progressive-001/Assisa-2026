import { useEffect, useRef, useState, type DragEvent } from 'react'
import { useStore } from '../../app/store'
import { FormsError, placeForm, readUploadedForm, type FormRecord } from '../../features/forms/formsApi'
import type { Spot } from '../../features/forms/layout'
import { ACCEPT, closeReader, prepare, warmReader } from '../../features/forms/prepare'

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

type Busy = { name: string; started: number; done: Step[]; page?: string; spots?: Spot[] }

// The upload box: drop a blank form (a PDF, a Word document, or photos of the pages), or choose it.
export default function FormUpload({ onRead }: { onRead: (record: FormRecord) => void }) {
  const { session } = useStore()
  const input = useRef<HTMLInputElement>(null)
  const [over, setOver] = useState(false)
  const [busy, setBusy] = useState<Busy | null>(null)
  const [now, setNow] = useState(() => Date.now())
  const [error, setError] = useState<{ message: string; problems: string[] } | null>(null)

  // The page readers take several seconds to get ready: start while staff choose the file.
  useEffect(() => {
    void warmReader()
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
      <section className="panel fm-reading" aria-live="polite">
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
              <h2>Assisa is reading your form</h2>
              <p className="muted small">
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
          <p className="small muted fm-scan-note">Usually about half a minute. You can stay on this page while it works.</p>
        </div>
      </section>
    )
  }

  return (
    <section className="panel fm-upload">
      <div
        className={`fm-drop${over ? ' is-over' : ''}`}
        onDragOver={(e) => {
          e.preventDefault()
          setOver(true)
        }}
        onDragLeave={() => setOver(false)}
        onDrop={dropped}
      >
        <svg className="fm-drop-icon" viewBox="0 0 40 48" aria-hidden="true">
          <path d="M6 2h20l12 12v30a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2Z" fill="none" stroke="currentColor" strokeWidth="2" />
          <path d="M26 2v12h12M11 24h18M11 30h18M11 36h11" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        </svg>
        <div className="fm-drop-text">
          <h2>Upload a blank form</h2>
          <p className="muted">A PDF, a Word document (.docx), or photos of each page. Assisa reads it front to back and works out every question to ask the customer.</p>
        </div>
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
        <p className="small muted fm-drop-or">or drop it here · up to 6 photos, one for each page</p>
      </div>
      {error && (
        <div className="alert alert-warn fm-error" role="alert">
          <b>{error.message}</b>
          {error.problems.length > 0 && (
            <ul>
              {error.problems.map((p) => <li key={p}>{p}</li>)}
            </ul>
          )}
        </div>
      )}
      <ul className="fm-promises" aria-label="What Assisa does with a form">
        <li><b>Never asks for secrets.</b> PINs, passwords, card numbers, BVN and NIN are left for the customer to fill in by hand.</li>
        <li><b>Keeps private details private.</b> Phone and account numbers are said only by their last 4 digits; the email and address are never said aloud.</li>
        <li><b>You decide.</b> Nothing reaches a customer until you check the questions and publish the form.</li>
      </ul>
    </section>
  )
}
