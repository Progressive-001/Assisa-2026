import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { useStore } from '../../app/store'
import { STAFF, WORKFLOW } from '../../data/workflow'
import { partOfDay } from '../../features/assistant/agent'
import { publishedForms } from '../../features/forms/formsApi'
import { branchStaff, FINISH_CLEAR_S, kioskDesignOf, LANGUAGES_SOON, kioskStarted, STILL_THERE_MS, WIPE_AFTER_S, type KioskStaff } from '../../features/kiosk/kiosk'
import { designs, howOf, RATINGS, stepOf, useVisit, type Design, type DesignPin, type Rating } from '../../features/kiosk/measure'
import { ANYONE_WORDS, COMPLAINT_WORDS } from '../../features/kiosk/spokenChoice'
import { useReadAloud, type ReadScreen } from '../../features/kiosk/useReadAloud'
import { linesFor, type Language } from '../../features/language/lines'
import { fetchMe, signInWithPassword } from '../../features/staff/staffApi'
import { setVoiceSettings } from '../../features/voice/settings'
import { canListen } from '../../features/voice/useVoice'
import type { AssistedRequest, Workflow } from '../../types'
import BankForm from '../organisms/BankForm'
import ChatPanel from '../organisms/ChatPanel'
import KioskDesignPick from '../molecules/KioskDesignPick'
import KioskRating from '../molecules/KioskRating'
import KioskSound from '../molecules/KioskSound'
import KioskB from './KioskB'
import LoginScreen from './LoginScreen'
import { useScrollLock } from '../../lib/smoothScroll'

// The branch kiosk (Design A, step by step): a tablet on the wall of the banking hall. A staff member
// signs in and starts it; then each customer taps "Start in English" or "Start in Pidgin" on the
// welcome → chooses the form (skipped when there is only one) → sees the real form while Assisa
// explains it → the conversation with Assisa, the form filling in beside it, speaking from the start
// with typing always there → who is attending to them (skipped when only one staff member is on
// duty) → their reference, and the tablet is wiped for the next customer. After the first tap, Assisa
// reads every screen aloud, and the customer can say their choice instead of tapping it. If they walk
// away, their form is hidden at once, then wiped.

type Step = 'welcome' | 'form' | 'preview' | 'chat' | 'staff' | 'finish'
/** The preview belongs to choosing the form (the same step in the progress bar). */
const stepIndex = (steps: Step[], step: Step) => steps.indexOf(step === 'preview' ? 'form' : step)

/** A blank form to show before the customer starts: the bank's real form, nothing filled in. */
const blankOf = (form: Workflow): AssistedRequest => ({
  id: 'preview',
  workflowId: form.id,
  branch: '',
  staffName: '',
  createdAt: 0,
  status: 'draft',
  phase: 'greet',
  asking: null,
  chat: [],
  notice: null,
  identity: { state: 'not-checked' },
  narrative: '',
  quarantined: 0,
  values: {},
  version: 0,
  confirmedVersion: null,
  handoff: 'sandbox',
  idempotencyKey: 'preview',
  audit: [],
})

const LANGS: { id: Language; native: string }[] = [
  { id: 'en', native: 'English' },
  { id: 'pcm', native: 'Pidgin' },
]
/** On the welcome, quietly: the languages still to come. */
const SOON = LANGUAGES_SOON.join(' · ')

const initials = (name: string) =>
  name
    .replace(/^(mr|mrs|ms|miss|dr)\.?\s+/i, '')
    .split(/[\s.]+/)
    .filter(Boolean)
    .map((w) => w[0].toUpperCase())
    .slice(0, 2)
    .join('')

