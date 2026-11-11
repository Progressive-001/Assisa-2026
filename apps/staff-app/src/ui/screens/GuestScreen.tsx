import { useCallback, useEffect, useLayoutEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { formOf } from '../../data/forms'
import { createPortal } from 'react-dom'
import ArrowIcon from '../atoms/ArrowIcon'
import { useStore } from '../../app/store'
import { GUEST_LIMITS, setGuestDemo } from '../../features/guest/guest'
import type { DemoFacts } from '../../features/guest/feedback'
import { checkOnboarding, START_WITH, submitOnboarding, type Onboarding } from '../../features/guest/onboarding'
import { LANGUAGES, LANGUAGES_SOON, lineFor, NEEDS_SOON, SCENARIOS, situationsFor, storyFor, titleFor, type Lang, type Scenario } from '../../features/guest/scenarios'
import { opaqueRef } from '../../features/request/fields'
import type { AssistedRequest, CaseFile, Phase } from '../../types'
import { caseSettled, guestSolved, mayInvestigate } from '../../features/case/caseWords'
import { readbackCard } from '../../features/assistant/agent'
import { linesFor } from '../../features/language/lines'
import GuestAvatar from '../atoms/GuestAvatar'
import ThemeToggle from '../atoms/ThemeToggle'
import ChatPanel, { type Outbox } from '../organisms/ChatPanel'
import BankForm from '../organisms/BankForm'
import PrintSheet from '../organisms/PrintSheet'
import ScrollRail from '../atoms/ScrollRail'
import StaffView from '../molecules/StaffView'
import DemoFeedback from '../molecules/DemoFeedback'
import PrivacyNote from '../atoms/PrivacyNote'
import { SITE_URL } from '../../features/guest/site'
import { useScrollLock } from '../../lib/smoothScroll'

// "Try the demo": a guest tries the real Assisa for a few minutes, as a bank customer with a
// complaint, using made-up details. Three quick choices first (language, what for, a situation), then the
// chat with the bank's form beside it, filling in as they answer, then "Get started".

const LIMIT_MS = GUEST_LIMITS.minutes * 60 * 1000

/** The last one is "Solved" when Assisa looks into the complaint after the form ("Done" otherwise). */
const STEPS = ['Say hello', 'Explain', 'Check', 'Done'] as const
/** The same steps, as counted on the server (how many demos reach each; no content). */
const STEP_IDS = ['hello', 'explain', 'check', 'done'] as const

/** Note that this demo reached a step (counts only, for the owner). Never blocks the demo. */
function noteStep(demo: string, step: (typeof STEP_IDS)[number]) {
  void fetch('/api/demo/step', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ demo, step }), keepalive: true }).catch(() => {})
}

