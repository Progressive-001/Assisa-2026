import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import {
  checkFeedback,
  HELPS_CHOICES,
  submitFeedback,
  WHO_CHOICES,
  WORKED_CHOICES,
  type DemoFacts,
  type FeedbackAnswers,
} from '../../features/guest/feedback'
import PrivacyNote from '../atoms/PrivacyNote'

/**
 * A few quick questions after the demo, so we learn whether Assisa solves the problem: did it work,
 * would it help, and what should we improve. The first question shows on its own; answering it
 * opens the rest (all optional). Kept for the owner's dashboard (12 months) and emailed to the team;
 * nothing said in the demo goes with it.
 */
export default function DemoFeedback({ demo, sent, onSent }: { demo: DemoFacts; sent: boolean; onSent: () => void }) {
  const [a, setA] = useState<FeedbackAnswers>({ note: '', email: '' })
  const [problem, setProblem] = useState<string>()
  const [sending, setSending] = useState(false)
  const opened = useRef(0) // when the questions appeared (spam check)
  useEffect(() => {
    opened.current = Date.now()
  }, [])
  const id = useId()
  const set = (change: Partial<FeedbackAnswers>) => {
    setA((prev) => ({ ...prev, ...change }))
    setProblem(undefined)
  }

  if (sent) {
    return (
      <div className="fb fb-thanks" role="status">
        <span className="fb-thanks-tick" aria-hidden="true">✓</span>
        <p><b>Thank you for your feedback.</b> It goes straight to the Assisa team, and helps us decide what to improve next.</p>
      </div>
    )
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const found = checkFeedback(a)
    if (found) return setProblem(found)
    setSending(true)
    const result = await submitFeedback({ ...a, note: a.note.trim(), email: a.email.trim() }, demo, Date.now() - opened.current)
    setSending(false)
    if (!result.sent) return setProblem(result.error ?? 'Your feedback didn’t reach us just now. Please try again in a moment.')
    onSent()
  }

  // The prompt for their own words follows their first answer.
  const notePrompt =
    a.worked === 'no' ? 'What went wrong? Where did Assisa get stuck?' : a.worked === 'partly' ? 'What didn’t work well?' : 'What did you like? What could be better?'

  return (
    <form className={`fb${a.worked ? ' is-open' : ''}`} onSubmit={submit} noValidate aria-labelledby={`${id}-q1`}>
      <p className="fb-kicker">Help us improve Assisa</p>
      <Choices
        id={`${id}-q1`}
        question="Did Assisa understand you and fill in the form?"
        choices={WORKED_CHOICES}
        value={a.worked}
        onPick={(worked) => set({ worked })}
        big
      />

      {a.worked && (
        <div className="fb-more">
          <Choices id={`${id}-q2`} question="Would this help customers at a bank?" choices={HELPS_CHOICES} value={a.helps} onPick={(helps) => set({ helps })} />
          <label className="fb-field">
            <span className="fb-q">{notePrompt} <span className="fb-opt">Optional</span></span>
            <textarea rows={3} maxLength={1500} value={a.note} onChange={(e) => set({ note: e.target.value })} placeholder="Anything you noticed helps us." />
          </label>
          <Choices id={`${id}-q3`} question="Which describes you best?" choices={WHO_CHOICES} value={a.who} onPick={(who) => set({ who })} optional />
          <label className="fb-field">
            <span className="fb-q">Your email, if we may ask you more <span className="fb-opt">Optional</span></span>
            <input type="email" value={a.email} onChange={(e) => set({ email: e.target.value })} placeholder="you@example.com" autoComplete="email" />
          </label>
          {problem && <p className="fb-problem" role="alert">{problem}</p>}
          <button type="submit" className="primary fb-send" disabled={sending}>{sending ? 'Sending…' : 'Send feedback'}</button>
          <PrivacyNote className="fb-privacy">Your answers here are kept for up to 12 months to improve Assisa. Nothing you said in the demo is included.</PrivacyNote>
        </div>
      )}
      {!a.worked && problem && <p className="fb-problem" role="alert">{problem}</p>}
    </form>
  )
}

/** One question with its answers as buttons (one can be chosen; press again to keep it). */
function Choices<T extends string>({ id, question, choices, value, onPick, big, optional }: {
  id: string; question: string; choices: { value: T; label: string }[]; value?: T; onPick: (v: T) => void; big?: boolean; optional?: boolean
}) {
  return (
    <div className="fb-group">
      <p className="fb-q" id={id}>{question} {optional && <span className="fb-opt">Optional</span>}</p>
      <div className={`fb-choices${big ? ' is-big' : ''}`} role="radiogroup" aria-labelledby={id}>
        {choices.map((c) => (
          <button
            key={c.value}
            type="button"
            role="radio"
            aria-checked={value === c.value}
            className={`chip fb-choice fb-${c.value}${value === c.value ? ' is-on' : ''}`}
            onClick={() => onPick(c.value)}
          >
            {c.label}
          </button>
        ))}
      </div>
    </div>
  )
}
