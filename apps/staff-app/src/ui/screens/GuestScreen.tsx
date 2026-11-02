import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useStore } from '../../app/store'
import { GUEST_LIMITS } from '../../features/guest/guest'
import { checkOnboarding, START_WITH, submitOnboarding, type Onboarding } from '../../features/guest/onboarding'
import { SCENARIOS, type Scenario } from '../../features/guest/scenarios'
import { opaqueRef } from '../../features/request/fields'
import type { Phase } from '../../types'
import GuestAvatar from '../atoms/GuestAvatar'
import ChatPanel from '../organisms/ChatPanel'
import ComplaintForm from '../organisms/ComplaintForm'

// "Try the demo": a guest tries the real Assisa for a few minutes, as a bank customer with a
// complaint, using made-up details. A welcome first (what happens, a situation to play), then the
// chat with the bank's form filling itself beside it, then "Plan a trial".

/** Where "Back to the site" goes: the public site (the landing app). */
const SITE_URL: string = import.meta.env.VITE_SITE_URL || (import.meta.env.DEV ? 'http://localhost:5173/' : '/')
const LIMIT_MS = GUEST_LIMITS.minutes * 60 * 1000

const STEPS = ['Say hello', 'Explain', 'Check', 'Done'] as const
const stepOf = (phase: Phase) =>
  ['greet', 'name', 'identity'].includes(phase) ? 0 : ['readback', 'correct'].includes(phase) ? 2 : ['confirmed', 'closed'].includes(phase) ? 3 : 1

type Stage = 'welcome' | 'try' | 'onboarding' | 'thanks'

export default function GuestScreen() {
  const { requests, identity, say } = useStore()
  const request = requests[0]
  const [stage, setStage] = useState<Stage>('welcome')
  const [scenario, setScenario] = useState<Scenario | null>(null)
  const [tab, setTab] = useState<'chat' | 'form'>('chat')
  const [now, setNow] = useState(() => Date.now())
  const told = useRef(false)
  const endRef = useRef<HTMLDivElement>(null)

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
      say(id, 'This is a demo, so nothing is sent to a bank, and nothing you typed is kept.')
    }
  }, [phase, id, say])

  // How many details are on the form, shown on the "Form" tab on a phone.
  const filled = request ? Object.entries(request.values).filter(([k, v]) => k !== 'description' && (v.value || v.skipped)).length : 0

  // The limits start with the guest's first message. Choosing how to talk ("Type", "Speak") doesn't
  // count as one of the messages.
  const all = request?.chat.filter((m) => m.from === 'customer') ?? []
  const sent = all.slice(request?.notice ? 1 : 0)
  const startedAt = all[0]?.at
  const msLeft = startedAt ? Math.max(0, LIMIT_MS - (now - startedAt)) : LIMIT_MS
  const messagesLeft = Math.max(0, GUEST_LIMITS.messages - sent.length)
  const finished = request?.phase === 'confirmed' || request?.phase === 'closed'
  const over = msLeft === 0 || messagesLeft === 0 || finished

  useEffect(() => {
    if (over && stage === 'try') endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }, [over, stage])

  if (!request) return <div className="guest" />
  if (stage === 'welcome') {
    return (
      <Welcome
        onStart={(s) => {
          setScenario(s)
          setStage('try')
        }}
      />
    )
  }
  if (stage === 'onboarding' || stage === 'thanks') return <OnboardingPage stage={stage} scenario={scenario} onDone={() => setStage('thanks')} />

  const step = stepOf(request.phase)
  const clock = `${Math.floor(msLeft / 60000)}:${String(Math.floor((msLeft % 60000) / 1000)).padStart(2, '0')}`
  const ring = 2 * Math.PI * 15

  return (
    <div className="guest">
      <header className="guest-top">
        <div className="guest-who">
          <GuestAvatar size={44} />
          <div>
            <p className="guest-title">You’re a guest <span className="guest-pill">Demo</span></p>
            <p className="small muted">Playing a bank customer, with made-up details.</p>
          </div>
        </div>

        <ol className="guest-steps" aria-label="Your progress">
          {STEPS.map((label, i) => (
            <li key={label} className={i < step ? 'is-done' : i === step ? 'is-now' : ''} aria-current={i === step ? 'step' : undefined}>
              <span className="gs-dot">{i < step ? '✓' : i + 1}</span>
              {label}
            </li>
          ))}
        </ol>

        <div className="guest-limits" aria-live="polite">
          <span className={`guest-clock${msLeft < 60000 && msLeft > 0 ? ' is-low' : ''}`} title="Time left in the demo">
            <svg viewBox="0 0 36 36" aria-hidden="true">
              <circle cx="18" cy="18" r="15" className="gc-track" />
              <circle cx="18" cy="18" r="15" className="gc-fill" strokeDasharray={ring} strokeDashoffset={ring * (1 - msLeft / LIMIT_MS)} />
            </svg>
            <b>{clock}</b> left
          </span>
          <span className="guest-count" title="Messages left in the demo">
            <b>{messagesLeft}</b> message{messagesLeft === 1 ? '' : 's'} left
          </span>
          <a className="link" href={SITE_URL}>Exit</a>
        </div>
      </header>
      {msLeft < 60000 && msLeft > 0 && !over && <p className="guest-hint" role="status">One minute left. Try to reach the read-back, where Assisa checks everything with you.</p>}

      <div className="guest-tabs" role="tablist" aria-label="Chat or form">
        <button type="button" role="tab" aria-selected={tab === 'chat'} className={tab === 'chat' ? 'is-on' : ''} onClick={() => setTab('chat')}>Chat</button>
        <button type="button" role="tab" aria-selected={tab === 'form'} className={tab === 'form' ? 'is-on' : ''} onClick={() => setTab('form')}>
          The bank’s form {filled > 0 && <span className="gt-badge">{filled}</span>}
        </button>
      </div>

      <div className={`guest-body show-${tab}`}>
        <div className={`guest-chat${scenario ? ' has-role' : ''}`}>
          {scenario && (
            <details className="guest-role" open>
              <summary><b>Your situation</b> <span className="muted">· {scenario.title}</span></summary>
              <p>{scenario.story}</p>
              <p className="gr-try"><span className="muted">Try saying:</span> “{scenario.tryLine}”</p>
              <dl className="gr-details">
                {scenario.details.map((d) => (
                  <div key={d.label}><dt>{d.label}</dt><dd>{d.value}</dd></div>
                ))}
              </dl>
            </details>
          )}
          <ChatPanel request={request} locked={over} />
          {over && (
            <div className="guest-end" ref={endRef} role="region" aria-labelledby="guest-end-title">
              <GuestAvatar size={52} />
              <h2 id="guest-end-title">That’s a taste of Assisa.</h2>
              <p>
                {finished
                  ? 'You’ve seen the whole journey: you explained in your own words, Assisa filled the bank’s form, read it back, and you confirmed it.'
                  : 'Your demo time is up. You’ve seen how Assisa listens, fills the form and checks it with you.'}
              </p>
              <p className="ge-ask">Want to try it with your own forms, staff and customers?</p>
              <div className="guest-end-actions">
                <button type="button" className="primary" onClick={() => setStage('onboarding')}>Plan a trial →</button>
                <a className="link" href={SITE_URL}>Back to the site</a>
              </div>
            </div>
          )}
        </div>
        <aside className="guest-form" aria-label="The bank’s form, filling itself as you talk">
          <p className="guest-form-label"><span className="gf-spark" aria-hidden="true">✦</span> Watch the bank’s form fill itself as you talk</p>
          <ComplaintForm request={request} mode="live" />
        </aside>
      </div>
    </div>
  )
}