/** A random id for one demo (nothing personal), for the step counts. */
const newDemoId = () => (typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : 'demo-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10))

/** A situation's made-up details, and the form field each one answers. */
const DETAIL_FIELD: Record<string, string> = { Name: 'customerName', Phone: 'phone', Account: 'accountNumber', Address: 'address' }
const stepOf = (phase: Phase) =>
  ['greet', 'name', 'identity'].includes(phase) ? 0 : ['readback', 'correct'].includes(phase) ? 2 : ['confirmed', 'closed'].includes(phase) ? 3 : 1

type Stage = 'welcome' | 'try' | 'onboarding' | 'thanks'

export default function GuestScreen() {
  const { requests, identity, say, patch, approveCase } = useStore()
  const request = requests[0]
  const [stage, setStage] = useState<Stage>('welcome')
  const [scenario, setScenario] = useState<Scenario | null>(null)
  const [lang, setLang] = useState<Lang>('english')
  const [tab, setTab] = useState<'chat' | 'form'>('chat')
  // Beside the chat: the bank's form, or what the bank's staff see.
  const [view, setView] = useState<'form' | 'staff'>('form')
  // Tap-to-try: a line from the situation, sent as if typed.
  const [outbox, setOutbox] = useState<Outbox | undefined>()
  const sayForMe = useCallback((text: string) => setOutbox((o) => ({ text, id: (o?.id ?? 0) + 1 })), [])
  const formArea = useRef<HTMLElement>(null)
  const demoId = useRef(newDemoId())
  // Its paid requests carry the same id, so the server can add up what this conversation costs.
  useEffect(() => setGuestDemo(demoId.current), [])
  const counted = useRef(-1)
  const [now, setNow] = useState(() => Date.now())
  const told = useRef(false)
  // The end of the demo: a pop-up, and once closed, a small bar that keeps "Get started" in reach.
  const [endShown, setEndShown] = useState(false)
  const [endClosed, setEndClosed] = useState(false)
  const closeEnd = useCallback(() => setEndClosed(true), [])
  // Feedback: asked in the end pop-up, and open any time from the top bar ("Feedback").
  const [feedbackSent, setFeedbackSent] = useState(false)
  const [asking, setAsking] = useState(false)
  const closeAsking = useCallback(() => setAsking(false), [])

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

  // Confirmed: say once, in their language, that the bank Assisa now checks is a pretend one. Before
  // the screen is drawn, so it comes before her case card (the store starts it in the same moment).
  const language = request?.language
  useLayoutEffect(() => {
    if (phase === 'confirmed' && id && !told.current) {
      told.current = true
      say(id, linesFor(language).demoNotice)
    }
  }, [phase, id, say, language])

  // No staff member in a demo: a refund Assisa prepares is approved after a moment, as "A staff
  // member (demo)", so the guest sees the whole story: found, refund prepared, approved, money back.
  const caseState = request?.caseFile?.state
  useEffect(() => {
    if (caseState !== 'approval' || !id) return
    const t = window.setTimeout(() => void approveCase(id), 2500)
    return () => window.clearTimeout(t)
  }, [caseState, id, approveCase])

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
  // After the form, Assisa looks into the complaint: the demo ends once she has solved it (or handed it on).
  const caseFile = request?.caseFile
  const looksInto = !!caseFile || (!!request && request.phase === 'confirmed' && mayInvestigate(request))
  const solved = looksInto && caseSettled(caseFile)
  const endReady = over && (!finished || !looksInto || solved)

  // Open the pop-up a moment after the end, so the guest first sees (and hears) Assisa's last words.
  useEffect(() => {
    if (!endReady || endShown) return
    const t = window.setTimeout(() => setEndShown(true), !finished ? 400 : looksInto ? 3200 : 1600)
    return () => window.clearTimeout(t)
  }, [endReady, endShown, finished, looksInto])

  // What the guest did, for the pop-up.
  const detailsFilled = request ? Object.entries(request.values).filter(([k, v]) => k !== 'description' && v.value).length : 0
  const lastAt = sent.at(-1)?.at ?? startedAt ?? now
  const taken = startedAt ? Math.min(LIMIT_MS, lastAt - startedAt) : 0
  // What goes with their feedback: how the demo went, in counts (nothing they said).
  const facts: DemoFacts = {
    ended: finished ? 'finished' : msLeft === 0 ? 'time' : messagesLeft === 0 ? 'messages' : 'early',
    details: detailsFilled,
    messages: sent.length,
    seconds: Math.round(taken / 1000),
    situation: (scenario?.title ?? 'Their own situation') + (lang === 'pidgin' ? ' (in Pidgin)' : ''),
  }
  const feedback = <DemoFeedback demo={facts} sent={feedbackSent} onSent={() => setFeedbackSent(true)} />

  // Count how far demos get: each step once per demo, as it's reached.
  const reachedStep = stage === 'try' && request ? stepOf(request.phase) : -1
  useEffect(() => {
    for (let s = counted.current + 1; s <= reachedStep; s++) noteStep(demoId.current, STEP_IDS[s])
    counted.current = Math.max(counted.current, reachedStep)
  }, [reachedStep])

  if (!request) return <div className="guest" />
  if (stage === 'welcome') {
    return (
      <Welcome
        request={request}
        onStart={(s, l) => {
          setScenario(s)
          setLang(l)
          // Chose Pidgin: Assisa talks with them in Pidgin from here on.
          patch(request.id, { language: l === 'pidgin' ? 'pcm' : 'en' })
          setStage('try')
        }}
      />
    )
  }
  if (stage === 'onboarding' || stage === 'thanks') return <OnboardingPage stage={stage} scenario={scenario} onDone={() => setStage('thanks')} />

  // Checked and confirmed: "Solved" is next while Assisa looks into it, and ticked once she has.
  const step = solved ? STEPS.length : stepOf(request.phase)
  const stepLabel = (label: string, i: number) => (i === STEPS.length - 1 && looksInto ? 'Solved' : label)
  const clock = `${Math.floor(msLeft / 60000)}:${String(Math.floor((msLeft % 60000) / 1000)).padStart(2, '0')}`
  const ring = 2 * Math.PI * 15

  return (
    <div className="guest is-playing">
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
              {stepLabel(label, i)}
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
          {!feedbackSent && <button type="button" className="link" onClick={() => setAsking(true)}>Feedback</button>}
          <a className="link" href={SITE_URL}>Exit</a>
          <ThemeToggle />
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
        <div className="guest-chat">
          {/* On a phone, the situation sits above the chat; on a wide screen, beside it (above the form). */}
          {scenario && <Situation scenario={scenario} lang={lang} where="in-chat" request={request} locked={over} onSay={sayForMe} />}
          <ChatPanel request={request} locked={over} outbox={outbox} />
        </div>
        <div className="scroll-wrap guest-form-wrap">
          <aside ref={formArea} className="guest-form" aria-label="The bank’s form, with your answers">
            {scenario && <Situation scenario={scenario} lang={lang} where="in-form" request={request} locked={over} onSay={sayForMe} />}
            <div className="gf-head">
              <p className="guest-form-label">
                <span className="gf-spark" aria-hidden="true">✦</span>
                {view === 'form' ? 'Watch your answers go into the bank’s form' : 'What the bank’s staff see beside the conversation'}
              </p>
              <div className="gf-switch" role="tablist" aria-label="Show">
                <button type="button" role="tab" aria-selected={view === 'form'} className={view === 'form' ? 'is-on' : ''} onClick={() => setView('form')}>The form</button>
                <button type="button" role="tab" aria-selected={view === 'staff'} className={view === 'staff' ? 'is-on' : ''} onClick={() => setView('staff')}>What staff see</button>
              </div>
            </div>
            {view === 'form' ? <BankForm request={request} mode="live" /> : <StaffView request={request} />}
          </aside>
          <ScrollRail target={formArea} />
        </div>
      </div>
      {/* What "Save as PDF" prints: the filled form, attached straight to <body>. */}
      {over && createPortal(<div className="print-root"><PrintSheet request={request} /></div>, document.body)}

      {endShown && !endClosed && (
        <DemoComplete
          request={request}
          finished={finished}
          caseFile={looksInto ? caseFile : undefined}
          details={detailsFilled}
          messages={sent.length}
          taken={taken}
          feedback={feedback}
          feedbackSent={feedbackSent}
          onStart={() => setStage('onboarding')}
          onClose={closeEnd}
        />
      )}
      {asking && !(endShown && !endClosed) && <FeedbackDialog sent={feedbackSent} onClose={closeAsking}>{feedback}</FeedbackDialog>}
      {endShown && endClosed && (
        <div className="guest-endbar" role="region" aria-label="Demo finished">
          <span><span className="ge-tick" aria-hidden="true">✓</span> Demo finished</span>
          {!feedbackSent && <button type="button" className="link" onClick={() => setAsking(true)}>Give feedback</button>}
          <button type="button" className="primary" onClick={() => setStage('onboarding')}>Get started <ArrowIcon /></button>
        </div>
      )}
    </div>
  )
}

/**
 * The guest's made-up situation: what happened, what to try saying, and the details to use.
 * Tap-to-try: when Assisa is ready for it, the try-saying line, or the detail she has just asked
 * for, becomes a button that sends it for the guest (as if typed; it counts as a message).
 */
function Situation({ scenario, lang, where, request, locked, onSay }: {
  scenario: Scenario; lang: Lang; where: 'in-chat' | 'in-form'; request: AssistedRequest; locked: boolean; onSay: (text: string) => void
}) {
  const busy = locked || !!request.pending
  const line = lineFor(scenario, lang)
  const storyNow = !busy && request.phase === 'story'
  const askedKey = request.phase === 'name' ? 'customerName' : request.phase === 'ask' && request.asking?.mode === 'ask' ? request.asking.key : undefined
  return (
    // On a phone, the story and "try saying" fold away once the story has been told (the chat
    // needs the room); the details stay, for answering Assisa's questions.
    <details className={'guest-role ' + where + (['greet', 'name', 'story'].includes(request.phase) ? '' : ' is-later')} open>
      <summary><b>Your situation</b> <span className="muted">· {titleFor(scenario, lang)}</span>{lang === 'pidgin' && <span className="gr-tag">In Pidgin</span>}</summary>
      <p>{storyFor(scenario, lang)}</p>
      {storyNow ? (
        <button type="button" className="gr-try gr-try-btn" onClick={() => onSay(line)}>
          <span className="gr-try-k">Tap to say</span> “{line}”
        </button>
      ) : (
        <p className="gr-try"><span className="muted">Try saying:</span> “{line}”</p>
      )}
      <dl className="gr-details">
        {scenario.details.map((d) => {
          const asked = !busy && askedKey !== undefined && DETAIL_FIELD[d.label] === askedKey
          return (
            <div key={d.label} className={asked ? 'is-asked' : undefined}>
              <dt>{d.label}{asked && <span className="gr-asked"> · Assisa is asking</span>}</dt>
              <dd>
                {asked ? (
                  <button type="button" className="gr-use" onClick={() => onSay(d.label === 'Name' ? 'My name is ' + d.value : d.value)}>
                    {d.value} <span aria-hidden="true">· tap to answer</span>
                  </button>
                ) : d.value}
              </dd>
            </div>
          )
        })}
      </dl>
      <p className="gr-tip">Tip: try it with the TV on or people talking nearby. Assisa keeps to your voice.</p>
    </details>
  )
}

const mmss = (ms: number) => `${Math.floor(ms / 60000)}:${String(Math.floor((ms % 60000) / 1000)).padStart(2, '0')}`

/** The end of the demo: what the guest just did, what Assisa made of their words, and one clear next step. */
/**
 * The end of the demo, in two short steps: first a few quick questions (while it's fresh; easy to
 * skip, and skipped if they already gave feedback), then the result and one clear next step.
 */
function DemoComplete({ request, finished, caseFile, details, messages, taken, feedback, feedbackSent, onStart, onClose }: {
  request: AssistedRequest; finished: boolean; caseFile?: CaseFile; details: number; messages: number; taken: number; feedback: ReactNode; feedbackSent: boolean; onStart: () => void; onClose: () => void
}) {
  useScrollLock()
  const [sentBefore] = useState(feedbackSent)
  // Assisa looked into it after the form: what she did, in one line.
  const solved = caseFile ? guestSolved(caseFile) : undefined
  const [skipped, setSkipped] = useState(false)
  // Sending the feedback moves straight on to the result.
  const showResult = skipped || feedbackSent
  const closeRef = useRef<HTMLButtonElement>(null)
  // What Assisa took from the guest's own words (private details masked, as in the read-back).
  const words = readbackCard(request.values, formOf(request)).filter((row) => row.display && request.values[row.key]?.source !== 'staff').slice(0, 8)
  const startRef = useRef<HTMLButtonElement>(null)
  // Focus the close button on the questions, and the main button on the result.
  useEffect(() => (showResult ? startRef : closeRef).current?.focus({ preventScroll: true }), [showResult])
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  if (!showResult) {
    return (
      <div className="ge-overlay" onClick={(e) => e.target === e.currentTarget && onClose()}>
        <div className="ge-card ge-askcard" role="dialog" aria-modal="true" aria-labelledby="ge-title">
          <button ref={closeRef} type="button" className="fb-close" onClick={onClose} aria-label="Close">×</button>
          <p className="ge-step">Step 1 of 2</p>
          <p className="guest-pill">{finished ? 'Demo complete' : 'Time’s up'}</p>
          <h2 id="ge-title">{caseFile?.state === 'done' ? 'Solved! One quick question first.' : finished ? 'Done! One quick question first.' : 'Time’s up. One quick question first.'}</h2>
          <p className="ge-lede">It helps us make Assisa better. Your result is next.</p>
          {feedback}
          <button type="button" className="link ge-skip" onClick={() => setSkipped(true)}>Skip to your result <ArrowIcon /></button>
        </div>
      </div>
    )
  }

  return (
    <div className="ge-overlay" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="ge-card" role="dialog" aria-modal="true" aria-labelledby="ge-title">
        {!sentBefore && <p className="ge-step">Step 2 of 2</p>}
        <div className="ge-badge-row">
          <span className="ge-avatar">
            <GuestAvatar size={64} />
            <span className={`ge-check${finished ? '' : ' is-time'}`} aria-hidden="true">
              {finished ? (
                <svg viewBox="0 0 24 24"><path d="M6 12.5 10.2 16.5 18 8.5" /></svg>
              ) : '⏱'}
            </span>
          </span>
        </div>
        <p className="guest-pill">{finished ? 'Demo complete' : 'Time’s up'}</p>
        <h2 id="ge-title">{solved ? solved.title : finished ? 'Your complaint is on the bank’s form.' : 'That’s a taste of Assisa.'}</h2>
        <p className="ge-lede">
          {solved
            ? `You explained it in your own words. Assisa filled the form and checked it with you, then looked into it in the bank’s systems, like a customer care representative. ${solved.line}`
            : finished
            ? 'You explained it in your own words. Assisa filled the form, checked it with you, and you confirmed it.'
            : 'You’ve seen how Assisa listens, fills the bank’s form and checks it with you.'}
        </p>
        {caseFile?.ticket && (
          <p className="ge-ticket">
            <span>Your ticket</span>
            <b>{caseFile.ticket}</b>
            <small>From a pretend bank, with made-up accounts</small>
          </p>
        )}

        <dl className="ge-stats">
          <div><dt>Details filled</dt><dd>{details}</dd></div>
          <div><dt>Messages</dt><dd>{messages}</dd></div>
          <div><dt>Time</dt><dd>{mmss(taken)}</dd></div>
        </dl>

        {feedbackSent && !sentBefore && <p className="ge-thanks" role="status"><span aria-hidden="true">✓</span> Thanks for your feedback.</p>}

        {words.length > 0 && (
          <div className="ge-words">
            <p className="ge-words-k">From your own words, Assisa filled in</p>
            <dl>
              {words.map((row) => <div key={row.key}><dt>{row.label}</dt><dd>{row.display}</dd></div>)}
            </dl>
          </div>
        )}

        <p className="ge-ask">Now picture it at your counters, with your own forms, staff and customers.</p>
        <button ref={startRef} type="button" className="primary ge-start" onClick={onStart}>Get started with Assisa <ArrowIcon /></button>
        <div className="ge-more">
          <button type="button" className="link" onClick={() => window.print()}>Save the form as PDF</button>
          <span aria-hidden="true">·</span>
          <button type="button" className="link" onClick={onClose}>See the filled form</button>
          {!feedbackSent && (
            <>
              <span aria-hidden="true">·</span>
              <button type="button" className="link" onClick={() => setSkipped(false)}>Give feedback</button>
            </>
          )}
          <span aria-hidden="true">·</span>
          <a className="link" href={SITE_URL}>Back to the site</a>
        </div>
      </div>
    </div>
  )
}

/** Feedback on its own, from the top bar or the end bar: a small pop-up with the questions. */
function FeedbackDialog({ children, sent, onClose }: { children: ReactNode; sent: boolean; onClose: () => void }) {
  useScrollLock()
  const closeRef = useRef<HTMLButtonElement>(null)
  useEffect(() => closeRef.current?.focus({ preventScroll: true }), [])
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  return (
    <div className="ge-overlay" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`ge-card fb-dialog${sent ? ' is-sent' : ''}`} role="dialog" aria-modal="true" aria-label="Your feedback">
        <button ref={closeRef} type="button" className="fb-close" onClick={onClose} aria-label="Close">×</button>
        {sent ? (
          // Sent: the thank-you is the whole pop-up, with a way back.
          <div className="fb-done" role="status">
            <span className="fb-done-tick" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M6 12.5 10.2 16.5 18 8.5" /></svg></span>
            <h2>Thank you for your feedback.</h2>
            <p>It goes straight to the Assisa team, and helps us decide what to improve next.</p>
            <button type="button" className="primary fb-done-btn" onClick={onClose}>Done</button>
          </div>
        ) : (
          <>
            <h2>How was Assisa for you?</h2>
            {children}
          </>
        )}
      </div>
    </div>
  )
}

