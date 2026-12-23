import { useEffect, useRef, useState, type DragEvent } from 'react'
import { linesFor, type Language } from '../../features/language/lines'
import { ACCEPT, prepare, warmUp, closeReader } from '../../features/forms/prepare'
import { loadOwner, useOwner } from '../../features/guest/owner'
import { OwnFormError, placeOwnForm, readOwnForm, type OwnForm } from '../../features/guest/demoForms'

// "Upload your own form", in "Try the demo".
//
// The demo's promise has always been that any form a bank has is filled in by talking. Staff could
// test that from the console, but a visitor had to take it on trust: the only forms on offer were
// the example, or whatever the bank had published. This is the visitor's own document, dropped
// straight in — so someone can bring their own form and watch it fill in.
//
// What it will not do: add the document to the institution's forms (it never touches that list), or
// show it to anyone else. Each form belongs to one visitor (server/guestForms.ts), is read once a
// day because reading is paid, and is dropped when a restart or a day clears it. The rules that
// apply to every form apply here too: PINs, passwords, card numbers, BVN and NIN are left out.

const STEPS = ['Opening your form', 'Finding the lines, boxes and tick squares', 'Working out each question', 'Ready']
const MAX_BYTES = 4 * 1024 * 1024

export default function OwnFormUpload({ lang, open = 0, onRead, onSkip, onBack }: { lang: Language; open?: number; onRead: (own: OwnForm, pages: Array<{ type: string; data: string; preview?: string }>) => void; onSkip: () => void; onBack?: () => void }) {
  const T = linesFor(lang)
  const input = useRef<HTMLInputElement>(null)
  const [over, setOver] = useState(false)
  const [busy, setBusy] = useState<{ name: string; step: number; started: number } | null>(null)
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (!busy) return
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [busy])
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
    setError(null)
    const tooBig = chosen.find((f) => f.size > MAX_BYTES)
    if (tooBig) return setError(T.demoOwnFormTooBig)
    setBusy({ name: chosen.length > 1 ? `${chosen.length} photos` : chosen[0].name, step: 0, started: Date.now() })
    try {
      const ready = await prepare(chosen)
      if (!ready.ok) {
        setBusy(null)
        return setError(ready.error)
      }
      setBusy((b) => (b ? { ...b, step: 1 } : b))
      // The boxes are found in the browser while the form is read; each answer is then put in its own box.
      void ready.layouts.catch(() => undefined)
      setBusy((b) => (b ? { ...b, step: 2 } : b))
      const read = await readOwnForm(ready.files)
      const own = await placeOwnForm(read, ready.layouts)
      setBusy((b) => (b ? { ...b, step: 3 } : b))
      // Keep the exact pages in the same-tab handover before we leave the kiosk. The server's
      // temporary upload cache may not be shared between serverless invocations.
      onRead(own, ready.files.map(({ type, data, preview }) => ({ type, data, preview })))
    } catch (e) {
      setBusy(null)
      // Out of readings for today: say so plainly, and offer the example instead of a dead end.
      if (e instanceof OwnFormError) {
        if (!owner && /today|tomorrow/i.test(e.message)) setSpent(true)
        setError(e.message)
      } else setError('The form couldn’t be read just now. Please try again.')
    }
  }

  const dropped = (e: DragEvent) => {
    e.preventDefault()
    setOver(false)
    void upload([...e.dataTransfer.files])
  }

  if (busy) {
    const seconds = Math.max(0, Math.round((now - busy.started) / 1000))
    return (
      <div className="kdo-busy" role="status" aria-live="polite">
        <div className="kdo-busy-head">
          <span className="kdo-eyebrow">{T.demoOwnFormTitle}</span>
          {/* The same spinner as the staff console's upload, so a wait looks like the same wait. */}
          <span className="kdo-spinner" aria-hidden="true" />
          <b className="kdo-title">{T.demoOwnFormBusy}</b>
          <p className="kdo-name">
            {busy.name} ·{' '}
            <span className="kdo-clock">
              {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, '0')}
            </span>
          </p>
        </div>
        <ol className="kdo-steps">
          {STEPS.map((label, i) => (
            <li key={label} className={i < busy.step ? 'is-done' : i === busy.step ? 'is-now' : undefined}>
              <i aria-hidden="true">{i < busy.step ? '✓' : i + 1}</i>
              {label}
            </li>
          ))}
        </ol>
        {/* The page being read: a drawing only, with a line that passes over it. */}
        <div className="kdo-scan" aria-hidden="true">
          <span className="kdo-scan-bar is-wide" />
          <span className="kdo-scan-bar" />
          <span className="kdo-scan-grid">
            <span />
            <span />
            <span />
            <span />
          </span>
          <span className="kdo-scan-line" />
        </div>
        <p className="kdo-note">{T.demoOwnFormSlow}</p>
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
      {onBack && (
        <button type="button" className="kdo-backlink" onClick={onBack}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" d="M15 6l-6 6 6 6" />
          </svg>
          {T.demoBack}
        </button>
      )}
      <div className="kdo-head">
        <span className="kdo-eyebrow">{T.demoOwnFormTitle}</span>
        <h2 className="kdo-title">{T.demoOwnFormHeading}</h2>
        <p className="kdo-lead">{T.demoOwnFormLead}</p>
      </div>
      <div className="kdo-sheet">
        <div className="kdo-zone">
          <span className="kdo-plate" aria-hidden="true">
            <svg viewBox="0 0 24 24">
              <path fill="currentColor" d="M12 3 7 8h3v6h4V8h3l-5-5ZM5 15v4h14v-4h2v6H3v-6h2Z" />
            </svg>
          </span>
          <h3 className="kdo-drop">{T.demoOwnFormDrop}</h3>
          <span className="kdo-or">{T.demoOwnFormOr}</span>
          <button type="button" className="kdo-open" onClick={() => input.current?.click()}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path fill="currentColor" d="M7 3h8l4 4v14H7V3Zm2 2v14h8V9h-4V5H9Z" />
            </svg>
            <span>{T.demoOwnFormChoose}</span>
          </button>
          <p className="kdo-hint">{T.demoOwnFormTypes}</p>
          <p className="kdo-blank">
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path fill="currentColor" d="M7 10V8a5 5 0 0 1 10 0v2h1a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1v-9a1 1 0 0 1 1-1h1Zm2 0h6V8a3 3 0 0 0-6 0v2Z" />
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
          void upload(chosen)
        }}
      />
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
  )
}
