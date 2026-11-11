import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { useStore } from '../../app/store'
import { WORKFLOW } from '../../data/workflow'
import { partOfDay } from '../../features/assistant/agent'
import { publishedForms } from '../../features/forms/formsApi'
import { branchStaff, FINISH_CLEAR_S, STILL_THERE_MS, WIPE_AFTER_S, type KioskStaff } from '../../features/kiosk/kiosk'
import { howOf, RATINGS, stepOf, useVisit, type Rating } from '../../features/kiosk/measure'
import { ANYONE_WORDS, COMPLAINT_WORDS } from '../../features/kiosk/spokenChoice'
import { useReadAloud, type ReadScreen } from '../../features/kiosk/useReadAloud'
import { linesFor, type Language } from '../../features/language/lines'
import { canListen } from '../../features/voice/useVoice'
import type { AssistedRequest, Workflow } from '../../types'
import TurnLine, { type LiveState } from '../atoms/TurnLine'
import KioskForm from '../molecules/KioskForm'
import KioskRating from '../molecules/KioskRating'
import KioskSound from '../molecules/KioskSound'
import ChatPanel from '../organisms/ChatPanel'
import { LeaveKiosk } from './KioskScreen'

// The branch kiosk, Design B (one conversation): no separate screens. The welcome is Assisa's own
// greeting, set large, with one tap to start in English or Pidgin. Then she asks what they came for
// (skipped when there is only one form), reading the answers aloud one by one, with big answers to
// tap under her question, or they say it. The customer's answer stays in the thread as their reply,
// and tapping it asks again. The bank's form shows as soon as they choose it, she says so, and the
// conversation goes on in the same thread, speaking from the start with typing always there. After
// the read-back: who is attending to them (skipped when only one staff member is on duty), then the
// reference, and a clean slate. Walking away hides everything at once, then wipes it.

type Stage = 'welcome' | 'thread' | 'staff' | 'finish'
/** One line Assisa says, with a smaller line under it. */
type Said = { text: string; sub?: string }

const LANGS: { id: Language; native: string }[] = [
  { id: 'en', native: 'English' },
  { id: 'pcm', native: 'Pidgin' },
]
/** On the welcome, quietly: the languages still to come. */
const SOON = 'Yorùbá · Igbo · Hausa'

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
  pen: <path fill="currentColor" d="M4 17.3V20h2.7l8-8L12 9.3l-8 8ZM18.7 7.9a1 1 0 0 0 0-1.4l-1.2-1.2a1 1 0 0 0-1.4 0L14.9 6.5l2.6 2.6 1.2-1.2Z" />,
  restart: <path fill="currentColor" d="M12 5V2L7 6l5 4V7a6 6 0 1 1-6 6H4a8 8 0 1 0 8-8Z" />,
  arrow: <path fill="currentColor" d="M13.2 5.3 11.8 6.7 16.1 11H4v2h12.1l-4.3 4.3 1.4 1.4L20 12l-6.8-6.7Z" />,
  lock: <path fill="currentColor" d="M17 9V7a5 5 0 0 0-10 0v2H5v12h14V9h-2ZM9 7a3 3 0 0 1 6 0v2H9V7Zm4 9.7V19h-2v-2.3a2 2 0 1 1 2 0Z" />,
  id: <path fill="currentColor" d="M2 5h20v14H2V5Zm2 2v10h16V7H4Zm4 2a2 2 0 1 1 0 4 2 2 0 0 1 0-4Zm-3 6.5C5 14.1 6.6 13.5 8 13.5s3 .6 3 2V16H5v-.5ZM13 9h5v1.5h-5V9Zm0 3h5v1.5h-5V12Z" />,
  close: <path fill="currentColor" d="m6.4 5 5.6 5.6L17.6 5 19 6.4 13.4 12l5.6 5.6-1.4 1.4-5.6-5.6L6.4 19 5 17.6l5.6-5.6L5 6.4 6.4 5Z" />,
}
const Svg = ({ children }: { children: ReactNode }) => <svg viewBox="0 0 24 24" aria-hidden="true">{children}</svg>