/** The three choices before the demo, in order. */
const START_STEPS = ['Language', 'What for', 'Situation'] as const

/**
 * The first screen: three quick choices, one at a time (which language, what for, which situation),
 * so a guest reads one short question at a time. Beside it (on a wide screen), "Your demo" fills in
 * with each pick, and a still picture shows what Assisa does: your words become the bank's form.
 */
function Welcome({ request, onStart }: { request: AssistedRequest; onStart: (scenario: Scenario | null, lang: Lang) => void }) {
  const [lang, setLang] = useState<Lang | null>(null)
  const [formOpen, setFormOpen] = useState(false)
  const closeForm = useCallback(() => setFormOpen(false), [])
  const [need, setNeed] = useState(false) // a complaint: the only thing the demo does for now
  const step = !lang ? 0 : !need ? 1 : 2
  const goTo = (i: number) => {
    if (i < 2) setNeed(false)
    if (i < 1) setLang(null)
  }
  const langLabel = LANGUAGES.find((l) => l.id === lang)?.label
  const picks = [langLabel, need ? 'A complaint' : undefined]
  const sample = SCENARIOS[0]

  return (
    <div className="guest guest-center">
      <ThemeToggle className="guest-theme" />
      <div className="start">
        <aside className="start-side" aria-label="Your demo">
          <div className="ss-who">
            <GuestAvatar size={46} />
            <div>
              <p className="ss-k">Guest demo · {GUEST_LIMITS.minutes} minutes</p>
              <p className="ss-v">You play a bank customer</p>
            </div>
          </div>

          <ol className="ss-plan">
            {START_STEPS.map((label, i) => (
              <li key={label} className={i < step ? 'is-done' : i === step ? 'is-now' : ''}>
                <span className="ss-n">{i < step ? '✓' : i + 1}</span>
                <span className="ss-label">{label}</span>
                {i < step ? (
                  <button type="button" className="ss-pick" onClick={() => goTo(i)} title="Change">{picks[i]} <span>Change</span></button>
                ) : (
                  <span className="ss-wait">{i === step ? 'Now' : ''}</span>
                )}
              </li>
            ))}
          </ol>
        </aside>

        <div className="start-main">
          <div className="start-bar" role="progressbar" aria-label="Steps" aria-valuemin={1} aria-valuemax={3} aria-valuenow={step + 1}>
            <p>Step {step + 1} of 3 · {START_STEPS[step]}</p>
            <span>{START_STEPS.map((label, i) => <i key={label} className={i <= step ? 'is-on' : ''} />)}</span>
          </div>

          <section key={step} className="start-step" aria-live="polite">
            {step === 0 && (
              <>
                <h1>Which language will you speak?</h1>
                <div className="choices">
                  {LANGUAGES.map((l) => (
                    <button key={l.id} type="button" className="choice" onClick={() => setLang(l.id)}>
                      <span className="choice-mark">{l.id === 'english' ? 'EN' : 'PG'}</span>
                      <span className="choice-text"><strong>{l.label}</strong><small>{l.note}</small></span>
                      <ArrowIcon />
                    </button>
                  ))}
                  {LANGUAGES_SOON.map((l) => (
                    <button key={l.label} type="button" className="choice is-soon" disabled>
                      <span className="choice-mark">{l.mark}</span>
                      <span className="choice-text"><strong>{l.label}</strong><small>Not in the demo yet.</small></span>
                      <span className="choice-soon">Coming soon</span>
                    </button>
                  ))}
                </div>
              </>
            )}

            {step === 1 && (
              <>
                <h1>What do you need help with?</h1>
                <div className="choices">
                  <button type="button" className="choice" onClick={() => setNeed(true)}>
                    <span className="choice-mark">
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z" /><path d="M12 8v4M12 15.5v.5" /></svg>
                    </span>
                    <span className="choice-text"><strong>Make a complaint</strong><small>Money taken, a failed transfer, a double charge.</small></span>
                    <ArrowIcon />
                  </button>
                  {NEEDS_SOON.map((n) => (
                    <button key={n.label} type="button" className="choice is-soon" disabled>
                      <span className="choice-mark">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={n.icon} /></svg>
                      </span>
                      <span className="choice-text"><strong>{n.label}</strong><small>{n.note}</small></span>
                      <span className="choice-soon">Coming soon</span>
                    </button>
                  ))}
                </div>
              </>
            )}

            {step === 2 && lang && (
              <>
                <h1>Pick a situation to play.</h1>
                <p className="start-lede">We’ll give you made-up details to use.</p>
                <div className={`choices ${situationsFor(lang).length === 3 ? 'choices-3' : 'choices-2'}`}>
                  {situationsFor(lang).map((s) => (
                    <button key={s.id} type="button" className="choice choice-case" onClick={() => onStart(s, lang)}>
                      <span className="choice-amt">{s.amount}</span>
                      <strong>{titleFor(s, lang)}</strong>
                      <ArrowIcon />
                    </button>
                  ))}
                </div>
                <button type="button" className="choice choice-own" onClick={() => onStart(null, lang)}>
                  <span className="choice-mark">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16v4zM13.5 6.5l4 4" /></svg>
                  </span>
                  <span className="choice-text"><strong>Or make up your own</strong><small>Tell Assisa about any money problem, in your own words.</small></span>
                  <ArrowIcon />
                </button>
              </>
            )}
          </section>

          {step > 0 && (
            <div className="start-picked">
              <button type="button" className="link start-back" onClick={() => goTo(step - 1)}><ArrowIcon /> Back</button>
              <span className="start-chips">
                {picks.slice(0, step).map((p, i) => <button key={i} type="button" className="start-chip" onClick={() => goTo(i)} title="Change">{p}</button>)}
              </span>
            </div>
          )}
          <PrivacyNote className="start-note">Use made-up details only. We don’t save your conversation, but what you say is sent to OpenAI to be understood.</PrivacyNote>
        </div>

        {/* What you'll fill: a picture of Assisa at work, then (once a complaint is picked) the form itself */}
        <aside className="start-form" aria-label="Your form">
          {step < 2 ? (
            <figure className="ss-preview" aria-hidden="true">
              <p className="ss-bubble">“{lineFor(sample, lang ?? 'english')}”</p>
              <svg className="ss-flow" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 4v16M6 14l6 6 6-6" /></svg>
              <div className="ss-form">
                <p className="ss-form-t">Customer complaint form</p>
                <div><span>What happened</span><b>Transfer not received</b><i>Assisa</i></div>
                <div><span>Amount</span><b>{sample.amount}</b><i>Assisa</i></div>
              </div>
              <figcaption>You talk or type. Assisa fills in the bank’s form.</figcaption>
            </figure>
          ) : (
            // A complaint chosen: the bank's own form, blank, as if picked up at the counter.
            <div className="ss-yourform">
              <p className="ss-k">Your form</p>
              <p className="ss-v">Customer complaint form</p>
              <p className="ss-note">The bank’s own form. Assisa fills it in as you talk or type.</p>
              <div className="ss-paper" onClick={() => setFormOpen(true)}>
                <div className="ss-paper-page" inert><BankForm request={request} mode="print" /></div>
                <button type="button" className="ss-paper-open" onClick={() => setFormOpen(true)}>See the whole form</button>
              </div>
            </div>
          )}
        </aside>
      </div>
      {formOpen && <FormDialog request={request} onClose={closeForm} />}
    </div>
  )
}

