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
 * quick, with a browser that fills the boxes in for them. So a quick send is held here until
 * the time has passed, and the thanks that follows is true.
 */
const SOONEST_MS = 1600

/** The same test the server makes (EMAIL in server/contact.ts), so a form it would refuse is caught here first. */
const EMAIL = /^[^\s@<>()",;]+@[^\s@<>()",;]+\.[^\s@<>()",;]+$/

/**
 * The server's request limit is 8192 bytes (server/contact.ts). With every box full in a script that takes 3 bytes a
 * character (such as Chinese or Japanese), the form is about 4,600 bytes, and about 5,100 with a non-ASCII email: well inside it.
 */
const MAX = { org: 150, name: 100, role: 100, email: 254, message: 1000 }

type Field = 'org' | 'name' | 'role' | 'email'
type Errors = Partial<Record<Field, string>>

const FIELDS: Field[] = ['org', 'name', 'role', 'email']

/** What is wrong with the form, in plain words, one line for each box. */
function problems(data: Record<string, string>): Errors {
  const errors: Errors = {}
  if (!data.org.trim()) errors.org = 'Please add your institution.'
  if (!data.name.trim()) errors.name = 'Please add your name.'
  if (!data.role.trim()) errors.role = 'Please add your role.'
  if (!data.email.trim()) errors.email = 'Please add a work email we can reply to.'
  else if (!EMAIL.test(data.email.trim())) errors.email = 'This email does not look right. It should look like name@institution.com.'
  return errors
}

/**
 * The pilot-discussion request form. Emailed to the team; the visitor's address is the reply-to.
 *
 * A box that is missing or wrong is said under that box, in the page's own style (the form turns the
 * browser's pop-up warnings off with `noValidate`, and does its own checks).
 *
 * What happened to the request is said in the form itself, under the button, and stays there until
 * the visitor leaves the page or sends again: thanks when it has gone, and when it has not, an
 * address to write to that does not depend on this form.
 */
export default function ContactForm() {
  const [sending, setSending] = useState(false)
  const [result, setResult] = useState<'sent' | 'failed' | null>(null)
  const [errors, setErrors] = useState<Errors>({})
  // Counts the sends that found a problem, so an error that is still there is announced again.
  const [attempt, setAttempt] = useState(0)
  // When the form appeared: one sent faster than a person could fill it in is taken for a spam bot.
  const opened = useRef(0)
  useEffect(() => {
    opened.current = Date.now()
  }, [])

  async function onInterest(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const data = Object.fromEntries(new FormData(form)) as Record<string, string>
    const found = problems(data)
    setErrors(found)
    setResult(null)
    const first = FIELDS.find((field) => found[field])
    if (first) {
      setAttempt((n) => n + 1)
      // The error is drawn after this runs, so it is announced by its own alert role; this moves focus to the box.
      form.querySelector<HTMLElement>(`#${first}`)?.focus()
      return
    }
    setSending(true)
    try {
      const early = SOONEST_MS - (Date.now() - opened.current)
      if (early > 0) await new Promise((done) => window.setTimeout(done, early))
      const message = data.message.trim()
      const response = await fetch(CONTACT_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        // `name`, `role` and the optional `message` each have their own field on the server.
        body: JSON.stringify({
          kind: 'pilot',
          institution: data.org.trim(),
          name: data.name.trim(),
          role: data.role.trim(),
          email: data.email.trim(),
          ...(message ? { message } : {}),
          page: `${location.origin}${location.pathname}`.slice(0, 200),
          took: Date.now() - opened.current,
        }),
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

  /** What a box needs so its error is tied to it for a screen reader, and goes as soon as it is being fixed. */
  const aria = (field: Field) => ({
    'aria-invalid': errors[field] ? (true as const) : undefined,
    'aria-describedby': errors[field] ? `${field}-error` : undefined,
    onInput: () => {
      if (errors[field]) setErrors((now) => ({ ...now, [field]: undefined }))
    },
  })
  // role="alert": the message is announced when it appears, even though focus moved before it was drawn, or was already in the box.
  const note = (field: Field) =>
    errors[field] && (
      <p className="field-error" id={`${field}-error`} key={attempt} role="alert">
        {errors[field]}
      </p>
    )

  return (
    <form className="contact-form" onSubmit={onInterest} noValidate>
      <div>
        <label htmlFor="org">Institution</label>
        <input id="org" name="org" autoComplete="organization" maxLength={MAX.org} placeholder="e.g. Example Bank Plc or City General Hospital" required {...aria('org')} />
        {note('org')}
      </div>
      <div className="contact-pair">
        <div>
          <label htmlFor="name">Your name</label>
          <input id="name" name="name" autoComplete="name" maxLength={MAX.name} placeholder="e.g. Adaeze Okafor" required {...aria('name')} />
          {note('name')}
        </div>
        <div>
          <label htmlFor="role">Your role</label>
          <input id="role" name="role" autoComplete="organization-title" maxLength={MAX.role} placeholder="e.g. Head of Operations" required {...aria('role')} />
          {note('role')}
        </div>
      </div>
      <div>
        <label htmlFor="email">Work email</label>
        <input id="email" name="email" type="email" autoComplete="email" maxLength={MAX.email} placeholder="you@institution.example" required {...aria('email')} />
        {note('email')}
      </div>
      <div>
        <label htmlFor="message">Message <span className="field-optional">(optional)</span></label>
        <textarea id="message" name="message" rows={3} maxLength={MAX.message} placeholder="Anything you would like us to know before we speak" />
      </div>
      <button className="btn btn-primary" type="submit" style={{ width: '100%' }} disabled={sending}>
        {sending ? 'Sending…' : <>Discuss a pilot <ArrowIcon /></>}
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
