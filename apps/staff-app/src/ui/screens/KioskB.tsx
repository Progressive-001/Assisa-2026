import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { useStore } from '../../app/store'
import { WORKFLOW } from '../../data/workflow'
import { callName, partOfDay } from '../../features/assistant/agent'
import { outcomeLine } from '../../features/case/caseWords'
import { publishedForms } from '../../features/forms/formsApi'
import type { DemoFacts } from '../../features/guest/feedback'
import { bankDone, bankNeed, DEMO_LIMIT_MS, type BankNeed, demoFacts, mmss, oneByOne, situationAt, situationChoices } from '../../features/guest/kioskDemo'
import { detailOf, SCENARIOS, storyFor, titleFor, type Scenario } from '../../features/guest/scenarios'
import { SITE_URL } from '../../features/guest/site'
import { useKioskDemo } from '../../features/guest/useKioskDemo'
import { branchStaff, FINISH_CLEAR_S, LANGUAGES_SOON, STILL_THERE_MS, WIPE_AFTER_S, type KioskStaff } from '../../features/kiosk/kiosk'
import { howOf, RATINGS, stepOf, useVisit, type Rating } from '../../features/kiosk/measure'
import { ANYONE_WORDS, COMPLAINT_WORDS } from '../../features/kiosk/spokenChoice'
import { useReadAloud, type ReadScreen } from '../../features/kiosk/useReadAloud'
import { linesFor, type Language } from '../../features/language/lines'
import { canListen } from '../../features/voice/useVoice'
import type { AssistedRequest, Workflow } from '../../types'
import PrivacyNote from '../atoms/PrivacyNote'
import TurnLine, { type LiveState } from '../atoms/TurnLine'
import DemoFeedback from '../molecules/DemoFeedback'
import { DetailStrip, SituationCard } from '../molecules/DemoSituation'
import KioskForm from '../molecules/KioskForm'
import KioskRating from '../molecules/KioskRating'
import KioskSound from '../molecules/KioskSound'
import ChatPanel, { type Outbox } from '../organisms/ChatPanel'
import DemoBankView from '../organisms/DemoBankView'
import { DemoComplete, FeedbackDialog } from '../organisms/DemoEnd'
import PrintSheet from '../organisms/PrintSheet'
import { LeaveKiosk } from './KioskScreen'

// The branch kiosk, Design B (one conversation): no separate screens. The welcome is Assisa's own
// greeting, set large, with one tap to start in English or Pidgin. Then she asks what they came for
// (skipped when there is only one form), reading the answers aloud one by one, with big answers to
// tap under her question, or they say it. The customer's answer stays in the thread as their reply,
// and tapping it asks again. The bank's form shows as soon as they choose it, she says so, and the
// conversation goes on in the same thread, speaking from the start with typing always there. After
// the read-back: who is attending to them (skipped when only one staff member is on duty), then the
// reference, and a clean slate. Walking away hides everything at once, then wipes it.
//
// `demo` ("Try the demo" at …/try): no staff sign-in, and nothing saved. Her first question is which
// made-up situation to play (or their own words), read aloud and sayable, with its details. After the
// read-back and her checks, the visitor steps behind the counter as the bank's staff member (the ID,
// her case, the refund), then back to the customer, who hears how it ended. Then the feedback and the
// result. The kiosk's A/B counts never include it.

