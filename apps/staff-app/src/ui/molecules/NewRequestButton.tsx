import { useEffect, useRef, useState } from 'react'
import { useStore } from '../../app/store'
import { WORKFLOW } from '../../data/workflow'
import { publishedForms } from '../../features/forms/formsApi'

// "+ New assisted request". With forms the institution has published, it first asks which form;
// with none, it starts a transaction complaint straight away, as before.
export default function NewRequestButton({ className, disabled }: { className: string; disabled?: boolean }) {
  const { startRequest, forms } = useStore()
  const published = publishedForms(forms)
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const away = (e: PointerEvent) => !box.current?.contains(e.target as Node) && setOpen(false)
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('pointerdown', away)
    document.addEventListener('keydown', esc)
    return () => {
      document.removeEventListener('pointerdown', away)
      document.removeEventListener('keydown', esc)
    }
  }, [open])

  if (!published.length) {
    return <button type="button" className={className} onClick={() => startRequest()} disabled={disabled}>+ New assisted request</button>
  }
  const start = (id: string) => {
    setOpen(false)
    startRequest(id)
  }
  return (
    <div className="new-req" ref={box}>
      <button type="button" className={className} onClick={() => setOpen((o) => !o)} disabled={disabled} aria-expanded={open} aria-haspopup="menu">
        + New assisted request
      </button>
      {open && (
        <div className="new-req-menu" role="menu" aria-label="Which form?">
          <p className="mono">WHICH FORM?</p>
          {[WORKFLOW, ...published].map((form) => (
            <button key={form.id} type="button" role="menuitem" onClick={() => start(form.id)}>
              <b>{form.id === WORKFLOW.id ? 'Transaction complaint' : form.name}</b>
              <span>{form.id === WORKFLOW.id ? 'Built in' : `${form.fields.filter((f) => f.route !== 'staff-only').length} questions`}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
