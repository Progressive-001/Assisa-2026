import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useStore } from '../../app/store'
import { GUEST_LIMITS } from '../../features/guest/guest'
import { checkOnboarding, START_WITH, submitOnboarding, type Onboarding } from '../../features/guest/onboarding'
import { opaqueRef } from '../../features/request/fields'
import GhostIcon from '../atoms/GhostIcon'
import ChatPanel from '../organisms/ChatPanel'
import ComplaintForm from '../organisms/ComplaintForm'

// "Try the demo": a guest tries the real Assisa for a few minutes, as a bank customer with a
// complaint, with made-up details. The bank's form fills in beside the chat. When the time or the
// messages run out (or the complaint is done), the chat stops and offers to plan a trial.

/** Where "Back to the site" goes: the public site (the landing app). */
const SITE_URL: string = import.meta.env.VITE_SITE_URL || (import.meta.env.DEV ? 'http://localhost:5173/' : '/')
const LIMIT_MS = GUEST_LIMITS.minutes * 60 * 1000

export default function GuestScreen() {
  const { requests, identity, say } = useStore()
  const request = requests[0]
  const [stage, setStage] = useState<'try' | 'onboarding' | 'thanks'>('try')
  const [now, setNow] = useState(() => Date.now())
  const told = useRef(false)

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [])

  // No staff member in a demo: the bank's identity check is simulated after a moment.
  const phase = request?.phase
  const id = request?.id
  useEffect(() => {
    if (phase !== 'identity' || !id) return
    const t = window.setTimeout(() => identity(id, 'verified', opaqueRef()), 1800)
    return () => window.clearTimeout(t)
  }, [phase, id, identity])

  // Confirmed: in the real service, staff would send it to the bank. Say so once.
  useEffect(() => {
    if (phase === 'confirmed' && id && !told.current) {
      told.current = true
      say(id, 'This is where the staff member would send it to the bank. In this demo, nothing is sent, and nothing you typed is kept.')
    }
  }, [phase, id, say])

  if (!request) return <div className="guest" />

  // The limits start with the guest's first message. Choosing how to talk ("Type", "Speak") doesn't
  // count as one of the messages.
  const all = request.chat.filter((m) => m.from === 'customer')
  const sent = all.slice(request.notice ? 1 : 0)
  const startedAt = all[0]?.at
  const msLeft = startedAt ? Math.max(0, LIMIT_MS - (now - startedAt)) : LIMIT_MS
  const messagesLeft = Math.max(0, GUEST_LIMITS.messages - sent.length)
  const finished = request.phase === 'confirmed' || request.phase === 'closed'
  const over = msLeft === 0 || messagesLeft === 0 || finished
  const clock = `${Math.floor(msLeft / 60000)}:${String(Math.floor((msLeft % 60000) / 1000)).padStart(2, '0')}`

  if (stage !== 'try') return <OnboardingPage stage={stage} onDone={() => setStage('thanks')} />

  return (
    <div className="guest">
      <header className="guest-top">
        <div className="guest-who">
          <span className="guest-ghost"><GhostIcon /></span>
          <div>
            <p className="guest-title">Guest mode <span className="muted">· try Assisa as a bank customer</span></p>
            <p className="small muted">Talk or type, like a customer with a complaint. Use made-up details only, never your real ones.</p>
          </div>
        </div>
        <div className="guest-limits" aria-live="polite">
          <span className="chip-stat">{clock} left</span>
          <span className="chip-stat">{messagesLeft} message{messagesLeft === 1 ? '' : 's'} left</span>
          <a className="link" href={SITE_URL}>Back to the site</a>
        </div>
      </header>

      <div className="guest-body">
        <div className="guest-chat">
          <ChatPanel request={request} locked={over} />
          {over && (
            <div className="guest-end" role="dialog" aria-labelledby="guest-end-title">
              <span className="guest-ghost guest-ghost-lg"><GhostIcon size={34} /></span>
              <h2 id="guest-end-title">That’s a taste of Assisa.</h2>
              <p>
                {finished
                  ? 'You’ve seen the whole journey: you explained, Assisa filled the bank’s form, read it back, and you confirmed it.'
                  : 'Your demo time is up. You’ve seen how Assisa listens, fills the form and checks it with you.'}{' '}
                Want to try it with your own forms, staff and customers?
              </p>
              <div className="guest-end-actions">
                <button type="button" className="primary" onClick={() => setStage('onboarding')}>Plan a trial →</button>
                <a className="link" href={SITE_URL}>Back to the site</a>
              </div>
            </div>
          )}
        </div>
        <aside className="guest-form" aria-label="The bank’s form, filling in live">
          <p className="mono guest-form-label">The bank’s form, filling in as you talk</p>
          <ComplaintForm request={request} mode="live" />
        </aside>
      </div>
    </div>
  )
}

/** After the demo: a short onboarding, to plan a trial with the visitor's institution. */
function OnboardingPage({ stage, onDone }: { stage: 'onboarding' | 'thanks'; onDone: () => void }) {
  const [d, setD] = useState<Onboarding>({ institution: '', name: '', role: '', email: '', startWith: START_WITH[0], locations: '2–3' })
  const [problems, setProblems] = useState<string[]>([])
  const [sentOk, setSentOk] = useState(false)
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
    setSentOk((await submitOnboarding(d)).sent)
    onDone()
  }

  if (stage === 'thanks') {
    return (
      <div className="guest guest-center">
        <div className="onboard">
          <span className="guest-ghost guest-ghost-lg"><GhostIcon size={34} /></span>
          <h1>Thank you, {d.name.split(' ')[0] || 'and welcome'}.</h1>
          <p>We’ll plan a trial around {d.startWith.toLowerCase()} at {d.institution}: one type of request, {d.locations} locations, your own forms and systems. At the end, you decide to continue, change it or stop.</p>
          {!sentOk && <p className="small muted">Prototype site: these details are not sent anywhere yet.</p>}
          <a className="link" href={SITE_URL}>Back to the site</a>
        </div>
      </div>
    )
  }

  return (
    <div className="guest guest-center">
      <form className="onboard" onSubmit={submit} noValidate>
        <span className="guest-ghost guest-ghost-lg"><GhostIcon size={34} /></span>
        <h1>Plan a trial.</h1>
        <p className="muted">Try Assisa with your own forms, staff and customers, before anything is decided. Tell us a little about you, and we’ll plan it with you.</p>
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
          <label className="ob-field">How many locations
            <select {...field('locations')}>{['1', '2–3', '4–10', 'More than 10'].map((s) => <option key={s}>{s}</option>)}</select>
          </label>
        </div>
        {problems.length > 0 && <ul className="ob-problems" role="alert">{problems.map((p) => <li key={p}>{p}</li>)}</ul>}
        <button type="submit" className="primary ob-submit">Plan my trial →</button>
        <p className="small muted">Prototype site: submitting shows a confirmation and sends nothing yet.</p>
      </form>
    </div>
  )
}
