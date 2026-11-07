import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useToast } from '../../app/toast'
import { STAFF_APP_URL } from '../../app/config'
import ArrowIcon from '../atoms/ArrowIcon'
import Link from '../atoms/Link'

/** Where the form goes: the staff app's API, which emails it to the team (server/contact.ts). */
const CONTACT_URL = `${STAFF_APP_URL.replace(/\/?$/, '/')}api/contact`

/** The pilot-discussion request form. Emailed to the team; the visitor's address is the reply-to. */
export default function ContactForm() {
  const showToast = useToast()
  const [sending, setSending] = useState(false)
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
    try {
      const response = await fetch(CONTACT_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ kind: 'pilot', institution: data.org, name: data.name, email: data.email, page: location.href, took: Date.now() - opened.current }),
      })
      if (!response.ok) throw new Error(String(response.status))
      showToast('Thank you. We’ll be in touch within two working days.')
      form.reset()
    } catch {
      showToast('Sorry, that didn’t send. Please try again in a moment.')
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
      <p className="contact-note">We reply within two working days.</p>
      <p className="privacy-note">
        We use these details only to reply to you about Assisa. We never sell them or share them for marketing.{' '}
        <Link to="/privacy">How we handle your data</Link>
      </p>
    </form>
  )
}
