import type { FormEvent } from 'react'
import ArrowIcon from '../atoms/ArrowIcon'

type ContactSectionProps = {
  showToast: (message: string) => void
}

export default function ContactSection({ showToast }: ContactSectionProps) {
  function onInterest(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const org = String(new FormData(event.currentTarget).get('org') ?? '').trim()
    showToast(`Thank you${org ? `, ${org}` : ''}. This demo sends nothing; contact Emmanuel to book.`)
    event.currentTarget.reset()
  }

  return (
    <div className="wrap">
      <div className="final" id="pilot-contact">
        <h2>Start with one workflow,<br />in one conversation.</h2>
        <p>Book a 45-minute working session with your sponsor, compliance and operations leads. We will map one intake workflow, agree the pilot locations, and name what success must prove, before any code touches a real customer.</p>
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
          <p className="small" style={{ textAlign: 'center' }}>Demo form on this prototype page, submitting shows a confirmation here and sends nothing. Contact: Emmanuel, Product Owner, Assista (working name).</p>
        </form>
      </div>
    </div>
  )
}
