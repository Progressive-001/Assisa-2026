import { useEffect, useRef, useState, type FormEvent } from 'react'
import { STAFF_APP_URL } from '../../app/config'
import { CONTACT_EMAIL } from '../../data/site'
import ArrowIcon from '../atoms/ArrowIcon'
import Link from '../atoms/Link'

/** Where the form goes: the staff app's API, which emails it to the team (server/contact.ts). */
const CONTACT_URL = `${STAFF_APP_URL.replace(/\/?$/, '/')}api/contact`

/**
 * The server takes a form sent sooner than this after it appeared for a spam bot's: it answers
 * "sent" and emails nothing (MIN_FILL_MS in server/contact.ts, 1.5 seconds). A person can be that
 * quick, with a browser that fills the three boxes in for them. So a quick send is held here until
 * the time has passed, and the thanks that follows is true.
 */
const SOONEST_MS = 1600

/**
 * The pilot-discussion request form. Emailed to the team; the visitor's address is the reply-to.
 *
 * What happened to the request is said in the form itself, under the button, and stays there until
 * the visitor leaves the page or sends again: thanks when it has gone, and when it has not, an
 * address to write to that does not depend on this form.
 */
export default function ContactForm() {
  const [sending, setSending] = useState(false)
  const [result, setResult] = useState<'sent' | 'failed' | null>(null)
  // When the form appeared: one sent faster than a person could fill it in is taken for a spam bot.
  const opened = useRef(0)
  useEffect(() => {
    opened.current = Date.now()
  }, [])

  async function onInterest(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const data = Object.fromEntries(new FormData(form)) as Record<string, string>
    setSending(true)
    setResult(null)
    try {
      const early = SOONEST_MS - (Date.now() - opened.current)
      if (early > 0) await new Promise((done) => window.setTimeout(done, early))
      const response = await fetch(CONTACT_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ kind: 'pilot', institution: data.org, name: data.name, email: data.email, page: location.href, took: Date.now() - opened.current }),
      })
      if (!response.ok) throw new Error(String(response.status))
      // "Sent" has to mean an email went. A server in practice mode answers that it sent nothing
      // (`practice`), and anything unreadable is not a yes.
      const answer = (await response.json().catch(() => null)) as { sent?: boolean; practice?: boolean } | null
      if (!answer?.sent || answer.practice) throw new Error('not sent')
      setResult('sent')
      form.reset()
    } catch {
      setResult('failed')
    } finally {
      setSending(false)
    }
  }

  return (
    <form className="contact-form" onSubmit={onInterest}>
      <div>
        <label htmlFor="org">Institution</label>
        <input id="org" name="org" autoComplete="organization" placeholder="e.g. Example Bank Plc or City General Hospital" required />
      </div>
      <div>
        <label htmlFor="name">Your name &amp; role</label>
        <input id="name" name="name" autoComplete="name" placeholder="e.g. Adaeze Okafor, Head of Customer Operations" required />
      </div>
      <div>
        <label htmlFor="email">Work email</label>
        <input id="email" name="email" type="email" autoComplete="email" placeholder="you@institution.example" required />
      </div>
      <button className="btn btn-primary" type="submit" style={{ width: '100%' }} disabled={sending}>
        {sending ? 'Sending…' : <>Request a pilot discussion <ArrowIcon /></>}
      </button>
      {/* Always in the page, empty until there is something to say, so a screen reader announces it. */}
      <div className="contact-result" role="status" aria-live="polite" data-state={result ?? undefined}>
        {result === 'sent' && <p>Thank you. We’ll be in touch within two working days.</p>}
        {result === 'failed' && (
          <p>
            Sorry, that didn’t send. Please try again in a moment, or email us at <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.
          </p>
        )}
      </div>
      <p className="contact-note">We reply within two working days.</p>
      <p className="privacy-note">
        We use these details only to reply to you about Assisa. We never sell them or share them for marketing.{' '}
        <Link to="/privacy">How we handle your data</Link>
      </p>
    </form>
  )
}
