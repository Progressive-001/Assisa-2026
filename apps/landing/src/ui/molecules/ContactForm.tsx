import { useState, type FormEvent } from 'react'
import { useToast } from '../../app/toast'
import { STAFF_APP_URL } from '../../app/config'
import ArrowIcon from '../atoms/ArrowIcon'

/** Where the form goes: the staff app's API, which emails it to the team (server/contact.ts). */
const CONTACT_URL = `${STAFF_APP_URL.replace(/\/?$/, '/')}api/contact`

/** The pilot-discussion request form. Emailed to the team; the visitor's address is the reply-to. */
export default function ContactForm() {
  const showToast = useToast()
  const [sending, setSending] = useState(false)

  async function onInterest(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const data = Object.fromEntries(new FormData(form)) as Record<string, string>
    setSending(true)
    try {
      const response = await fetch(CONTACT_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ kind: 'pilot', institution: data.org, name: data.name, email: data.email, website: data.leave_this_empty, page: location.href }),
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
      {/* Left empty by people; only spam bots fill it in. An odd name on purpose: browsers autofill
          fields called "website", and a customer’s message would be dropped as spam. */}
      <input name="leave_this_empty" tabIndex={-1} autoComplete="off" aria-hidden="true" style={{ position: 'absolute', left: '-9999px' }} />
      <button className="btn btn-primary" type="submit" style={{ width: '100%' }} disabled={sending}>
        {sending ? 'Sending…' : <>Request a pilot discussion <ArrowIcon /></>}
      </button>
      <p className="contact-note">We reply within two working days.</p>
    </form>
  )
}