type Stage = 'welcome' | 'thread' | 'staff' | 'finish' | 'bank'
/** One line Assisa says, with a smaller line under it. */
type Said = { text: string; sub?: string }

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
  pen: <path fill="currentColor" d="M4 17.3V20h2.7l8-8L12 9.3l-8 8ZM18.7 7.9a1 1 0 0 0 0-1.4l-1.2-1.2a1 1 0 0 0-1.4 0L14.9 6.5l2.6 2.6 1.2-1.2Z" />,
  restart: <path fill="currentColor" d="M12 5V2L7 6l5 4V7a6 6 0 1 1-6 6H4a8 8 0 1 0 8-8Z" />,
  arrow: <path fill="currentColor" d="M13.2 5.3 11.8 6.7 16.1 11H4v2h12.1l-4.3 4.3 1.4 1.4L20 12l-6.8-6.7Z" />,
  lock: <path fill="currentColor" d="M17 9V7a5 5 0 0 0-10 0v2H5v12h14V9h-2ZM9 7a3 3 0 0 1 6 0v2H9V7Zm4 9.7V19h-2v-2.3a2 2 0 1 1 2 0Z" />,
  id: <path fill="currentColor" d="M2 5h20v14H2V5Zm2 2v10h16V7H4Zm4 2a2 2 0 1 1 0 4 2 2 0 0 1 0-4Zm-3 6.5C5 14.1 6.6 13.5 8 13.5s3 .6 3 2V16H5v-.5ZM13 9h5v1.5h-5V9Zm0 3h5v1.5h-5V12Z" />,
  close: <path fill="currentColor" d="m6.4 5 5.6 5.6L17.6 5 19 6.4 13.4 12l5.6 5.6-1.4 1.4-5.6-5.6L6.4 19 5 17.6l5.6-5.6L5 6.4 6.4 5Z" />,
  exit: <path fill="currentColor" d="M5 3h9v2H7v14h7v2H5V3Zm11.2 4.3L21 12l-4.8 4.7-1.4-1.4 2.3-2.3H10v-2h7.1l-2.3-2.3 1.4-1.4Z" />,
  desk: <path fill="currentColor" d="M12 2a4 4 0 1 1 0 8 4 4 0 0 1 0-8ZM5 13h14l2 4v2h-2v3h-2v-3H7v3H5v-3H3v-2l2-4Z" />,
  tick: <path fill="currentColor" d="m9.5 16.2-4.2-4.2-1.4 1.4 5.6 5.6L21.1 7.4 19.7 6 9.5 16.2Z" />,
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

/** The demo: what happens after "Get started with Assisa" (the onboarding, outside the kiosk). */
export type KioskDemo = { onGetStarted: (played?: string) => void }

/** The demo turns to the bank's side by itself after this long, once a refund waits for a person. */
const TURN_S = 8