const Icon = {
  complaint: <path fill="currentColor" d="M4 4h16v12H7l-3 3V4Zm7 3v4h2V7h-2Zm0 6v2h2v-2h-2Z" />,
  form: <path fill="currentColor" d="M6 2h9l5 5v15H6V2Zm8 1.5V8h4.5L14 3.5ZM8 11v2h8v-2H8Zm0 4v2h8v-2H8Z" />,
  mic: <path fill="currentColor" d="M12 15a3 3 0 0 0 3-3V6a3 3 0 1 0-6 0v6a3 3 0 0 0 3 3Zm5-3a5 5 0 0 1-10 0H5a7 7 0 0 0 6 6.92V21h2v-2.08A7 7 0 0 0 19 12h-2Z" />,
  speaker: <path fill="currentColor" d="M3 9v6h4l5 5V4L7 9H3Zm13.5 3a4.5 4.5 0 0 0-2.5-4v8a4.5 4.5 0 0 0 2.5-4ZM14 3.2v2.1a7 7 0 0 1 0 13.4v2.1a9 9 0 0 0 0-17.6Z" />,
  arrow: <path fill="currentColor" d="M13.2 5.3 11.8 6.7 16.1 11H4v2h12.1l-4.3 4.3 1.4 1.4L20 12l-6.8-6.7Z" />,
}
const Svg = ({ children }: { children: ReactNode }) => <svg viewBox="0 0 24 24" aria-hidden="true">{children}</svg>

export default function KioskScreen() {
  const { session, signIn } = useStore()
  // …/kiosk/a or …/kiosk/b: that design only, started straight away (for trying them out).
  const [only] = useState(() => kioskDesignOf())
  // A kiosk started before on this tablet goes straight back to the welcome after a reload.
  const [started, setStartedState] = useState(() => !!only || kioskStarted.get())
  const setStarted = (on: boolean) => {
    kioskStarted.set(on)
    setStartedState(on)
  }
  // Two designs tried side by side: each new customer gets the other one from the last customer's
  // (A, B, A, B…), unless staff pin one for this session (features/kiosk/measure.ts).
  const [pin, setPin] = useState<DesignPin>(only ?? 'alternate')
  const [design, setDesign] = useState<Design>(() => only ?? designs.next('alternate'))
  // On a server with no staff accounts (a laptop, the demo), …/kiosk/a and /b sign in as the demo
  // staff member at Yaba Branch by themselves. With staff accounts, a staff member still signs in.
  useEffect(() => {
    if (!only || session) return
    void fetchMe().then((me) => {
      if (me.mode === 'demo') signIn(STAFF.find((s) => s.branch === 'Yaba Branch') ?? STAFF[0])
    })
  }, [only, session, signIn])
  // Each customer gets a fresh screen (nothing of the last one carries over), and the last one's
  // "Cleared" in their language. The sound is on again for them, whatever the last one chose.
  const [customer, setCustomer] = useState(0)
  const [cleared, setCleared] = useState<Language>()
  const next = useCallback(
    (last: Language) => {
      setDesign(designs.next(pin))
      setCustomer((n) => n + 1)
      setCleared(last)
      setVoiceSettings({ sound: true })
    },
    [pin],
  )
  useEffect(() => {
    if (!cleared) return
    const t = window.setTimeout(() => setCleared(undefined), 2600)
    return () => window.clearTimeout(t)
  }, [cleared, customer])
  if (!session) return <LoginScreen />
  if (!started) {
    return (
      <KioskSetup
        pin={pin}
        onPin={setPin}
        onStart={() => {
          setDesign(designs.next(pin))
          setStarted(true)
        }}
      />
    )
  }
  const Screen = design === 'B' ? KioskB : Kiosk
  return (
    <>
      <Screen key={customer} onLeave={() => setStarted(false)} onNext={next} />
      {cleared && <p className="kiosk-toast kiosk-cleared" role="status">{linesFor(cleared).kioskCleared}</p>}
    </>
  )
}

/** Signed in on the tablet: start the kiosk for this branch. */
function KioskSetup({ pin, onPin, onStart }: { pin: DesignPin; onPin: (pin: DesignPin) => void; onStart: () => void }) {
  const { session, signOut } = useStore()
  return (
    <main className="kiosk-setup">
      <div className="ks-card">
        <span className="ks-mark" aria-hidden="true">A</span>
        <h1>Start the kiosk for {session?.branch}</h1>
        <p>This tablet becomes the branch kiosk. Customers fill their forms here with Assisa on their own, and each form is cleared from the tablet as soon as they finish.</p>
        <ul>
          <li>Customers choose from the staff on duty today (signed in, and not on a break). Finished forms go to that staff member, marked “Waiting for ID check”.</li>
          <li>To leave the kiosk, a staff member enters their password (the small “Staff” button at the top).</li>
          <li>The kiosk stays signed in for up to a working day, then asks a staff member to sign in again.</li>
        </ul>
        <KioskDesignPick pin={pin} onPin={onPin} />
        <div className="ks-actions">
          <button type="button" className="primary" onClick={onStart}>Start the kiosk</button>
          <button type="button" className="secondary" onClick={() => signOut()}>Sign out</button>
        </div>
      </div>
    </main>
  )
}