/** The first screen: what happens, and a situation to play (with made-up details). */
function Welcome({ onStart }: { onStart: (scenario: Scenario | null) => void }) {
  return (
    <div className="guest guest-center">
      <div className="welcome">
        <GuestAvatar size={68} />
        <p className="guest-pill">Guest demo · {GUEST_LIMITS.minutes} minutes</p>
        <h1>Talk to Assisa like a bank customer.</h1>
        <p className="welcome-lede">Explain a problem in your own words, by voice or by typing. Assisa fills in the bank’s complaint form for you, then checks it with you.</p>

        <ol className="welcome-steps">
          <li><b>1</b><span><strong>You explain</strong> what happened, the way you’d tell a person.</span></li>
          <li><b>2</b><span><strong>Assisa fills the form</strong>, asking only for what’s missing.</span></li>
          <li><b>3</b><span><strong>You check it</strong>, correct anything, and confirm.</span></li>
        </ol>

        <p className="welcome-pick">Pick a situation to play. We’ll give you made-up details to use.</p>
        <div className="welcome-scenarios">
          {SCENARIOS.map((s) => (
            <button key={s.id} type="button" className="scenario" onClick={() => onStart(s)}>
              <strong>{s.title}</strong>
              <span>{s.story}</span>
              <em>Start →</em>
            </button>
          ))}
        </div>
        <button type="button" className="link welcome-own" onClick={() => onStart(null)}>Or make up your own situation</button>
        <p className="small muted welcome-note">Please don’t use your real name, phone or account number. Nothing you say is kept.</p>
      </div>
    </div>
  )
}

/** After the demo: a short onboarding, to plan a trial with the visitor's institution. */
function OnboardingPage({ stage, scenario, onDone }: { stage: 'onboarding' | 'thanks'; scenario: Scenario | null; onDone: () => void }) {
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
        <div className="onboard onboard-thanks">
          <GuestAvatar size={60} />
          <h1>Thank you, {d.name.split(' ')[0] || 'and welcome'}.</h1>
          <p>We’ll plan a trial around {d.startWith.toLowerCase()} at {d.institution}: one type of request, {d.locations} locations, your own forms and systems. At the end, you decide to continue, change it or stop.</p>
          {!sentOk && <p className="small muted">Prototype site: these details are not sent anywhere yet.</p>}
          <a className="primary ob-back" href={SITE_URL}>Back to the site</a>
        </div>
      </div>
    )
  }

  return (
    <div className="guest guest-center">
      <div className="onboard-wrap">
        <aside className="onboard-next">
          <GuestAvatar size={52} />
          <h2>What happens next</h2>
          <ol>
            <li><b>1</b><span><strong>We get in touch</strong> to agree a time with your team.</span></li>
            <li><b>2</b><span><strong>We map one workflow together</strong> in a 45-minute session: the form, its fields, today’s process.</span></li>
            <li><b>3</b><span><strong>You try it</strong> in 2–3 locations for about 11 weeks, then decide to continue, change it or stop.</span></li>
          </ol>
          {scenario && <p className="small muted">You just tried: {scenario.title.toLowerCase()}.</p>}
        </aside>

        <form className="onboard" onSubmit={submit} noValidate>
          <h1>Plan a trial.</h1>
          <p className="muted">Try Assisa with your own forms, staff and customers, before anything is decided.</p>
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
    </div>
  )
}