export default function KioskB({ onLeave, onNext, demo }: { onLeave: () => void; onNext: (lang: Language) => void; demo?: KioskDemo }) {
  const { session, forms, requests, startKiosk, wipe, patch, say: sayTo } = useStore()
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
  // The demo has the bank's complaint form only.
  const choices = demo ? [WORKFLOW] : [WORKFLOW, ...publishedForms(forms)]
  // Who is attending to them is asked only when more than one staff member is on duty.
  const askStaff = staffList.length > 1

  // ── The demo's own parts (none at a real kiosk) ──
  // The made-up situation: undefined until chosen; null for "Use my own words".
  const [scenario, setScenario] = useState<Scenario | null>()
  // Tap-to-answer: a detail sent as if typed.
  const [outbox, setOutbox] = useState<Outbox>()
  const sayForMe = useCallback((text: string) => setOutbox((o) => ({ text, id: (o?.id ?? 0) + 1 })), [])
  // Back from the bank's side: the messages up to here were already heard.
  const [seenUpTo, setSeenUpTo] = useState(0)
  const [played, setPlayed] = useState(false)
  // What the bank's side was opened for (it stays so while there: a refund decided is still that).
  const [bankFor, setBankFor] = useState<BankNeed>()
  // The customer was told how it ended (or the visitor finished): the demo's end.
  const [told, setTold] = useState<string | false>(false)
  const [endShown, setEndShown] = useState(false)
  const [endClosed, setEndClosed] = useState(false)
  const [feedbackSent, setFeedbackSent] = useState(false)
  const [feedbackOpen, setFeedbackOpen] = useState(false)
  const run = useKioskDemo(request, !!demo)
  const need = demo && request ? bankNeed(request) : undefined
  const ended = !!demo && (!!told || run.out)

  useEffect(() => {
    if (session && !demo) void branchStaff(session).then(setStaffList)
  }, [session, demo])

  // The form question is open: what they came for, not answered yet. In the demo: which situation.
  const asking = stage === 'thread' && !id && !form
  // The demo is never counted with the branch's visits.
  const measure = useVisit('B', demo ? 'welcome' : stage === 'thread' ? (id ? stepOf('chat', request) : 'form') : stage === 'bank' ? 'welcome' : stage, { lang, how: howOf(request) })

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
    setScenario(undefined)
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
  // Not in the demo once the form is confirmed (the visitor reads the case, and the bank's side).
  const lastActive = useRef(0)
  const touch = () => {
    lastActive.current = Date.now()
  }
  const chatLength = request ? request.chat.length + (request.pending ? 1 : 0) : 0
  const confirmed = request?.phase === 'confirmed'
  const watching = (stage === 'thread' || stage === 'staff') && !(demo && (confirmed || ended))
  useEffect(() => {
    lastActive.current = Date.now()
  }, [chatLength, stage, asking])
  useEffect(() => {
    if (!watching || away) return
    const timer = window.setInterval(() => {
      if (Date.now() - lastActive.current > STILL_THERE_MS) setAway(true)
    }, 1000)
    return () => window.clearInterval(timer)
  }, [watching, away])

  /** One tap on the welcome: the language, and straight on (to the form when there is only one). */
  const start = (l: Language) => {
    setLang(l)
    setStage('thread')
    if (choices.length === 1 && !demo) setForm(choices[0])
  }
  const pick = (f: Workflow) => {
    setGreeted(true)
    setExplained(undefined)
    setForm(f)
  }
  /** The demo: a made-up situation (or their own words), and the bank's form with it. */
  const pickSituation = (s: Scenario | null) => {
    setScenario(s)
    pick(WORKFLOW)
  }
  /** Tap their answer: the question again. */
  const change = () => {
    if (id) return
    setGreeted(true)
    setExplained(undefined)
    setForm(undefined)
    setFormOpen(false)
    setScenario(undefined)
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
  // A complaint Assisa looks into: she finishes (a few seconds) before the screen moves on, so the
  // ticket is ready to show. Never more than half a minute. (The demo goes to the bank's side instead.)
  const checking = request?.caseFile?.state === 'checking'
  useEffect(() => {
    if (demo || stage !== 'thread' || !confirmed || !id) return
    const t = window.setTimeout(() => {
      if (askStaff) return setStage('staff')
      // One staff member on duty (known only now): the form goes to them.
      if (staffList.length === 1 && !request?.assignedTo) patch(id, { assignedTo: staffList[0].name }, { actor: 'Kiosk', action: 'Sent to the staff member on duty', detail: staffList[0].name })
      setStage('finish')
    }, checking ? 30000 : 6000)
    return () => window.clearTimeout(t)
  }, [demo, stage, confirmed, id, askStaff, staffList, request?.assignedTo, patch, checking])
  /** Who is attending to them: the form goes to that staff member's queue (or to anyone). */
  const attend = (name?: string) => {
    if (id && name) patch(id, { assignedTo: name }, { actor: 'Kiosk', action: 'Chose who is attending', detail: name })
    setStage('finish')
  }

  // ── The demo: back from the bank's side ──
  /** Back at the kiosk: Assisa tells the customer how it ended (a decision is told by the store, as at
   *  a real desk; what she did alone, now that the ID is checked). Not done there: the bank waits. */
  const fromBank = () => {
    setStage('thread')
    if (!request || !bankDone(request)) return
    const c = request.caseFile
    const name = callName(request.values)
    const to = name ? `, ${name}` : ''
    if (bankFor === 'case' && c) {
      const line = outcomeLine(c, to, c.doneAt ?? Date.now(), linesFor(request.language))
      sayTo(request.id, line)
      setTold(line)
    } else if (bankFor === 'form') {
      const line = linesFor(request.language).demoToldPrint({ to })
      sayTo(request.id, line)
      setTold(line)
    } else setTold(request.chat.at(-1)?.text ?? ' ')
  }
  const finishNow = () => setTold(' ')
  // The end: the pop-up a moment after the customer is told, so they hear it first.
  useEffect(() => {
    if (!ended || endShown) return
    const t = window.setTimeout(() => setEndShown(true), run.out ? 600 : Math.min(9000, 2200 + (typeof told === 'string' ? told.length : 0) * 55))
    return () => window.clearTimeout(t)
  }, [ended, endShown, run.out, told])

  // "Start over" asks once more before clearing; the question goes after a few seconds.
  useEffect(() => {
    if (!sure) return
    const t = window.setTimeout(() => setSure(false), 4000)
    return () => window.clearTimeout(t)
  }, [sure])
  const startOver = () => {
    if (!sure) return setSure(true)
    // The demo: a fresh visit (its own id and counts).
    if (demo) return cleanSlate(id)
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
  // The demo's situation, said: the story, then the details (numbers one digit at a time).
  const situationSaid = scenario
    ? [T.demoYourSituation, storyFor(scenario, lang), T.demoDetailsSaid({ name: detailOf(scenario, 'Name'), phone: oneByOne(detailOf(scenario, 'Phone')), account: oneByOne(detailOf(scenario, 'Account')) }), T.demoTapHint]
    : scenario === null
      ? [T.demoOwnSaid]
      : []
  const now: ReadScreen | undefined = away
    ? { key: 'away', lang, say: [T.kioskAway, T.kioskAwaySub] }
    : asking && demo
      ? { key: 'situation', lang, say: [greeted ? '' : hello, T.demoPick], choices: situationChoices(lang), after: [T.demoPickSub, sayIt], onPick: (i) => pickSituation(situationAt(i)) }
      : asking
        ? { key: 'form', lang, say: [greeted ? '' : hello, T.kioskForm], choices: formChoices, after: [T.kioskFormSub, sayIt], onPick: (i) => pick(choices[i]) }
        : stage === 'thread' && form && !id
          ? { key: `here-${form.id}-${scenario?.id ?? scenario}`, lang, say: [greeted ? '' : hello, ...situationSaid, T.kioskFormHere, formWhere], onDone: (spoke) => setExplained(spoke ? 'spoke' : 'silent') }
          : stage === 'staff'
            ? { key: 'staff', lang, say: [T.kioskStaff], choices: staffChoices, after: [T.kioskStaffSub, sayIt], onPick: (i) => attend(staffList[i]?.name) }
            : stage === 'finish'
              ? { key: 'finish', lang, say: [request?.caseFile ? (assigned ? T.kioskCaseSaid({ staff: assigned }) : T.kioskCaseSaidDesk) : assigned ? T.kioskRefSaid({ staff: assigned }) : T.kioskRefSaidDesk, T.kioskEasy], choices: RATINGS.map((r) => ({ label: { easy: T.kioskEasyYes, okay: T.kioskEasyOkay, hard: T.kioskEasyHard }[r] })) }
              : undefined
  const reader = useReadAloud(now ?? { lang, say: [] })

  /** The demo: behind the counter, as the bank's staff member. What she said so far was heard. */
  const quiet = reader.quiet
  const toBank = useCallback(() => {
    if (!request || !need) return
    quiet()
    setSeenUpTo(request.chat.at(-1)?.id ?? 0)
    setPlayed(true)
    setBankFor(need)
    setFormOpen(false)
    setStage('bank')
  }, [request, need, quiet])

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
  const tile = (key: string, i: number, onClick: () => void, body: ReactNode, className = '') => (
    <button
      key={key}
      type="button"
      className={`kb-tile${className}${reader.lit === i ? ' is-said' : ''}`}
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
  // The demo's situations: the amount large, then what happened; their own words last, full width.
  const situationTiles = (
    <div key="t-situation" className="kb-tiles kd-sits" role="group" aria-label={T.demoPick}>
      {SCENARIOS.map((s, i) => tile(s.id, i, () => pickSituation(s), <>
        <span className="kd-amt">{s.amount}</span>
        <b>{titleFor(s, lang)}</b>
      </>, ' kd-sit'))}
      {tile('own', SCENARIOS.length, () => pickSituation(null), <>
        <span className="kb-glyph"><Svg>{Icon.pen}</Svg></span>
        <span className="kd-own-text">
          <b>{T.demoOwnTitle}</b>
          <small>{T.demoOwnSub}</small>
        </span>
      </>, ' kd-sit kd-own')}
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
  const chosen = demo ? (
    <>
      <Svg>{scenario ? Icon.complaint : Icon.pen}</Svg>
      <span>{scenario ? titleFor(scenario, lang) : T.demoOwnTitle}</span>
    </>
  ) : (
    <>
      <Svg>{form?.id === WORKFLOW.id ? Icon.complaint : Icon.form}</Svg>
      <span>{form?.name}</span>
    </>
  )
  const reply = !id ? (
    <button key="r-form" type="button" className="kb-me" onClick={change} title={T.kioskChangeTip}>
      {chosen}
      <span className="kb-chg">
        <Svg>{Icon.pen}</Svg>
        <b>{T.kioskChange}</b>
      </span>
    </button>
  ) : (
    <div key="r-form" className="kb-me">{chosen}</div>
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
  if (demo) {
    thread.push(say('q-situation', [{ text: T.demoPick, sub: T.demoPickSub }], asking))
    thread.push(asking ? situationTiles : reply)
    if (form && scenario) thread.push(say('situation', [{ text: T.demoYourSituation }], false, <SituationCard scenario={scenario} lang={lang} />))
    if (form && scenario === null) thread.push(say('situation', [{ text: T.demoOwnSaid }], false))
  } else if (choices.length > 1) {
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

  // The demo, under the conversation: the details to tap; then the turn to the bank's side; then the end.
  const facts: DemoFacts = demoFacts(request, scenario, lang, run.now)
  const feedback = <DemoFeedback demo={facts} sent={feedbackSent} onSent={() => setFeedbackSent(true)} />
  const demoHelp = demo && request && scenario && !ended ? <DetailStrip scenario={scenario} request={request} lang={lang} locked={run.out} onSay={sayForMe} /> : undefined
  const demoFoot = !demo || !request ? undefined : ended ? (
    <EndBar lang={lang} feedbackSent={feedbackSent} onResult={() => { setEndShown(true); setEndClosed(false) }} onFeedback={() => setFeedbackOpen(true)} />
  ) : need ? (
    <Handoff key={`${need}-${seenUpTo}`} lang={lang} need={need} again={played} onGo={toBank} onFinish={finishNow} />
  ) : confirmed ? (
    <p className="kd-wait" role="status">
      <i aria-hidden="true" />
      {T.caseTitle}
    </p>
  ) : undefined

  return (
    <div className={`kiosk kb${demo ? ' is-demo' : ''}`} onPointerDown={touch} onKeyDown={touch}>
      {stage !== 'bank' && (
        <header className="kiosk-bar kb-bar">
          <span className="kiosk-mark" aria-hidden="true">A</span>
          <span className="kiosk-bank">
            <b>{demo ? 'Demo branch' : session?.branch}</b>
            <small>Assisa</small>
          </span>
          {demo && <DemoClock msLeft={run.msLeft} messagesLeft={run.messagesLeft} started={!!run.startedAt && !run.finished} />}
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
              <button type="button" className={`kb-tool${sure ? ' is-sure' : ''}`} onClick={startOver} aria-label={sure ? T.kioskStartOverSure : T.kioskStartOver} data-tip={sure ? undefined : T.kioskStartOver}>
                <Svg>{Icon.restart}</Svg>
                <span>{sure ? T.kioskStartOverSure : T.kioskStartOver}</span>
              </button>
            )}
            {demo ? (
              <a className="kb-tool kd-exit" href={SITE_URL} aria-label="Leave the demo" data-tip="Leave the demo, back to the site">
                <Svg>{Icon.exit}</Svg>
                <span>Exit</span>
              </a>
            ) : (
              <button type="button" className="kiosk-staff" onClick={() => setLeaving(true)}>Staff</button>
            )}
          </span>
        </header>
      )}

      <main className="kiosk-view kb-view">
        {stage === 'welcome' && <Welcome onStart={start} demo={!!demo} />}

        {stage === 'thread' && !away && (
          <div className={`kb-body${form ? ' has-form' : ''}${formOpen ? ' is-form-open' : ''}${seenUpTo ? ' kd-returned' : ''}`}>
            <div className="kb-thread">
              {request ? (
                <ChatPanel request={request} lead={<div className="kb-col is-past">{thread}</div>} locked={!!demo && run.out} outbox={outbox} help={demoHelp} footer={demoFoot} seenUpTo={seenUpTo} />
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

        {/* The demo: the visitor steps behind the counter. */}
        {stage === 'bank' && request && bankFor && <DemoBankView request={request} need={bankFor} onBack={fromBank} />}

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

      {demo && request && endShown && !endClosed && (
        <DemoComplete
          request={request}
          finished={run.finished}
          caseFile={request.caseFile}
          details={facts.details}
          messages={run.sent}
          taken={run.taken}
          played={played}
          feedback={feedback}
          feedbackSent={feedbackSent}
          onStart={() => demo.onGetStarted(scenario?.title)}
          onClose={() => setEndClosed(true)}
        />
      )}
      {demo && feedbackOpen && !(endShown && !endClosed) && (
        <FeedbackDialog sent={feedbackSent} onClose={() => setFeedbackOpen(false)}>
          {feedback}
        </FeedbackDialog>
      )}
      {/* What "Save the form as PDF" prints: the filled form, attached straight to <body>. */}
      {demo && request && ended && createPortal(<div className="print-root"><PrintSheet request={request} /></div>, document.body)}
    </div>
  )
}

/** The demo's own clock, beside the branch's name: "Demo", then the time left once they start. */
function DemoClock({ msLeft, messagesLeft, started }: { msLeft: number; messagesLeft: number; started: boolean }) {
  const ring = 2 * Math.PI * 15
  const low = started && msLeft < 60000
  const tip = started ? `${mmss(msLeft)} and ${messagesLeft} message${messagesLeft === 1 ? '' : 's'} left in the demo` : 'A demo of the branch kiosk, with made-up details'
  return (
    <span className={`kd-pill${low ? ' is-low' : ''}`} role="timer" aria-label={tip} data-tip={tip}>
      {started && (
        <svg viewBox="0 0 36 36" aria-hidden="true">
          <circle cx="18" cy="18" r="15" className="kd-ring-track" />
          <circle cx="18" cy="18" r="15" className="kd-ring" strokeDasharray={ring} strokeDashoffset={ring * (1 - msLeft / DEMO_LIMIT_MS)} />
        </svg>
      )}
      <b>Demo</b>
      {started && <span aria-hidden="true">{mmss(msLeft)}</span>}
    </span>
  )
}

/** The case is ready: "Now see what the bank sees". A refund waiting for a person turns by itself. */
function Handoff({ lang, need, again, onGo, onFinish }: { lang: Language; need: 'approve' | 'case' | 'form'; again: boolean; onGo: () => void; onFinish: () => void }) {
  const T = linesFor(lang)
  const auto = need === 'approve' && !again
  return (
    <div className={`kd-handoff is-${need}`} role="region" aria-label={T.demoToBank}>
      <span className="kd-ho-mark" aria-hidden="true">
        <Svg>{Icon.desk}</Svg>
      </span>
      <span className="kd-ho-text">
        <b>{again ? T.demoBackToBank : T.demoToBank}</b>
        <small>{need === 'approve' ? T.demoToBankWaiting : need === 'case' ? T.demoToBankAlone : T.demoToBankForm}</small>
      </span>
      <span className="kd-ho-actions">
        <button type="button" className="kd-go" onClick={onGo}>
          {T.demoToBankGo}
          <Svg>{Icon.arrow}</Svg>
        </button>
        {auto ? <Turning lang={lang} onEnd={onGo} /> : need !== 'approve' && (
          <button type="button" className="kd-skip" onClick={onFinish}>{T.demoFinishNow}</button>
        )}
      </span>
    </div>
  )
}

function Turning({ lang, onEnd }: { lang: Language; onEnd: () => void }) {
  const left = useCountdown(TURN_S, onEnd)
  return (
    <span className="kd-turning" aria-live="off">
      <Dial left={left} total={TURN_S} />
      {linesFor(lang).demoTurning({ seconds: left })}
    </span>
  )
}

/** The demo is over: the result, and feedback, one tap away. */
function EndBar({ lang, feedbackSent, onResult, onFeedback }: { lang: Language; feedbackSent: boolean; onResult: () => void; onFeedback: () => void }) {
  const T = linesFor(lang)
  return (
    <div className="kd-endbar" role="region" aria-label={T.demoFinished}>
      <span className="kd-end-tick" aria-hidden="true">
        <Svg>{Icon.tick}</Svg>
      </span>
      <b>{T.demoFinished}</b>
      <span className="kd-ho-actions">
        <button type="button" className="kd-go" onClick={onResult}>
          {T.demoSeeResult}
          <Svg>{Icon.arrow}</Svg>
        </button>
        {!feedbackSent && <button type="button" className="kd-skip" onClick={onFeedback}>Give feedback</button>}
      </span>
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
 *  start, each button in its own language. She says nothing here (a busy hall). The demo says it is
 *  one, and that its details are made up. */
function Welcome({ onStart, demo }: { onStart: (lang: Language) => void; demo: boolean }) {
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
        {demo && (
          <p className="kd-wdemo">You’re a bank customer at the branch kiosk. Then you’ll see the staff side.</p>
        )}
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
        {demo && <PrivacyNote className="kd-privacy">Use made-up details only. We don’t save your conversation, but what you say is sent to OpenAI to be understood.</PrivacyNote>}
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