const reduceMotion = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches

/** A wide screen: the form sits beside the conversation. Narrower: behind the "Form" button. */
const WIDE = '(min-width: 960px)'
function useWide() {
  const [wide, setWide] = useState(() => typeof matchMedia !== 'undefined' && matchMedia(WIDE).matches)
  useEffect(() => {
    const query = matchMedia(WIDE)
    const change = () => setWide(query.matches)
    query.addEventListener('change', change)
    return () => query.removeEventListener('change', change)
  }, [])
  return wide
}

/** Seconds left, one a second; at none, `onEnd`. */
function useCountdown(total: number, onEnd: () => void) {
  const [left, setLeft] = useState(total)
  useEffect(() => {
    if (left <= 0) return onEnd()
    const t = window.setTimeout(() => setLeft((n) => n - 1), 1000)
    return () => window.clearTimeout(t)
  }, [left, onEnd])
  return left
}

export default function KioskB({ onLeave, onNext }: { onLeave: () => void; onNext: (lang: Language) => void }) {
  const { session, forms, requests, startKiosk, wipe, patch } = useStore()
  const [stage, setStage] = useState<Stage>('welcome')
  const [lang, setLang] = useState<Language>('en')
  const [form, setForm] = useState<Workflow>()
  const [id, setId] = useState<string>()
  const [away, setAway] = useState(false)
  const [leaving, setLeaving] = useState(false)
  const [formOpen, setFormOpen] = useState(false)
  const [sure, setSure] = useState(false)
  const [staffList, setStaffList] = useState<KioskStaff[]>([])
  // Assisa has said the form is here (aloud, or the sound is off), so the conversation starts.
  const [explained, setExplained] = useState<'spoke' | 'silent'>()
  // She says who she is once, on the first turn she reads.
  const [greeted, setGreeted] = useState(false)
  const wide = useWide()
  const request = requests.find((r) => r.id === id)
  const T = linesFor(lang)
  const choices = [WORKFLOW, ...publishedForms(forms)]
  // Who is attending to them is asked only when more than one staff member is on duty.
  const askStaff = staffList.length > 1

  useEffect(() => {
    if (session) void branchStaff(session).then(setStaffList)
  }, [session])

  // The form question is open: what they came for, not answered yet.
  const asking = stage === 'thread' && !id && !form
  const measure = useVisit('B', stage === 'thread' ? (id ? stepOf('chat', request) : 'form') : stage, { lang, how: howOf(request) })

  const reset = useCallback(() => {
    setStage('welcome')
    setLang('en')
    setForm(undefined)
    setId(undefined)
    setAway(false)
    setFormOpen(false)
    setSure(false)
    setExplained(undefined)
    setGreeted(false)
  }, [])
  /** The customer finished or walked away: their form leaves the tablet, and the next customer comes. */
  const cleanSlate = useCallback(
    (wipedId?: string) => {
      if (wipedId) wipe(wipedId)
      onNext(lang)
      reset()
    },
    [wipe, onNext, lang, reset],
  )
  const walkedAway = useCallback(() => {
    measure.end('away')
    cleanSlate(id)
  }, [measure, cleanSlate, id])
  const finished = useCallback(() => cleanSlate(id), [cleanSlate, id])

  // Walking away: no touch, typing or conversation for a while → hide everything at once and ask.
  const lastActive = useRef(0)
  const touch = () => {
    lastActive.current = Date.now()
  }
  const chatLength = request ? request.chat.length + (request.pending ? 1 : 0) : 0
  useEffect(() => {
    lastActive.current = Date.now()
  }, [chatLength, stage, asking])
  useEffect(() => {
    if ((stage !== 'thread' && stage !== 'staff') || away) return
    const timer = window.setInterval(() => {
      if (Date.now() - lastActive.current > STILL_THERE_MS) setAway(true)
    }, 1000)
    return () => window.clearInterval(timer)
  }, [stage, away])

  /** One tap on the welcome: the language, and straight on (to the form when there is only one). */
  const start = (l: Language) => {
    setLang(l)
    setStage('thread')
    if (choices.length === 1) setForm(choices[0])
  }
  const pick = (f: Workflow) => {
    setGreeted(true)
    setExplained(undefined)
    setForm(f)
  }
  /** Tap their answer: the question again. */
  const change = () => {
    if (id) return
    setGreeted(true)
    setExplained(undefined)
    setForm(undefined)
    setFormOpen(false)
  }
  /** The conversation: speaking from the start (typing is always there), or typing if the tablet
   *  can't listen. With one staff member on duty, the form goes to them. */
  const begin = useCallback(
    (f: Workflow) => {
      const only = staffList.length === 1 ? staffList[0].name : undefined
      const made = startKiosk({ formId: f.id, language: lang, choice: canListen ? 'voice-or-text' : 'text-touch', staff: only, met: true })
      if (made) setId(made)
    },
    [staffList, startKiosk, lang],
  )
  // She says the form is here, then the conversation goes on by itself (no tap).
  useEffect(() => {
    if (stage !== 'thread' || id || !form || !explained) return
    const t = window.setTimeout(() => begin(form), explained === 'spoke' ? 500 : 4000)
    return () => window.clearTimeout(t)
  }, [stage, id, form, explained, begin])

  // Confirmed: Assisa thanks them, then who is attending to them, then the reference.
  const confirmed = request?.phase === 'confirmed'
  // A complaint Assisa looks into: she finishes (a few seconds) before the screen moves on, so the
  // ticket is ready to show. Never more than half a minute.
  const checking = request?.caseFile?.state === 'checking'
  useEffect(() => {
    if (stage !== 'thread' || !confirmed || !id) return
    const t = window.setTimeout(() => {
      if (askStaff) return setStage('staff')
      // One staff member on duty (known only now): the form goes to them.
      if (staffList.length === 1 && !request?.assignedTo) patch(id, { assignedTo: staffList[0].name }, { actor: 'Kiosk', action: 'Sent to the staff member on duty', detail: staffList[0].name })
      setStage('finish')
    }, checking ? 30000 : 6000)
    return () => window.clearTimeout(t)
  }, [stage, confirmed, id, askStaff, staffList, request?.assignedTo, patch, checking])
  /** Who is attending to them: the form goes to that staff member's queue (or to anyone). */
  const attend = (name?: string) => {
    if (id && name) patch(id, { assignedTo: name }, { actor: 'Kiosk', action: 'Chose who is attending', detail: name })
    setStage('finish')
  }

  // "Start over" asks once more before clearing; the question goes after a few seconds.
  useEffect(() => {
    if (!sure) return
    const t = window.setTimeout(() => setSure(false), 4000)
    return () => window.clearTimeout(t)
  }, [sure])
  const startOver = () => {
    if (!sure) return setSure(true)
    if (id) wipe(id)
    reset()
  }

  // Assisa reads each turn aloud (never the welcome), and listens for an answer said aloud.
  const hello = `${T.kioskGood({ partOfDay: partOfDay() })} ${T.kioskIAm}`
  const sayIt = canListen ? T.kioskSayIt : ''
  const assigned = request?.assignedTo
  const formChoices = choices.map((f) => ({ label: f.name, words: f.id === WORKFLOW.id ? COMPLAINT_WORDS : [] }))
  const staffChoices = [...staffList.map((s) => ({ label: s.name })), { label: T.kioskAnyoneTitle, words: ANYONE_WORDS }]
  const formWhere = wide ? T.kioskFormBeside : T.kioskFormTapToSee
  const now: ReadScreen | undefined = away
    ? { key: 'away', lang, say: [T.kioskAway, T.kioskAwaySub] }
    : asking
      ? { key: 'form', lang, say: [greeted ? '' : hello, T.kioskForm], choices: formChoices, after: [T.kioskFormSub, sayIt], onPick: (i) => pick(choices[i]) }
      : stage === 'thread' && form && !id
        ? { key: `here-${form.id}`, lang, say: [greeted ? '' : hello, T.kioskFormHere, formWhere], onDone: (spoke) => setExplained(spoke ? 'spoke' : 'silent') }
        : stage === 'staff'
          ? { key: 'staff', lang, say: [T.kioskStaff], choices: staffChoices, after: [T.kioskStaffSub, sayIt], onPick: (i) => attend(staffList[i]?.name) }
          : stage === 'finish'
            ? { key: 'finish', lang, say: [request?.caseFile ? (assigned ? T.kioskCaseSaid({ staff: assigned }) : T.kioskCaseSaidDesk) : assigned ? T.kioskRefSaid({ staff: assigned }) : T.kioskRefSaidDesk, T.kioskEasy], choices: RATINGS.map((r) => ({ label: { easy: T.kioskEasyYes, okay: T.kioskEasyOkay, hard: T.kioskEasyHard }[r] })) }
            : undefined
  const reader = useReadAloud(now ?? { lang, say: [] })

  // Keep Assisa's open question in view, with its answers under it.
  const stream = useRef<HTMLDivElement>(null)
  const current = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const box = stream.current
    const at = current.current
    if (!box || !at) return
    const top = box.scrollTop + at.getBoundingClientRect().top - box.getBoundingClientRect().top - 24
    box.scrollTo({ top: Math.min(box.scrollHeight - box.clientHeight, top), behavior: reduceMotion() ? 'auto' : 'smooth' })
  }, [asking, form, stage, wide])

  // ── The thread: Assisa's turns, her questions' answers to tap, the customer's replies ──
  const say = (key: string, lines: Said[], open: boolean, extra?: ReactNode) => (
    <div key={key} className={`kb-say${open ? ' is-now' : ''}`} ref={open ? current : undefined}>
      <span className="kb-who" aria-hidden="true">A</span>
      <div className="kb-lines">
        {lines.map((l) => (
          <p key={l.text}>
            {l.text}
            {l.sub && <small>{l.sub}</small>}
          </p>
        ))}
        {extra}
      </div>
    </div>
  )
  const tile = (key: string, i: number, onClick: () => void, body: ReactNode) => (
    <button
      key={key}
      type="button"
      className={`kb-tile${reader.lit === i ? ' is-said' : ''}`}
      style={{ '--i': i } as CSSProperties}
      onClick={() => {
        reader.quiet()
        onClick()
      }}
    >
      {body}
    </button>
  )
  const formTiles = (
    <div key="t-form" className="kb-tiles kb-tiles-form" role="group" aria-label={T.kioskForm}>
      {choices.map((f, i) => tile(f.id, i, () => pick(f), <>
        <span className="kb-glyph"><Svg>{f.id === WORKFLOW.id ? Icon.complaint : Icon.form}</Svg></span>
        <b>{f.name}</b>
      </>))}
    </div>
  )
  const staffTiles = (
    <div key="t-staff" className="kb-tiles kb-tiles-staff" role="group" aria-label={T.kioskStaff}>
      {staffList.map((s, i) => tile(s.name, i, () => attend(s.name), <>
        <span className="kb-ini">{initials(s.name)}</span>
        <b>{s.name}</b>
      </>))}
      {tile('anyone', staffList.length, () => attend(), <>
        <span className="kb-ini is-any" aria-hidden="true">★</span>
        <b>{T.kioskAnyoneTitle}</b>
        <small>{T.kioskAnyoneSub}</small>
      </>)}
    </div>
  )
  const chosenForm = (
    <>
      <Svg>{form?.id === WORKFLOW.id ? Icon.complaint : Icon.form}</Svg>
      <span>{form?.name}</span>
    </>
  )
  const reply = !id ? (
    <button key="r-form" type="button" className="kb-me" onClick={change} title={T.kioskChangeTip}>
      {chosenForm}
      <span className="kb-chg">
        <Svg>{Icon.pen}</Svg>
        <b>{T.kioskChange}</b>
      </span>
    </button>
  ) : (
    <div key="r-form" className="kb-me">{chosenForm}</div>
  )
  // On a phone, the form's preview sits in the thread: tap it to see the whole form.
  const preview = form && !wide && (
    <button type="button" className="kb-peek" onClick={() => setFormOpen(true)} aria-label={T.kioskSeeForm}>
      <span className="kb-peek-page" aria-hidden="true">
        <KioskForm form={form} />
      </span>
      <span className="kb-peek-go">
        <Svg>{Icon.form}</Svg>
        {T.kioskSeeForm}
      </span>
    </button>
  )

  const thread: ReactNode[] = [say('hello', [{ text: hello }], false)]
  if (choices.length > 1) {
    thread.push(say('q-form', [{ text: T.kioskForm, sub: T.kioskFormSub }], asking))
    thread.push(asking ? formTiles : reply)
  }
  if (form) thread.push(say('here', [{ text: T.kioskFormHere, sub: formWhere }], !id, preview))

  // Whose turn it is, under the thread: Assisa reading, listening for their answer, or theirs to tap.
  const turn: LiveState = reader.speaking ? 'speaking' : reader.listening ? (reader.hearing ? 'hearing' : 'listening') : 'waiting'
  const turnLabel = turn === 'speaking' ? T.liveSpeaking : turn === 'hearing' ? T.liveHearing : turn === 'listening' ? T.kioskListening : asking || stage === 'staff' ? T.kioskYourTurn : T.kioskStarting
  const dock = (
    <div className="kb-dock">
      <TurnLine state={turn} label={turnLabel} onTap={() => {}} disabled />
      <p className="kb-status" aria-live="polite">{turnLabel}</p>
    </div>
  )

  const native = LANGS.find((l) => l.id === lang)?.native

  return (
    <div className="kiosk kb" onPointerDown={touch} onKeyDown={touch}>
      <header className="kiosk-bar kb-bar">
        <span className="kiosk-mark" aria-hidden="true">A</span>
        <span className="kiosk-bank">
          <b>{session?.branch}</b>
          <small>Assisa</small>
        </span>
        <span className="kb-right">
          {stage === 'welcome' && <Now />}
          {stage !== 'welcome' && native && <span className="kiosk-lang">{native}</span>}
          {stage !== 'welcome' && <KioskSound lang={lang} />}
          {stage === 'thread' && form && !wide && (
            <button type="button" className={`kb-tool kb-form-tool${formOpen ? ' is-on' : ''}`} aria-pressed={formOpen} onClick={() => setFormOpen((o) => !o)} title={T.kioskFormTip} data-tip={T.kioskFormTip}>
              <Svg>{Icon.form}</Svg>
              <span>{T.kioskFormButton}</span>
            </button>
          )}
          {stage === 'thread' && (
            <button type="button" className={`kb-tool${sure ? ' is-sure' : ''}`} onClick={startOver} title={T.kioskStartOver}>
              <Svg>{Icon.restart}</Svg>
              <span>{sure ? T.kioskStartOverSure : T.kioskStartOver}</span>
            </button>
          )}
          <button type="button" className="kiosk-staff" onClick={() => setLeaving(true)}>Staff</button>
        </span>
      </header>

      <main className="kiosk-view kb-view">
        {stage === 'welcome' && <Welcome onStart={start} />}

        {stage === 'thread' && !away && (
          <div className={`kb-body${form ? ' has-form' : ''}${formOpen ? ' is-form-open' : ''}`}>
            <div className="kb-thread">
              {request ? (
                <ChatPanel request={request} lead={<div className="kb-col is-past">{thread}</div>} />
              ) : (
                <>
                  <div className="kb-stream" ref={stream}>
                    <div className="kb-col" aria-live="polite">{thread}</div>
                  </div>
                  {dock}
                </>
              )}
            </div>
            {form && (wide || formOpen) && (
              <aside className="kb-form" aria-label={T.kioskYourForm}>
                <header className="kb-form-head">
                  <span>
                    <Svg>{Icon.form}</Svg>
                    {request ? T.kioskYourFormLive : T.kioskYourForm}
                  </span>
                  {!wide && (
                    <button type="button" className="kb-tool" onClick={() => setFormOpen(false)}>
                      <Svg>{Icon.close}</Svg>
                      <span>{T.kioskBackToChat}</span>
                    </button>
                  )}
                </header>
                <div className="kb-form-page">
                  <KioskForm form={form} request={request} />
                </div>
              </aside>
            )}
          </div>
        )}

        {/* Who is attending to them: the conversation is already hidden (it has their details). */}
        {stage === 'staff' && !away && (
          <div className="kb-body">
            <div className="kb-thread">
              <div className="kb-stream" ref={stream}>
                <div className="kb-col" aria-live="polite">
                  {say('ready', [{ text: T.kioskReady }], false)}
                  {say('q-staff', [{ text: T.kioskStaff, sub: T.kioskStaffSub }], true)}
                  {staffTiles}
                </div>
              </div>
              {dock}
            </div>
          </div>
        )}

        {stage === 'finish' && request && !away && (
          <Finish request={request} staff={assigned} lang={lang} lit={reader.lit} onDone={finished} onRate={measure.rate} />
        )}

        {away && <Away lang={lang} onStay={() => setAway(false)} onWipe={walkedAway} />}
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

/** The date and time, on the welcome: a tablet on the wall looks alive. */
function Now() {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const t = window.setInterval(() => setNow(new Date()), 15000)
    return () => window.clearInterval(t)
  }, [])
  return (
    <span className="kb-now">
      {now.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })} · {now.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}
    </span>
  )
}

