import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { useStore } from '../../app/store'
import { STAFF, WORKFLOW } from '../../data/workflow'
import { publishedForms } from '../../features/forms/formsApi'
import { branchStaff, FINISH_CLEAR_S, kioskDesignOf, kioskStarted, STILL_THERE_MS, WIPE_AFTER_S, type KioskStaff } from '../../features/kiosk/kiosk'
import { designs, howOf, stepOf, useVisit, type Design, type DesignPin, type Rating } from '../../features/kiosk/measure'
import { linesFor, type Language } from '../../features/language/lines'
import { fetchMe, signInWithPassword } from '../../features/staff/staffApi'
import type { AssistedRequest, Workflow } from '../../types'
import BankForm from '../organisms/BankForm'
import ChatPanel from '../organisms/ChatPanel'
import KioskDesignPick from '../molecules/KioskDesignPick'
import KioskRating from '../molecules/KioskRating'
import KioskB from './KioskB'
import LoginScreen from './LoginScreen'

// The branch kiosk (Design A, step by step): a tablet on the wall of the banking hall. A staff member
// signs in and starts it; then each customer goes welcome → language → who is attending to them →
// the form, with a preview of the real form → speak or type → the conversation with Assisa, the form
// filling in beside it → their reference, and the tablet is wiped for the next customer. If they
// walk away, their form is hidden at once, then wiped.

type Step = 'welcome' | 'language' | 'staff' | 'form' | 'preview' | 'how' | 'chat' | 'finish'
const STEPS: Step[] = ['language', 'staff', 'form', 'how', 'chat', 'finish']
/** The preview belongs to choosing the form (the same step in the progress bar). */
const stepIndex = (step: Step) => STEPS.indexOf(step === 'preview' ? 'form' : step)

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