/** What Assisa is doing on a screen, in words and colour, under its choices. */
function KioskEar({ lang, speaking, listening, hearing }: { lang: Language; speaking: boolean; listening: boolean; hearing: boolean }) {
  const T = linesFor(lang)
  const state = speaking ? 'speaking' : listening ? (hearing ? 'hearing' : 'listening') : 'idle'
  const words = { speaking: T.liveSpeaking, listening: T.kioskListening, hearing: T.liveHearing, idle: '' }[state]
  return (
    <p className={`kiosk-ear is-${state}`} aria-live="polite">
      {state !== 'idle' && (
        <>
          <span className="ke-glyph">
            <Svg>{state === 'speaking' ? Icon.speaker : Icon.mic}</Svg>
          </span>
          {words}
        </>
      )}
    </p>
  )
}

function Kiosk({ onLeave, onNext }: { onLeave: () => void; onNext: (lang: Language) => void }) {
  const { session, forms, requests, startKiosk, wipe, patch } = useStore()
  const [step, setStep] = useState<Step>('welcome')
  const [lang, setLang] = useState<Language>('en')
  const [staffList, setStaffList] = useState<KioskStaff[]>([])
  const [form, setForm] = useState<Workflow | undefined>()
  const [id, setId] = useState<string | undefined>()
  const [away, setAway] = useState(false)
  const [toast, setToast] = useState(false)
  const [leaving, setLeaving] = useState(false)
  // The preview: Assisa has explained the form (aloud, or the sound is off), so it starts.
  const [explained, setExplained] = useState<'spoke' | 'silent'>()
  // Assisa says who she is once, on the first screen she reads.
  const [greeted, setGreeted] = useState(false)
  // On a phone the conversation and the form take turns (a wide screen shows both).
  const [tab, setTab] = useState<'chat' | 'form'>('chat')
  const T = linesFor(lang)
  const request = requests.find((r) => r.id === id)
  const choices = [WORKFLOW, ...publishedForms(forms)]
  // Who is attending to them is asked only when more than one staff member is on duty.
  const askStaff = staffList.length > 1
  const steps: Step[] = ['form', 'chat', ...(askStaff ? (['staff'] as const) : []), 'finish']
  const measure = useVisit('A', stepOf(step, request), { lang, how: howOf(request) })

  // Who is on duty now: read again for each customer (on the welcome, where they choose their
  // language), and again when they're asked who is attending to them.
  useEffect(() => {
    if (session && (step === 'welcome' || step === 'staff')) void branchStaff(session).then(setStaffList)
  }, [session, step])

  /** Back to the welcome, with nothing of this customer left on the screen. */
  const cleanSlate = useCallback(
    (wipedId?: string) => {
      if (wipedId) wipe(wipedId)
      onNext(lang)
      setId(undefined)
      setForm(undefined)
      setLang('en')
      setTab('chat')
      setAway(false)
      setStep('welcome')
      setToast(true)
      window.setTimeout(() => setToast(false), 2600)
    },
    [wipe, onNext, lang],
  )

  // Walking away: no touch, typing or conversation for a while → hide the form at once and ask.
  const lastActive = useRef(0)
  const touch = () => {
    lastActive.current = Date.now()
  }
  const chatLength = request ? request.chat.length + (request.pending ? 1 : 0) : 0
  useEffect(touch, [chatLength, step])
  useEffect(() => {
    if (step === 'welcome' || step === 'finish' || away) return
    const timer = window.setInterval(() => {
      if (Date.now() - lastActive.current > STILL_THERE_MS) setAway(true)
    }, 1000)
    return () => window.clearInterval(timer)
  }, [step, away])

  /** One tap on the welcome: the language, and straight on (to the form when there is only one). */
  const start = (l: Language) => {
    setLang(l)
    if (choices.length === 1) choose(choices[0])
    else setStep('form')
  }
  const choose = (f: Workflow) => {
    // From the form's screen, she has already said who she is.
    setGreeted(step === 'form')
    setForm(f)
    setExplained(undefined)
    setStep('preview')
  }
  /** The conversation: speaking from the start (typing is always there), or typing if the tablet
   *  can't listen. With one staff member on duty, the form goes to them. */
  const begin = useCallback(
    (f: Workflow) => {
      const only = staffList.length === 1 ? staffList[0].name : undefined
      const made = startKiosk({ formId: f.id, language: lang, choice: canListen ? 'voice-or-text' : 'text-touch', staff: only, met: true })
      if (!made) return
      setId(made)
      setStep('chat')
    },
    [staffList, startKiosk, lang],
  )
  // The preview shows while Assisa explains the form, then the conversation starts by itself.
  useEffect(() => {
    if (step !== 'preview' || !explained || !form) return
    const t = window.setTimeout(() => begin(form), explained === 'spoke' ? 700 : 4500)
    return () => window.clearTimeout(t)
  }, [step, explained, form, begin])

  // Confirmed: Assisa thanks them, then who is attending to them, then the reference.
  const confirmed = request?.phase === 'confirmed'
  // A complaint Assisa looks into: she finishes (a few seconds) before the screen moves on, so the
  // ticket is ready to show. Never more than half a minute.
  const checking = request?.caseFile?.state === 'checking'
  useEffect(() => {
    if (step !== 'chat' || !confirmed || !id) return
    const t = window.setTimeout(() => {
      if (askStaff) return setStep('staff')
      // One staff member on duty (known only now): the form goes to them.
      if (staffList.length === 1 && !request?.assignedTo) patch(id, { assignedTo: staffList[0].name }, { actor: 'Kiosk', action: 'Sent to the staff member on duty', detail: staffList[0].name })
      setStep('finish')
    }, checking ? 30000 : 6000)
    return () => window.clearTimeout(t)
  }, [step, confirmed, id, askStaff, staffList, request?.assignedTo, patch, checking])
  /** Who is attending to them: the form goes to that staff member's queue (or to anyone). */
  const attend = (name?: string) => {
    if (id && name) patch(id, { assignedTo: name }, { actor: 'Kiosk', action: 'Chose who is attending', detail: name })
    setStep('finish')
  }

  // Assisa reads each screen aloud (never the welcome), and listens for a choice said aloud.
  const hello = `${T.kioskGood({ partOfDay: partOfDay() })} ${T.kioskIAm}`
  const sayIt = canListen ? T.kioskSayIt : ''
  const formChoices = choices.map((f) => ({ label: f.name, words: f.id === WORKFLOW.id ? COMPLAINT_WORDS : [] }))
  const staffChoices = [...staffList.map((s) => ({ label: s.name })), { label: T.kioskAnyoneTitle, words: ANYONE_WORDS }]
  const assigned = request?.assignedTo
  const screens: Partial<Record<Step | 'away', ReadScreen>> = {
    form: { key: 'form', lang, say: [greeted ? '' : hello, T.kioskForm], choices: formChoices, after: [T.kioskFormSub, sayIt], onPick: (i) => choose(choices[i]) },
    preview: form && { key: `preview-${form.id}`, lang, say: [greeted ? '' : hello, T.kioskPreview, form.name, T.kioskPreviewSaid], onDone: (spoke) => setExplained(spoke ? 'spoke' : 'silent') },
    staff: { key: 'staff', lang, say: [T.kioskStaff], choices: staffChoices, after: [T.kioskStaffSub, sayIt], onPick: (i) => attend(staffList[i]?.name) },
    finish: { key: 'finish', lang, say: [request?.caseFile ? (assigned ? T.kioskCaseSaid({ staff: assigned }) : T.kioskCaseSaidDesk) : assigned ? T.kioskRefSaid({ staff: assigned }) : T.kioskRefSaidDesk, T.kioskEasy], choices: RATINGS.map((r) => ({ label: { easy: T.kioskEasyYes, okay: T.kioskEasyOkay, hard: T.kioskEasyHard }[r] })) },
    away: { key: 'away', lang, say: [T.kioskAway, T.kioskAwaySub] },
  }
  const reader = useReadAloud(screens[away ? 'away' : step] ?? { lang, say: [] })

  const index = stepIndex(steps, step)
  const back = (to: Step) => (
    <button type="button" className="kiosk-back" onClick={() => setStep(to)}>
      ← {T.kioskBack}
    </button>
  )
  const ear = <KioskEar lang={lang} speaking={reader.speaking} listening={reader.listening} hearing={reader.hearing} />

  return (
    <div className="kiosk" onPointerDown={touch} onKeyDown={touch}>
      <header className="kiosk-bar">
        <span className="kiosk-mark" aria-hidden="true">A</span>
        <span className="kiosk-bank">
          <b>{session?.branch}</b>
          <small>Assisa</small>
        </span>
        {step !== 'welcome' && <span className="kiosk-lang">{LANGS.find((l) => l.id === lang)?.native}</span>}
        {step !== 'welcome' && (
          <span className="kiosk-steps" aria-hidden="true">
            {steps.map((s, i) => (
              <i key={s} className={i < index ? 'is-done' : i === index ? 'is-now' : ''} />
            ))}
          </span>
        )}
        {step !== 'welcome' && <KioskSound lang={lang} />}
        <button type="button" className="kiosk-staff" onClick={() => setLeaving(true)}>Staff</button>
      </header>

      <main className="kiosk-view">
        {step === 'welcome' && <Welcome onStart={start} />}

        {step === 'form' && (
          <section className="kiosk-pane">
            <p className="kiosk-hello">{hello}</p>
            <h1>{T.kioskForm}</h1>
            <p className="kiosk-sub">{T.kioskFormSub}</p>
            <div className="kiosk-cards" role="group" aria-label={T.kioskForm}>
              {choices.map((f, i) => (
                <button
                  key={f.id}
                  type="button"
                  className={`kiosk-card${reader.lit === i ? ' is-said' : ''}`}
                  onClick={() => {
                    reader.quiet()
                    choose(f)
                  }}
                >
                  <span className="kc-glyph"><Svg>{f.id === WORKFLOW.id ? Icon.complaint : Icon.form}</Svg></span>
                  <b>{f.name}</b>
                </button>
              ))}
            </div>
            {ear}
            {back('welcome')}
          </section>
        )}

        {step === 'preview' && form && (
          <section className="kiosk-preview">
            <div className="kp-text">
              <span className="kc-glyph"><Svg>{form.id === WORKFLOW.id ? Icon.complaint : Icon.form}</Svg></span>
              <h1>{T.kioskPreview}</h1>
              <p className="kp-name">{form.name}</p>
              <p className="kiosk-sub">{T.kioskPreviewSub}</p>
              {/* No tap needed: it starts once Assisa has explained it (a short wait with the sound off). */}
              <div className={`kp-going${explained === 'silent' ? ' is-filling' : ''}`} role="status">
                <span className="kp-bar" aria-hidden="true">
                  <i />
                </span>
                {T.kioskStarting}
              </div>
              {choices.length > 1 && (
                <div className="kp-actions">
                  <button
                    type="button"
                    className="kiosk-back-inline"
                    onClick={() => {
                      reader.quiet()
                      setExplained(undefined)
                      setGreeted(true)
                      setStep('form')
                    }}
                  >
                    {T.kioskChooseAnother}
                  </button>
                </div>
              )}
            </div>
            {/* The area scrolls; only the form inside can't be touched (it's a picture of the form here). */}
            <div className="kp-paper" tabIndex={0} aria-label={form.name}>
              <div inert>
                <BankForm request={blankOf(form)} mode="live" />
              </div>
            </div>
          </section>
        )}

        {step === 'chat' && request && !away && (
          <section className={`kiosk-chat show-${tab}`}>
            <div className="kiosk-tabs" role="tablist" aria-label={`${T.kioskChatTab} / ${T.kioskFormTab}`}>
              <button type="button" role="tab" aria-selected={tab === 'chat'} className={tab === 'chat' ? 'is-on' : ''} onClick={() => setTab('chat')}>{T.kioskChatTab}</button>
              <button type="button" role="tab" aria-selected={tab === 'form'} className={tab === 'form' ? 'is-on' : ''} onClick={() => setTab('form')}>{T.kioskFormTab}</button>
            </div>
            <div className="kiosk-convo">
              <ChatPanel request={request} />
            </div>
            {/* The real form, filling in as the customer answers: theirs to watch, cleared when they finish. */}
            <aside className="kiosk-side">
              <div className="ks-head">
                <span className="kc-glyph"><Svg>{form?.id === WORKFLOW.id ? Icon.complaint : Icon.form}</Svg></span>
                <span>
                  <span className="ks-label">{T.kioskFormTab}</span>
                  <b>{form?.name}</b>
                </span>
                <p className="ks-private">{T.kioskPrivate}</p>
              </div>
              <div className="ks-paper">
                <BankForm request={request} mode="live" />
              </div>
            </aside>
          </section>
        )}

        {step === 'staff' && request && !away && (
          <section className="kiosk-pane">
            <p className="kiosk-hello">{T.kioskReady}</p>
            <h1>{T.kioskStaff}</h1>
            <p className="kiosk-sub">{T.kioskStaffSub}</p>
            <div className="kiosk-cards" role="group" aria-label={T.kioskStaff}>
              {staffList.map((s, i) => (
                <button
                  key={s.name}
                  type="button"
                  className={`kiosk-card${reader.lit === i ? ' is-said' : ''}`}
                  onClick={() => {
                    reader.quiet()
                    attend(s.name)
                  }}
                >
                  <span className="kc-initials">{initials(s.name)}</span>
                  <b>{s.name}</b>
                </button>
              ))}
              <button
                type="button"
                className={`kiosk-card${reader.lit === staffList.length ? ' is-said' : ''}`}
                onClick={() => {
                  reader.quiet()
                  attend()
                }}
              >
                <span className="kc-initials is-any" aria-hidden="true">★</span>
                <b>{T.kioskAnyoneTitle}</b>
                <small>{T.kioskAnyoneSub}</small>
              </button>
            </div>
            {ear}
          </section>
        )}

        {step === 'finish' && request && (
          <Finish reference={request.caseFile?.ticket ?? request.id} ticket={!!request.caseFile?.ticket} staff={assigned} lang={lang} lit={reader.lit} onDone={() => cleanSlate(request.id)} onRate={measure.rate} />
        )}

        {away && (
          <StillThere
            lang={lang}
            onStay={() => setAway(false)}
            onWipe={() => {
              measure.end('away')
              cleanSlate(id)
            }}
          />
        )}
        {toast && <p className="kiosk-toast" role="status">{T.kioskCleared}</p>}
      </main>

      {leaving && (
        <LeaveKiosk
          onCancel={() => setLeaving(false)}
          onLeave={() => {
            if (id) wipe(id)
            onLeave()
          }}
        />
      )}
    </div>
  )
}

