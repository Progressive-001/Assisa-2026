import { useEffect, useRef, useState, type DragEvent } from 'react'
import { useStore } from '../../app/store'
import { FormsError, readUploadedForm, type FormRecord } from '../../features/forms/formsApi'
import { ACCEPT, prepare } from '../../features/forms/prepare'

/** What Assisa does while it reads, step by step, so the wait shows the work being done. */
const STEPS = ['Opening the form', 'Reading every page, front to back', 'Working out each question to ask', 'Leaving out PINs, BVN and other secrets', 'Setting up the paper form']
const STEP_MS = 4500

// The upload box: drop a blank form (a PDF, a Word document, or photos of the pages), or choose it.
export default function FormUpload({ onRead }: { onRead: (record: FormRecord) => void }) {
  const { session } = useStore()
  const input = useRef<HTMLInputElement>(null)
  const [over, setOver] = useState(false)
  const [reading, setReading] = useState<string | null>(null)
  const [step, setStep] = useState(0)
  const [error, setError] = useState<{ message: string; problems: string[] } | null>(null)

  useEffect(() => {
    if (!reading) return
    const timer = window.setInterval(() => setStep((s) => Math.min(s + 1, STEPS.length - 1)), STEP_MS)
    return () => window.clearInterval(timer)
  }, [reading])

  const upload = async (chosen: File[]) => {
    if (!session || reading) return
    setError(null)
    const ready = await prepare(chosen)
    if (!ready.ok) return setError({ message: ready.error, problems: [] })
    setStep(0)
    setReading(chosen.length > 1 ? `${chosen.length} photos` : chosen[0].name)
    try {
      onRead(await readUploadedForm(session, ready.files))
    } catch (e) {
      setError(e instanceof FormsError ? { message: e.message, problems: e.problems } : { message: 'The form couldn’t be read just now. Please try again.', problems: [] })
    } finally {
      setReading(null)
    }
  }
  const dropped = (e: DragEvent) => {
    e.preventDefault()
    setOver(false)
    void upload([...e.dataTransfer.files])
  }

  if (reading) {
    return (
      <section className="panel fm-reading" aria-live="polite">
        <div className="fm-reading-head">
          <span className="fm-spinner" aria-hidden="true" />
          <div>
            <h2>Assisa is reading your form</h2>
            <p className="muted small">{reading} · this can take up to a minute</p>
          </div>
        </div>
        <ol className="fm-steps">
          {STEPS.map((s, i) => (
            <li key={s} className={i < step ? 'is-done' : i === step ? 'is-now' : ''}>
              <i aria-hidden="true">{i < step ? '✓' : i + 1}</i>
              {s}
            </li>
          ))}
        </ol>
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
