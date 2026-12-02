import { useEffect, useRef, useState, type ReactNode } from 'react'
import { guestSolved } from '../../features/case/caseWords'
import { mmss } from '../../features/guest/kioskDemo'
import { exitUrl, SITE_URL } from '../../features/guest/site'
import { useScrollLock } from '../../lib/smoothScroll'
import type { AssistedRequest, CaseFile } from '../../types'
import ArrowIcon from '../atoms/ArrowIcon'
import GuestAvatar from '../atoms/GuestAvatar'

// The end of "Try the demo", in two short steps: first one quick question (while it's fresh; easy to
// skip, and skipped if they already gave feedback), then the result: what Assisa did in one line, the
// ticket shown big, one line of numbers, and one clear next step. Nothing to read through: the visitor
// has just watched all of it happen. Also the feedback on its own, from the end bar.

export function DemoComplete({ finished, caseFile, details, messages, taken, played, formName, feedback, feedbackSent, onStart, onClose }: {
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

  // One line on what happened: what she did, and the part the visitor played.
  const both = played ? ' You saw it from the staff side too.' : ''
  // One of the bank's own forms: what it shows is that any form a bank uploads is filled in by talking.
  const ownForm = formName && finished ? `You talked, and Assisa wrote each answer on the bank’s own “${formName}” form.${both}` : undefined
  return (
    <div className="ge-overlay" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="ge-card ge-result" role="dialog" aria-modal="true" aria-labelledby="ge-title">
        <button ref={closeRef} type="button" className="fb-close" onClick={onClose} aria-label="Close" title="Close">×</button>
        <div className="ge-badge-row">
          <span className="ge-avatar">
            <GuestAvatar size={64} />
            <span className={`ge-check${finished ? '' : ' is-time'}`} aria-hidden="true">
              {finished ? <svg viewBox="0 0 24 24"><path d="M6 12.5 10.2 16.5 18 8.5" /></svg> : '⏱'}
            </span>
          </span>
        </div>
        <h2 id="ge-title">{solved ? solved.title : ownForm ? 'The bank’s own form, filled in by talking.' : finished ? 'Your complaint is on the bank’s form.' : 'That’s a taste of Assisa.'}</h2>
        <p className="ge-lede">
          {ownForm
            ? ownForm
            : solved
            ? `${solved.line}${both}`
            : finished
              ? `You explained it in your own words, and Assisa filled the bank’s form.${both}`
              : 'You’ve seen how Assisa listens and fills the bank’s form.'}
        </p>
        {caseFile?.ticket && (
          <p className="ge-ticket">
            <span>Your ticket</span>
            <b>{caseFile.ticket}</b>
            <small>A pretend bank, made-up accounts</small>
          </p>
        )}

        {/* The numbers, in one line. */}
        <p className="ge-tally">
          <span><b>{details}</b> details</span>
          <span><b>{messages}</b> messages</span>
          <span><b>{mmss(taken)}</b> taken</span>
        </p>

        {feedbackSent && !sentBefore && <p className="ge-thanks" role="status"><span aria-hidden="true">✓</span> Thanks for your feedback.</p>}

        <button ref={startRef} type="button" className="primary ge-start" onClick={onStart}>Get started with Assisa <ArrowIcon /></button>
        <div className="ge-more">
          <button type="button" className="link" onClick={() => window.print()}>Save as PDF</button>
          <span aria-hidden="true">·</span>
          <a className="link" href={exitUrl()}>{SITE_URL ? 'Back to the site' : 'Start again'}</a>
        </div>
      </div>
    </div>
  )
}

/** Feedback on its own: a small pop-up with the questions. Opened from the end bar, or by itself a moment
 *  after the ending (then `lead` says why it matters, and `skipLabel` gives a clear way to close it). */
export function FeedbackDialog({ children, sent, onClose, lead, skipLabel }: { children: ReactNode; sent: boolean; onClose: () => void; lead?: string; skipLabel?: string }) {
  useScrollLock()
  // Focus goes to the heading when the pop-up opens (so a screen reader announces it, and nothing is
  // pressed by accident mid-reading), and comes back to what had it when the pop-up closes, however it
  // closes (Skip, ×, Escape or Done).
  const headingRef = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    const before = document.activeElement
    return () => {
      if (before instanceof HTMLElement && before !== document.body && before.isConnected) before.focus({ preventScroll: true })
    }
  }, [])
  // Again when the thanks replaces the questions: the heading that had focus is gone.
  useEffect(() => headingRef.current?.focus({ preventScroll: true }), [sent])
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  return (
    <div className="ge-overlay" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`ge-card fb-dialog${sent ? ' is-sent' : ''}`} role="dialog" aria-modal="true" aria-label="Your feedback">
        <button type="button" className="fb-close" onClick={onClose} aria-label="Close" title="Close">×</button>
        {sent ? (
          <div className="fb-done" role="status">
            <span className="fb-done-tick" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M6 12.5 10.2 16.5 18 8.5" /></svg></span>
            <h2 ref={headingRef} tabIndex={-1}>Thank you for your feedback.</h2>
            <p>It goes straight to the Assisa team, and helps us decide what to improve next.</p>
            <button type="button" className="primary fb-done-btn" onClick={onClose}>Done</button>
          </div>
        ) : (
          <>
            {lead && <p className="fb-lead">{lead}</p>}
            <h2 ref={headingRef} tabIndex={-1}>How was Assisa for you?</h2>
            {children}
            {skipLabel && <button type="button" className="secondary fb-skip" onClick={onClose}>{skipLabel}</button>}
          </>
        )}
      </div>
    </div>
  )
}