/** While nobody is using it: an invitation from across the hall, in English and Pidgin by turns, and
 *  one tap to start, each button in its own language. Assisa says nothing here (a busy hall). */
function Welcome({ onStart }: { onStart: (lang: Language) => void }) {
  const [turn, setTurn] = useState(0)
  useEffect(() => {
    const t = window.setInterval(() => setTurn((n) => n + 1), 4000)
    return () => window.clearInterval(t)
  }, [])
  const shown: Language = turn % 2 ? 'pcm' : 'en'
  const T = linesFor(shown)
  return (
    <section className="kiosk-welcome">
      <span className="kw-lang">{LANGS.find((l) => l.id === shown)?.native}</span>
      <h1 key={turn} className="kw-big">{T.kioskWelcome}</h1>
      <div className="kw-starts">
        {LANGS.map((l) => (
          <button key={l.id} type="button" lang={l.id} className={`kw-start${l.id === shown ? ' is-shown' : ''}`} onClick={() => onStart(l.id)}>
            <span className="kw-start-lang">{l.native}</span>
            <b>{linesFor(l.id).kioskStartIn}</b>
            <span className="kw-start-go">
              <Svg>{Icon.arrow}</Svg>
            </span>
          </button>
        ))}
      </div>
      <p className="kw-soon">
        {SOON}
        <span>{T.kioskSoon}</span>
      </p>
      <span className="kw-promise">
        <span>{T.kioskPromiseTalk}</span>
        <span>{T.kioskPromiseLanguage}</span>
        <span>{T.kioskPromiseCleared}</span>
      </span>
    </section>
  )
}

