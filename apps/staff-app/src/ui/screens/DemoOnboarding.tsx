import { useEffect, useRef, useState, type FormEvent } from 'react'
import { checkOnboarding, START_WITH, submitOnboarding, type Onboarding } from '../../features/guest/onboarding'
import { exitUrl, SITE_URL } from '../../features/guest/site'
import ArrowIcon from '../atoms/ArrowIcon'
import GuestAvatar from '../atoms/GuestAvatar'
import PrivacyNote from '../atoms/PrivacyNote'
import ThemeToggle from '../atoms/ThemeToggle'

/** After the demo: a short onboarding, to get the visitor's institution started. */
export default function DemoOnboarding({ stage, played, onDone }: { stage: 'onboarding' | 'thanks'; played?: string; onDone: () => void }) {
  const [d, setD] = useState<Onboarding>({ institution: '', name: '', role: '', email: '', startWith: START_WITH[0], locations: '2–3' })
  const [problems, setProblems] = useState<string[]>([])
  const [sending, setSending] = useState(false)
  const opened = useRef(0) // when the form appeared
  useEffect(() => {
    opened.current = Date.now()
  }, [])
  const field = (key: keyof Onboarding) => ({
    value: d[key],
    onChange: (e: { target: { value: string } }) => {
      setD({ ...d, [key]: e.target.value })
      setProblems([]) // checked again on submit
    },
  })

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const found = checkOnboarding(d)
    setProblems(found)
    if (found.length) return
    setSending(true)
    const { sent } = await submitOnboarding(d, Date.now() - opened.current)
    setSending(false)
    // Not sent: stay on the form, with their details, and say so.
    if (!sent) return setProblems(['Your details didn’t reach us just now. Please try again in a moment.'])
    onDone()
  }

  if (stage === 'thanks') {
    return (
      <div className="guest guest-center">
        <ThemeToggle className="guest-theme" />
        <div className="onboard onboard-thanks">
          <GuestAvatar size={60} />
          <h1>Thank you, {d.name.split(' ')[0] || 'and welcome'}.</h1>
          <p>We’ll be in touch to set up Assisa for {d.startWith.toLowerCase()} at {d.institution}, on your own forms, starting in {d.locations === '1' ? 'one location' : `${d.locations} locations`}.</p>
          <a className="primary ob-back" href={exitUrl()}>{SITE_URL ? 'Back to the site' : 'Start the demo again'}</a>
        </div>
      </div>
    )
  }

  return (
    <div className="guest guest-center">
      <ThemeToggle className="guest-theme" />
      <div className="onboard-wrap">
        <aside className="onboard-next">
          <GuestAvatar size={52} />
          <h2>How getting started works</h2>
          <ol>
            <li><b>1</b><span><strong>We get in touch</strong> within two working days to meet your team.</span></li>
            <li><b>2</b><span><strong>We set up your first form</strong> together in a 45-minute session: its fields, your rules, today’s process.</span></li>
            <li><b>3</b><span><strong>You go live</strong> in a few locations first, then choose a plan to roll out further.</span></li>
          </ol>
          {played && <p className="small muted">You just tried: {played.toLowerCase()}, at the branch kiosk.</p>}
        </aside>

        <form className="onboard" onSubmit={submit} noValidate>
          <h1>Get started with Assisa.</h1>
          <p className="muted">Tell us about your institution, and we’ll set Assisa up on your own forms, with your staff and customers.</p>
          <label className="ob-field">Institution<input {...field('institution')} placeholder="e.g. Example Bank Plc or City General Hospital" autoComplete="organization" /></label>
          <div className="ob-row">
            <label className="ob-field">Your name<input {...field('name')} placeholder="e.g. Adaeze Okafor" autoComplete="name" /></label>
            <label className="ob-field">Your role<input {...field('role')} placeholder="e.g. Head of Customer Operations" autoComplete="organization-title" /></label>
          </div>
          <label className="ob-field">Work email<input {...field('email')} type="email" placeholder="you@institution.example" autoComplete="email" /></label>
          <div className="ob-row">
            <label className="ob-field">Start with
              <select {...field('startWith')}>{START_WITH.map((s) => <option key={s}>{s}</option>)}</select>
            </label>
            <label className="ob-field">Locations to start
              <select {...field('locations')}>{['1', '2–3', '4–10', 'More than 10'].map((s) => <option key={s}>{s}</option>)}</select>
            </label>
          </div>
          {problems.length > 0 && <ul className="ob-problems" role="alert">{problems.map((p) => <li key={p}>{p}</li>)}</ul>}
          <button type="submit" className="primary ob-submit" disabled={sending}>{sending ? 'Sending…' : <>Get started <ArrowIcon /></>}</button>
          <PrivacyNote className="ob-privacy" />
        </form>
      </div>
    </div>
  )
}
