import { useEffect, useRef, useState, type ReactNode } from 'react'
import { formOf } from '../../data/forms'
import { readbackCard } from '../../features/assistant/agent'
import { guestSolved } from '../../features/case/caseWords'
import { mmss } from '../../features/guest/kioskDemo'
import { exitUrl, SITE_URL } from '../../features/guest/site'
import { useScrollLock } from '../../lib/smoothScroll'
import type { AssistedRequest, CaseFile } from '../../types'
import ArrowIcon from '../atoms/ArrowIcon'
import GuestAvatar from '../atoms/GuestAvatar'

// The end of "Try the demo", in two short steps: first one quick question (while it's fresh; easy to
// skip, and skipped if they already gave feedback), then the result, the ticket shown big, and one
// clear next step. Also the feedback on its own, from the end bar.

export function DemoComplete({ request, finished, caseFile, details, messages, taken, played, formName, feedback, feedbackSent, onStart, onClose }: {
  request: AssistedRequest
  finished: boolean
  caseFile?: CaseFile
  details: number
  messages: number
  taken: number
  /** The visitor played the bank's staff member too. */
  played: boolean
  /** One of the bank's own forms was filled in (not the complaint). */
  formName?: string
  feedback: ReactNode
  feedbackSent: boolean
  onStart: () => void
  onClose: () => void
}) {
  useScrollLock()
  const [sentBefore] = useState(feedbackSent)
  const solved = caseFile ? guestSolved(caseFile) : undefined
  const [skipped, setSkipped] = useState(false)
  // Sending the feedback moves straight on to the result.
  const showResult = skipped || feedbackSent
  const closeRef = useRef<HTMLButtonElement>(null)
  const startRef = useRef<HTMLButtonElement>(null)
  // What Assisa took from the visitor's own words (private details masked, as in the read-back).
  const words = readbackCard(request.values, formOf(request)).filter((row) => row.display && request.values[row.key]?.source !== 'staff').slice(0, 8)
  // The result card says what it has; "Show details" opens it, a few at a time, for a visitor who
  // wants to read the whole of what Assisa took from their words rather than the summary of it.
  const [allDetails, setAllDetails] = useState(false)
  const cardRef = useRef<HTMLDivElement>(null)
  const wordsRef = useRef<HTMLDivElement>(null)
  // Opening them reads on down the card, the way a person would; closing them comes back up to the
  // summary. The card is taller than the frame it sits in, so the rest is only there if it's scrolled to.
  useEffect(() => {
    const card = cardRef.current
    const words = wordsRef.current
    if (!card || !words) return
    const box = card.getBoundingClientRect()
    const row = words.getBoundingClientRect()
    const to = allDetails ? row.bottom - box.bottom + 16 : row.top - box.top - 8
    if (Math.abs(to) > 4) card.scrollBy({ top: to, behavior: 'smooth' })
  }, [allDetails])
  useEffect(() => (showResult ? startRef : closeRef).current?.focus({ preventScroll: true }), [showResult])
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  if (!showResult) {
    return (
      <div className="ge-overlay" onClick={(e) => e.target === e.currentTarget && onClose()}>
        <div className="ge-card ge-askcard" role="dialog" aria-modal="true" aria-labelledby="ge-title">
          <button ref={closeRef} type="button" className="fb-close" onClick={onClose} aria-label="Close" title="Close">×</button>
          <p className="ge-step">Step 1 of 2</p>
          <p className="guest-pill">{finished ? 'Demo complete' : 'Time’s up'}</p>
          <h2 id="ge-title">{caseFile?.state === 'done' ? 'Solved! One quick question first.' : finished ? 'Done! One quick question first.' : 'Time’s up. One quick question first.'}</h2>
          <p className="ge-lede">It helps us make Assisa better. Your result is next.</p>
          {feedback}
          <button type="button" className="link ge-skip" onClick={() => setSkipped(true)}>Skip to your result <ArrowIcon /></button>
        </div>
      </div>
    )
  }

  const both = played ? ' Then you stepped behind the counter as the bank’s staff member, checked the ID and saw her work.' : ''
  // One of the bank's own forms: what it shows is that any form a bank uploads is filled in by talking.
  const ownForm = formName && finished ? `You answered by talking, and Assisa wrote each answer in its box on the bank’s own “${formName}” form, then checked it with you. A bank uploads any of its paper forms, and she fills them in the same way.${both}` : undefined
  return (
    <div className="ge-overlay" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={cardRef} className="ge-card" role="dialog" aria-modal="true" aria-labelledby="ge-title">
        {!sentBefore && <p className="ge-step">Step 2 of 2</p>}
        <div className="ge-badge-row">
          <span className="ge-avatar">
            <GuestAvatar size={64} />
            <span className={`ge-check${finished ? '' : ' is-time'}`} aria-hidden="true">
              {finished ? <svg viewBox="0 0 24 24"><path d="M6 12.5 10.2 16.5 18 8.5" /></svg> : '⏱'}
            </span>
          </span>
        </div>
        <p className="guest-pill">{finished ? 'Demo complete' : 'Time’s up'}</p>
        <h2 id="ge-title">{solved ? solved.title : ownForm ? 'The bank’s own form, filled in by talking.' : finished ? 'Your complaint is on the bank’s form.' : 'That’s a taste of Assisa.'}</h2>
        <p className="ge-lede">
          {ownForm
            ? ownForm
            : solved
            ? `At the kiosk, you explained it in your own words. Assisa filled the form, checked it with you, then looked into it in the bank’s systems. ${solved.line}${both}`
            : finished
              ? `At the kiosk, you explained it in your own words. Assisa filled the form, checked it with you, and you confirmed it.${both}`
              : 'You’ve seen how Assisa listens, fills the bank’s form and checks it with you.'}
        </p>
        {caseFile?.ticket && (
          <p className="ge-ticket">
            <span>Your ticket</span>
            <b>{caseFile.ticket}</b>
            <small>From a pretend bank, with made-up accounts</small>
          </p>
        )}

        <dl className="ge-stats">
          <div><dt>Details filled</dt><dd>{details}</dd></div>
          <div><dt>Messages</dt><dd>{messages}</dd></div>
          <div><dt>Time</dt><dd>{mmss(taken)}</dd></div>
        </dl>

        {feedbackSent && !sentBefore && <p className="ge-thanks" role="status"><span aria-hidden="true">✓</span> Thanks for your feedback.</p>}

        {words.length > 0 && (
          <div ref={wordsRef} className={`ge-words${allDetails ? ' is-open' : ''}`}>
            <p className="ge-words-k">From your own words, Assisa filled in</p>
            <dl>
              {(allDetails ? words : words.slice(0, 4)).map((row) => <div key={row.key}><dt>{row.label}</dt><dd>{row.display}</dd></div>)}
            </dl>
            {words.length > 4 && (
              <button type="button" className="link ge-details" aria-expanded={allDetails} onClick={() => setAllDetails((open) => !open)}>
                {allDetails ? 'Show less' : `Show details (${words.length})`}
              </button>
            )}
          </div>
        )}

        <p className="ge-ask">Now picture it in your banking halls, with your own forms, staff and customers.</p>
        <button ref={startRef} type="button" className="primary ge-start" onClick={onStart}>Get started with Assisa <ArrowIcon /></button>
        <div className="ge-more">
          <button type="button" className="link" onClick={() => window.print()}>Save the form as PDF</button>
          <span aria-hidden="true">·</span>
          <button type="button" className="link" onClick={onClose}>Back to the kiosk</button>
          {!feedbackSent && (
            <>
              <span aria-hidden="true">·</span>
              <button type="button" className="link" onClick={() => setSkipped(false)}>Give feedback</button>
            </>
          )}
          <span aria-hidden="true">·</span>
          <a className="link" href={exitUrl()}>{SITE_URL ? 'Back to the site' : 'Start the demo again'}</a>
        </div>
      </div>
    </div>
  )
}

/** Feedback on its own, from the end bar: a small pop-up with the questions. */
export function FeedbackDialog({ children, sent, onClose }: { children: ReactNode; sent: boolean; onClose: () => void }) {
  useScrollLock()
  const closeRef = useRef<HTMLButtonElement>(null)
  useEffect(() => closeRef.current?.focus({ preventScroll: true }), [])
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  return (
    <div className="ge-overlay" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`ge-card fb-dialog${sent ? ' is-sent' : ''}`} role="dialog" aria-modal="true" aria-label="Your feedback">
        <button ref={closeRef} type="button" className="fb-close" onClick={onClose} aria-label="Close" title="Close">×</button>
        {sent ? (
          <div className="fb-done" role="status">
            <span className="fb-done-tick" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M6 12.5 10.2 16.5 18 8.5" /></svg></span>
            <h2>Thank you for your feedback.</h2>
            <p>It goes straight to the Assisa team, and helps us decide what to improve next.</p>
            <button type="button" className="primary fb-done-btn" onClick={onClose}>Done</button>
          </div>
        ) : (
          <>
            <h2>How was Assisa for you?</h2>
            {children}
          </>
        )}
      </div>
    </div>
  )
}