const LANGS: { id: Language | 'yo' | 'ig' | 'ha'; native: string; live: boolean }[] = [
  { id: 'en', native: 'English', live: true },
  { id: 'pcm', native: 'Pidgin', live: true },
  { id: 'yo', native: 'Yorùbá', live: false },
  { id: 'ig', native: 'Igbo', live: false },
  { id: 'ha', native: 'Hausa', live: false },
]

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
  keys: <path fill="currentColor" d="M3 6h18v12H3V6Zm2 2v2h2V8H5Zm4 0v2h2V8H9Zm4 0v2h2V8h-2Zm4 0v2h2V8h-2ZM5 12v2h2v-2H5Zm4 0v2h2v-2H9Zm4 0v2h2v-2h-2Zm4 0v2h2v-2h-2ZM7 15v1h10v-1H7Z" />,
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
  // "Cleared" in their language.
  const [customer, setCustomer] = useState(0)
  const [cleared, setCleared] = useState<Language>()
  const next = useCallback(
    (last: Language) => {
      setDesign(designs.next(pin))
      setCustomer((n) => n + 1)
      setCleared(last)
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

function Kiosk({ onLeave, onNext }: { onLeave: () => void; onNext: (lang: Language) => void }) {
  const { session, forms, requests, startKiosk, wipe } = useStore()
  const [step, setStep] = useState<Step>('welcome')
  const [lang, setLang] = useState<Language>('en')
  const [staffList, setStaffList] = useState<KioskStaff[]>([])
  const [staff, setStaff] = useState<string | undefined>()
  const [form, setForm] = useState<Workflow | undefined>()
  const [id, setId] = useState<string | undefined>()
  const [away, setAway] = useState(false)
  const [toast, setToast] = useState(false)
  const [leaving, setLeaving] = useState(false)
  // On a phone the conversation and the form take turns (a wide screen shows both).
  const [tab, setTab] = useState<'chat' | 'form'>('chat')
  const T = linesFor(lang)
  const request = requests.find((r) => r.id === id)
  const choices = [WORKFLOW, ...publishedForms(forms)]
  const measure = useVisit('A', stepOf(step, request), { lang, how: howOf(request) })

  // Who is on duty now: read again for each customer, as they choose their language.
  useEffect(() => {
    if (session && (step === 'welcome' || step === 'language')) void branchStaff(session).then(setStaffList)
  }, [session, step])

  /** Back to the welcome, with nothing of this customer left on the screen. */
  const cleanSlate = useCallback(
    (wipedId?: string) => {
      if (wipedId) wipe(wipedId)
      onNext(lang)
      setId(undefined)
      setStaff(undefined)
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

  // Confirmed: Assisa says the reference is on the screen, then the reference shows.
  const confirmed = request?.phase === 'confirmed'
  useEffect(() => {
    if (step !== 'chat' || !confirmed) return
    const t = window.setTimeout(() => setStep('finish'), 6000)
    return () => window.clearTimeout(t)
  }, [step, confirmed])

  const begin = (choice: 'voice-or-text' | 'text-touch') => {
    const made = startKiosk({ formId: form?.id, language: lang, choice, staff })
    if (!made) return
    setId(made)
    setStep('chat')
  }

  const index = stepIndex(step)
  const back = (to: Step) => (
    <button type="button" className="kiosk-back" onClick={() => setStep(to)}>
      ← {T.kioskBack}
    </button>
  )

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
            {STEPS.map((s, i) => (
              <i key={s} className={i < index ? 'is-done' : i === index ? 'is-now' : ''} />
            ))}
          </span>
        )}
        <button type="button" className="kiosk-staff" onClick={() => setLeaving(true)}>Staff</button>
      </header>

      <main className="kiosk-view">
        {step === 'welcome' && <Welcome onStart={() => setStep('language')} />}

        {step === 'language' && (
          <section className="kiosk-pane">
            <h1>{T.kioskLanguage}</h1>
            <p className="kiosk-sub">{T.kioskLanguageSub}</p>
            <div className="kiosk-cards">
              {LANGS.map((l) => (
                <button
                  key={l.id}
                  type="button"
                  className="kiosk-card"
                  disabled={!l.live}
                  onClick={() => {
                    setLang(l.id as Language)
                    setStep('staff')
                  }}
                >
                  <span className="kc-native">{l.native}</span>
                  {!l.live && <small>{T.kioskSoon}</small>}
                </button>
              ))}
            </div>
            {back('welcome')}
          </section>
        )}

        {step === 'staff' && (
          <section className="kiosk-pane">
            <h1>{T.kioskStaff}</h1>
            <p className="kiosk-sub">{T.kioskStaffSub}</p>
            <div className="kiosk-cards">
              {staffList.map((s) => (
                <button
                  key={s.name}
                  type="button"
                  className="kiosk-card"
                  onClick={() => {
                    setStaff(s.name)
                    setStep('form')
                  }}
                >
                  <span className="kc-initials">{initials(s.name)}</span>
                  <b>{s.name}</b>
                </button>
              ))}
              <button
                type="button"
                className="kiosk-card"
                onClick={() => {
                  setStaff(undefined)
                  setStep('form')
                }}
              >
                <span className="kc-initials is-any" aria-hidden="true">★</span>
                <b>{T.kioskAnyoneTitle}</b>
                <small>{T.kioskAnyoneSub}</small>
              </button>
            </div>
            {back('language')}
          </section>
        )}

        {step === 'form' && (
          <section className="kiosk-pane">
            <h1>{T.kioskForm}</h1>
            <p className="kiosk-sub">{T.kioskFormSub}</p>
            <div className="kiosk-cards">
              {choices.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  className="kiosk-card"
                  onClick={() => {
                    setForm(f)
                    setStep('preview')
                  }}
                >
                  <span className="kc-glyph"><Svg>{f.id === WORKFLOW.id ? Icon.complaint : Icon.form}</Svg></span>
                  <b>{f.name}</b>
                </button>
              ))}
            </div>
            {back('staff')}
          </section>
        )}

        {step === 'preview' && form && (
          <section className="kiosk-preview">
            <div className="kp-text">
              <span className="kc-glyph"><Svg>{form.id === WORKFLOW.id ? Icon.complaint : Icon.form}</Svg></span>
              <h1>{T.kioskPreview}</h1>
              <p className="kp-name">{form.name}</p>
              <p className="kiosk-sub">{T.kioskPreviewSub}</p>
              <div className="kp-actions">
                <button type="button" className="kiosk-done" onClick={() => setStep('how')}>{T.kioskFillThis}</button>
                <button type="button" className="kiosk-back-inline" onClick={() => setStep('form')}>{T.kioskChooseAnother}</button>
              </div>
            </div>
            {/* The area scrolls; only the form inside can't be touched (it's a picture of the form here). */}
            <div className="kp-paper" tabIndex={0} aria-label={form.name}>
              <div inert>
                <BankForm request={blankOf(form)} mode="live" />
              </div>
            </div>
          </section>
        )}

        {step === 'how' && (
          <section className="kiosk-pane">
            <h1>{T.kioskHow}</h1>
            <div className="kiosk-two">
              <button type="button" className="kiosk-big" onClick={() => begin('voice-or-text')}>
                <span className="kb-glyph"><Svg>{Icon.mic}</Svg></span>
                <b>{T.kioskSpeak}</b>
                <small>{T.kioskSpeakSub}</small>
              </button>
              <button type="button" className="kiosk-big" onClick={() => begin('text-touch')}>
                <span className="kb-glyph"><Svg>{Icon.keys}</Svg></span>
                <b>{T.kioskType}</b>
                <small>{T.kioskTypeSub}</small>
              </button>
            </div>
            {back('preview')}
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
                <span className="kc-initials">{staff ? initials(staff) : '★'}</span>
                <span>
                  <span className="ks-label">{T.kioskFor}</span>
                  <b>{staff ?? T.kioskAnyoneTitle}</b>
                </span>
                <p className="ks-private">{T.kioskPrivate}</p>
              </div>
              <div className="ks-paper">
                <BankForm request={request} mode="live" />
              </div>
            </aside>
          </section>
        )}

        {step === 'finish' && request && <Finish reference={request.id} staff={staff} lang={lang} onDone={() => cleanSlate(request.id)} onRate={measure.rate} />}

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

/** While nobody is using it: an invitation from across the hall, in English and Pidgin by turns. */
function Welcome({ onStart }: { onStart: () => void }) {
  const [turn, setTurn] = useState(0)
  useEffect(() => {
    const t = window.setInterval(() => setTurn((n) => n + 1), 4000)
    return () => window.clearInterval(t)
  }, [])
  const T = linesFor(turn % 2 ? 'pcm' : 'en')
  return (
    <button type="button" className="kiosk-welcome" onClick={onStart}>
      <span className="kw-lang">{turn % 2 ? 'Pidgin' : 'English'}</span>
      <span className="kw-big">{T.kioskWelcome}</span>
      <span className="kw-tap">
        <i aria-hidden="true" />
        {T.kioskTap}
      </span>
      <span className="kw-promise">
        <span>{T.kioskPromiseTalk}</span>
        <span>{T.kioskPromiseLanguage}</span>
        <span>{T.kioskPromiseCleared}</span>
      </span>
    </button>
  )
}

/** The end: only the reference and where to go (never the customer's details). Then a clean slate. */
function Finish({ reference, staff, lang, onDone, onRate }: { reference: string; staff?: string; lang: Language; onDone: () => void; onRate: (rating: Rating) => void }) {
  const T = linesFor(lang)
  const [left, setLeft] = useState(FINISH_CLEAR_S)
  useEffect(() => {
    if (left <= 0) return onDone()
    const t = window.setTimeout(() => setLeft((n) => n - 1), 1000)
    return () => window.clearTimeout(t)
  }, [left, onDone])
  return (
    <section className="kiosk-pane kiosk-finish">
      <p className="kiosk-sub">{T.kioskReference}</p>
      <p className="kf-ref">{reference}</p>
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
      <KioskRating lang={lang} onRate={onRate} />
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