/** The end: only the reference and where to go (never the customer's details). Then a clean slate. */
function Finish({ reference, ticket, staff, lang, lit, onDone, onRate }: { reference: string; ticket: boolean; staff?: string; lang: Language; lit?: number; onDone: () => void; onRate: (rating: Rating) => void }) {
  const T = linesFor(lang)
  const [left, setLeft] = useState(FINISH_CLEAR_S)
  useEffect(() => {
    if (left <= 0) return onDone()
    const t = window.setTimeout(() => setLeft((n) => n - 1), 1000)
    return () => window.clearTimeout(t)
  }, [left, onDone])
  return (
    <section className="kiosk-pane kiosk-finish">
      <p className="kiosk-sub">{ticket ? T.kioskTicket : T.kioskReference}</p>
      <p className={`kf-ref${ticket ? ' is-ticket' : ''}`}>{reference}</p>
      {/* Assisa looked into it while they were here: it's ready when they reach the desk. */}
      {ticket && (
        <p className="kf-case">
          <span className="kf-case-mark" aria-hidden="true">
            <svg viewBox="0 0 24 24"><path d="M6 12.5 10.2 16.5 18 8.5" /></svg>
          </span>
          {T.kioskCaseReady}
        </p>
      )}
      <div className="kf-goto">
        <span className="kc-initials">{staff ? initials(staff) : '★'}</span>
        <span>
          {staff ? (
            <>
              <span>{T.kioskGoTo}</span>
              <b>{staff}</b>
            </>
          ) : (
            <b>{T.kioskGoToDesk}</b>
          )}
          <span>{T.kioskWithId}</span>
        </span>
      </div>
      <button type="button" className="kiosk-done" onClick={onDone}>{T.kioskDone}</button>
      <span className="kf-clock" aria-live="polite">{T.kioskClearing({ seconds: left })}</span>
      <KioskRating lang={lang} onRate={onRate} lit={lit} />
    </section>
  )
}