/** While nobody is using it: Assisa's hello, large, in English and Pidgin by turns, and one tap to
 *  start, each button in its own language. She says nothing here (a busy hall). */
function Welcome({ onStart }: { onStart: (lang: Language) => void }) {
  const [turn, setTurn] = useState(0)
  useEffect(() => {
    const t = window.setInterval(() => setTurn((n) => n + 1), 4000)
    return () => window.clearInterval(t)
  }, [])
  const shown: Language = turn % 2 ? 'pcm' : 'en'
  const T = linesFor(shown)
  return (
    <div className="kb-welcome">
      <div className="kb-wcol">
        <div className="kb-lswitch" aria-hidden="true">
          {LANGS.map((l) => (
            <span key={`${l.id}-${turn}`} className={shown === l.id ? 'is-on' : ''}>{l.native}</span>
          ))}
        </div>
        <h1 key={turn} className="kb-hello">
          <span className="kb-gm">{T.kioskGood({ partOfDay: partOfDay() })}</span>
          <br />
          {T.kioskIAm}
          <br />
          {T.kioskWelcome}
        </h1>
        <div className="kb-wline" aria-hidden="true">
          <TurnLine state="waiting" label={T.kioskWelcome} onTap={() => {}} disabled />
        </div>
        <div className="kb-wrow">
          <div className="kb-starts">
            {LANGS.map((l) => (
              <button key={l.id} type="button" lang={l.id} className={`kb-start${shown === l.id ? ' is-shown' : ''}`} onClick={() => onStart(l.id)}>
                {linesFor(l.id).kioskStartIn}
                <Svg>{Icon.arrow}</Svg>
              </button>
            ))}
          </div>
          <p className="kb-promise">
            <span>{T.kioskPromiseTalk}</span>
            <span>{T.kioskPromiseLanguage}</span>
            <span>{T.kioskPromiseCleared}</span>
          </p>
        </div>
        <p className="kb-wsoon">
          {SOON}
          <span>{T.kioskSoon}</span>
        </p>
      </div>
    </div>
  )
}

