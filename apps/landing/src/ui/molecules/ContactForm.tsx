import type { FormEvent } from 'react'
import { useToast } from '../../app/toast'
import ArrowIcon from '../atoms/ArrowIcon'

/** The pilot-session request form, shared by the home page and the Contact page. */
export default function ContactForm() {
  const showToast = useToast()

  function onInterest(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const org = String(new FormData(event.currentTarget).get('org') ?? '').trim()
    showToast(`Thank you${org ? `, ${org}` : ''}. This demo sends nothing; contact Emmanuel to book.`)
    event.currentTarget.reset()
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
      <button className="btn btn-primary" type="submit" style={{ width: '100%' }}>Request the pilot session <ArrowIcon /></button>
      <p className="small" style={{ textAlign: 'center' }}>Demo form on this prototype site: submitting shows a confirmation here and sends nothing. Contact: Emmanuel, Product Owner, Assisa (working name).</p>
    </form>
  )
}