/** The customer stopped: their form is already hidden. Wiped unless they answer. */
function StillThere({ lang, onStay, onWipe }: { lang: Language; onStay: () => void; onWipe: () => void }) {
  const T = linesFor(lang)
  const [left, setLeft] = useState(WIPE_AFTER_S)
  useEffect(() => {
    if (left <= 0) return onWipe()
    const t = window.setTimeout(() => setLeft((n) => n - 1), 1000)
    return () => window.clearTimeout(t)
  }, [left, onWipe])
  return (
    <div className="kiosk-away" role="alertdialog" aria-labelledby="ka-title">
      <h1 id="ka-title">{T.kioskAway}</h1>
      <p>{T.kioskAwaySub}</p>
      <p className="ka-count" aria-live="polite">{left}</p>
      <p>{T.kioskWiping({ seconds: left })}</p>
      <button type="button" className="kiosk-done" onClick={onStay}>{T.kioskStillHere}</button>
    </div>
  )
}

/** Staff only: leave the kiosk. With a staff account, its password; on the demo sign-in, a long press. */
export function LeaveKiosk({ onCancel, onLeave }: { onCancel: () => void; onLeave: () => void }) {
  useScrollLock()
  const { session } = useStore()
  const [password, setPassword] = useState('')
  const [wrong, setWrong] = useState(false)
  const [busy, setBusy] = useState(false)
  const hold = useRef(0)
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (!session?.email || !password) return
    setBusy(true)
    const result = await signInWithPassword(session.email, password)
    setBusy(false)
    if (result.ok) onLeave()
    else setWrong(true)
  }
  return (
    <div className="kiosk-leave" role="dialog" aria-modal="true" aria-labelledby="kl-title">
      <div className="kl-card">
        <h2 id="kl-title">Leave the kiosk</h2>
        {session?.email ? (
          <form onSubmit={submit}>
            <label htmlFor="kl-pass">Password for {session.name}</label>
            <input id="kl-pass" type="password" className="input" value={password} autoFocus onChange={(e) => { setPassword(e.target.value); setWrong(false) }} />
            {wrong && <p className="kl-wrong" role="alert">That password isn’t right.</p>}
            <div className="kl-actions">
              <button type="submit" className="primary" disabled={!password || busy}>Leave the kiosk</button>
              <button type="button" className="secondary" onClick={onCancel}>Cancel</button>
            </div>
          </form>
        ) : (
          <>
            <p>Press and hold for two seconds to leave.</p>
            <div className="kl-actions">
              <button
                type="button"
                className="primary"
                onPointerDown={() => { hold.current = window.setTimeout(onLeave, 2000) }}
                onPointerUp={() => window.clearTimeout(hold.current)}
                onPointerLeave={() => window.clearTimeout(hold.current)}
              >
                Hold to leave
              </button>
              <button type="button" className="secondary" onClick={onCancel}>Cancel</button>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