/** A countdown you can see: a ring that empties, with the seconds in it. */
function Dial({ left, total, big = false }: { left: number; total: number; big?: boolean }) {
  const ring = 2 * Math.PI * 44
  return (
    <span className={`kb-dial${big ? ' is-big' : ''}`} aria-hidden="true">
      <svg viewBox="0 0 100 100">
        <circle className="kb-dial-track" cx="50" cy="50" r="44" />
        <circle className="kb-dial-arc" cx="50" cy="50" r="44" strokeDasharray={ring} strokeDashoffset={ring * (1 - left / total)} />
      </svg>
      <b>{left}</b>
    </span>
  )
}

/** The end: the thread is gone; only the reference, who to see, and "with your ID". Then a clean slate. */
function Finish({ request, staff, lang, lit, onDone, onRate }: { request: AssistedRequest; staff?: string; lang: Language; lit?: number; onDone: () => void; onRate: (r: Rating) => void }) {
  const T = linesFor(lang)
  const left = useCountdown(FINISH_CLEAR_S, onDone)
  return (
    <section className="kb-finish">
      <div className="kb-col">
        <div className="kb-say is-now">
          <span className="kb-who" aria-hidden="true">A</span>
          <div className="kb-lines">
            <p>{request.caseFile?.ticket ? T.kioskCaseReady : T.kioskReady}</p>
          </div>
        </div>
        <div className="kb-ref">
          <span className="kb-ref-label">{request.caseFile?.ticket ? T.kioskTicket : T.kioskReference}</span>
          <p className={`kb-ref-no${request.caseFile?.ticket ? ' is-ticket' : ''}`}>{request.caseFile?.ticket ?? request.id}</p>
          <div className="kb-goto">
            <span className={`kb-ini${staff ? '' : ' is-any'}`} aria-hidden="true">{staff ? initials(staff) : '★'}</span>
            <p>
              {staff ? (
                <>
                  {T.kioskGoTo} <b>{staff}</b>
                </>
              ) : (
                <b>{T.kioskGoToDesk}</b>
              )}
              <span className="kb-id">
                <Svg>{Icon.id}</Svg>
                {T.kioskWithId}
              </span>
            </p>
          </div>
          <div className="kb-actions">
            <button type="button" className="kb-done" onClick={onDone}>{T.kioskDone}</button>
            <span className="kb-clock" aria-live="polite">
              <Dial left={left} total={FINISH_CLEAR_S} />
              {T.kioskClearing({ seconds: left })}
            </span>
          </div>
        </div>
        <KioskRating lang={lang} onRate={onRate} lit={lit} />
        <p className="kb-status kb-hidden">
          <Svg>{Icon.lock}</Svg>
          {T.kioskHidden}
        </p>
      </div>
    </section>
  )
}

/** The customer stopped: everything is already hidden. Wiped unless they answer. */
function Away({ lang, onStay, onWipe }: { lang: Language; onStay: () => void; onWipe: () => void }) {
  const T = linesFor(lang)
  const left = useCountdown(WIPE_AFTER_S, onWipe)
  return (
    <div className="kb-away" role="alertdialog" aria-labelledby="kb-away-title">
      <div className="kb-away-box">
        <Dial left={left} total={WIPE_AFTER_S} big />
        <h1 id="kb-away-title">{T.kioskAway}</h1>
        <p>{T.kioskAwaySub}</p>
        <button type="button" className="kb-still" onClick={onStay}>{T.kioskStillHere}</button>
        <p className="kb-small" aria-live="polite">{T.kioskWiping({ seconds: left })}</p>
      </div>
    </div>
  )
}