/** The whole blank form, at full size: what the customer would pick up at the counter. */
function FormDialog({ request, onClose }: { request: AssistedRequest; onClose: () => void }) {
  useScrollLock()
  const closeRef = useRef<HTMLButtonElement>(null)
  useEffect(() => closeRef.current?.focus({ preventScroll: true }), [])
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  return (
    <div className="ge-overlay" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="ge-card form-dialog" role="dialog" aria-modal="true" aria-label="Customer complaint form">
        <button ref={closeRef} type="button" className="fb-close" onClick={onClose} aria-label="Close">×</button>
        <h2>Customer complaint form</h2>
        <p className="muted">This is the form you’ll fill. You don’t write on it yourself: Assisa fills it in as you talk or type, then checks it with you.</p>
        <div className="form-dialog-page"><PrintSheet request={request} /></div>
        <button type="button" className="primary form-dialog-ok" onClick={onClose}>Got it</button>
      </div>
    </div>
  )
}

/** After the demo: a short onboarding, to get the visitor's institution started. */
function OnboardingPage({ stage, scenario, onDone }: { stage: 'onboarding' | 'thanks'; scenario: Scenario | null; onDone: () => void }) {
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
          <a className="primary ob-back" href={SITE_URL}>Back to the site</a>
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
          {scenario && <p className="small muted">You just tried: {scenario.title.toLowerCase()}.</p>}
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
