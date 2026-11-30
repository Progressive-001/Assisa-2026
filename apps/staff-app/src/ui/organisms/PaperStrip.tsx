import { useRef, useState, type FormEvent } from 'react'
import type { Language } from '../../features/language/lines'

// The strip: everything the customer needs, with no panel behind any of it.
//
// This is the agon-agent reference's FloatingControls, ported (docs/PAPER_ON_SCREEN.md). Its rule is
// the one the customer gave in their own words — *remove the background* — and the count that follows
// from it: one surface on the screen, and it is the paper. So at the top there is a hairline and one
// line of her question; at the foot, one voice mark and one word, one suggested answer in her own
// hand, and one pill. No band, no rule, no second card.
//
// What is deliberately NOT here: the conversation. The customer asked to see a form, not a chat. Her
// question is one line that changes; her answers go on the paper. The details button in the pill holds
// the things a form screen still needs and cannot show — read it to me, the language, and the privacy
// statement — because they are the exception, not the screen.

export type StripProps = {
  lang: Language
  /** Her question, in one line. */
  caption: string
  /** How far through the form, 0–100. */
  progress: number
  /** Her suggested answer, tappable, in her own hand. */
  suggestion?: string
  /** What the voice is doing: writing the answer, or listening for one. */
  state: 'writing' | 'listening' | 'waiting'
  /** A ticked fact that she is working: the box is being written. */
  onSay: (text: string) => void
  onReadToMe?: () => void
  onLanguage?: () => void
  /** Shown while she is not listening: "just talk" is only honest when the microphone is up. */
  canTalk: boolean
  onTalk?: () => void
  /** Behind the details button. */
  children?: React.ReactNode
}

/** Her clay tag, beside her question: the same mark the read-back card uses. */
function Tag() {
  return <span className="ps-tag">Assisa</span>
}

/** The five-bar voice mark. */
function Voice({ active }: { active: boolean }) {
  return (
    <span className={`ps-voice${active ? ' is-on' : ''}`} aria-hidden="true">
      {[8, 14, 18, 12, 7].map((h, i) => (
        <i key={h} style={{ height: h, animationDelay: `${[0, 140, 280, 190, 90][i]}ms` }} />
      ))}
    </span>
  )
}

export default function Strip({ lang, caption, progress, suggestion, state, onSay, onReadToMe, onLanguage, canTalk, onTalk, children }: StripProps) {
  const [text, setText] = useState('')
  const [open, setOpen] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const writing = state === 'writing'

  const submit = (e: FormEvent) => {
    e.preventDefault()
    const clean = text.trim()
    if (!clean || writing) return
    onSay(clean)
    setText('')
    input.current?.focus()
  }

  return (
    <>
      {/* The hairline: how far through the form, along the very top edge of the screen. */}
      <div className="ps-progress" role="progressbar" aria-label="Form completion progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress)}>
        <span style={{ width: `${Math.max(4, Math.min(100, progress))}%` }} />
      </div>

      {/* Her question, over the desk, with the desk's own colour fading it into the paper. */}
      <header className="ps-top">
        <p className="ps-caption" aria-live="polite">
          <Tag />
          <span>{caption}</span>
        </p>
      </header>

      <footer className="ps-foot">
        <div className="ps-stack">
          <p className={`ps-turn${writing ? ' is-writing' : ''}`}>
            <Voice active={writing || state === 'listening'} />
            <span>{writing ? (lang === 'pcm' ? 'Assisa dey write' : 'Assisa is writing') : state === 'listening' ? (lang === 'pcm' ? 'I dey listen…' : 'Listening… speak now') : lang === 'pcm' ? 'Your turn: just talk' : 'Your turn: just talk'}</span>
          </p>

          {suggestion && !writing && (
            <button type="button" className="ps-say" onClick={() => onSay(suggestion)} aria-label={`Use suggested answer: ${suggestion}`}>
              <span>{suggestion}</span>
              <svg viewBox="0 0 20 20" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M7.5 4.5 13 10l-5.5 5.5" />
              </svg>
            </button>
          )}

          {open && (
            <div className="ps-details" role="dialog" aria-label="Form options and Bank Privacy details">
              <div className="ps-details-head">
                <span>Bank Privacy Mode</span>
                <button type="button" onClick={() => setOpen(false)}>Done</button>
              </div>
              {onReadToMe && (
                <button type="button" onClick={() => { onReadToMe(); setOpen(false) }}>
                  <span>Read it to me</span>
                  <small>Never your BVN</small>
                </button>
              )}
              {onLanguage && (
                <button type="button" onClick={onLanguage}>
                  <span>Language</span>
                  <small>{lang === 'en' ? 'English' : 'Pidgin'}</small>
                </button>
              )}
              {children}
            </div>
          )}

          <form className="ps-pill" onSubmit={submit}>
            <button
              type="button"
              className={`ps-mic${state === 'listening' ? ' is-on' : ''}`}
              onClick={onTalk}
              disabled={writing || !canTalk}
              aria-label={state === 'listening' ? 'Stop voice input' : 'Talk to Assisa'}
              aria-pressed={state === 'listening'}
            >
              <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                <path d="M12 3.5a3 3 0 0 1 3 3v5a3 3 0 0 1-6 0v-5a3 3 0 0 1 3-3Z" />
                <path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21" />
              </svg>
            </button>
            <input
              ref={input}
              value={text}
              onChange={(e) => setText(e.target.value)}
              disabled={writing}
              aria-label="Type your answer"
              placeholder={writing ? (lang === 'pcm' ? 'Assisa dey write…' : 'Assisa is writing…') : lang === 'pcm' ? 'Or type am here…' : 'Or type here…'}
            />
            <button type="button" className="ps-info" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-label="Form details and Read it to me">
              <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round">
                <circle cx="12" cy="12" r="8.5" />
                <path d="M12 11v5.5M12 8.2v.1" />
              </svg>
            </button>
            <button type="submit" className="ps-send" disabled={writing || !text.trim()} aria-label="Send answer">
              <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 19V5M6 11l6-6 6 6" />
              </svg>
            </button>
          </form>
        </div>
      </footer>
    </>
  )
}
