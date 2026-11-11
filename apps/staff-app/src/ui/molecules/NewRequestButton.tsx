import { useEffect, useRef, useState } from 'react'
import { useStore } from '../../app/store'
import { WORKFLOW } from '../../data/workflow'
import { publishedForms } from '../../features/forms/formsApi'
import type { Language } from '../../features/language/lines'

/** The languages staff can start a conversation in. */
const SPOKEN: { id: Language; label: string }[] = [
  { id: 'en', label: 'English' },
  { id: 'pcm', label: 'Pidgin' },
]

const TIP = 'Help a customer here: sit with a walk-in customer and Assisa talks them through a form'

// "Help a customer here": for a walk-in customer a staff member sits with (someone who can't or won't
// use the kiosk, a complaint taken over the counter). Most customers are helped by Assisa on their own,
// so this is a quiet "+" in the rail, not the dashboard's headline. Its menu opens beside the rail:
// first the language Assisa will speak (English or Nigerian Pidgin), then which form (the transaction
// complaint, or one the institution published).
export default function NewRequestButton({ disabled }: { disabled?: boolean }) {
  const { startRequest, forms } = useStore()
  const published = publishedForms(forms)
  const [open, setOpen] = useState(false)
  const [language, setLanguage] = useState<Language>('en')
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

  const start = (id: string) => {
    setOpen(false)
    startRequest(id, language)
  }
  return (
    <div className="new-req" ref={box}>
      <button type="button" className="rail-btn rail-new" onClick={() => setOpen((o) => !o)} disabled={disabled} aria-label="Help a customer here" aria-expanded={open} aria-haspopup="menu" data-tip={disabled ? 'You’re helping a customer now. Leave or finish first.' : TIP}>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M12 5.5v13M5.5 12h13" />
        </svg>
        <span className="rail-label">Help</span>
        <span className="rail-name">Help a customer here</span>
      </button>
      {open && (
        <div className="new-req-menu" role="menu" aria-label="Help a customer here">
          <p className="new-req-k">Language</p>
          <div className="new-req-lang" role="radiogroup" aria-label="Language Assisa speaks">
            {SPOKEN.map((l) => (
              <button key={l.id} type="button" role="radio" aria-checked={language === l.id} className={language === l.id ? 'is-on' : ''} onClick={() => setLanguage(l.id)}>
                {l.label}
              </button>
            ))}
          </div>
          <p className="new-req-k">Which form?</p>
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
