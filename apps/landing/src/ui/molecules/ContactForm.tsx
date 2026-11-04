import type { FormEvent } from 'react'
import { useToast } from '../../app/toast'
import ArrowIcon from '../atoms/ArrowIcon'

/** The pilot-discussion request form. On this preview site it does not send anything yet, and says so. */
export default function ContactForm() {
  const showToast = useToast()

  function onInterest(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    showToast('Thank you. This preview site doesn’t send forms yet, so nothing was shared.')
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
      <button className="btn btn-primary" type="submit" style={{ width: '100%' }}>Request a pilot discussion <ArrowIcon /></button>
      <p className="contact-note">Preview site: this form doesn’t send yet. It goes live before launch.</p>
    </form>
  )
}
