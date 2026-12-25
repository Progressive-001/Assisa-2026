import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { useStore } from '../../app/store'
import { WORKFLOW } from '../../data/workflow'
import { callName, partOfDay } from '../../features/assistant/agent'
import { bankConnected } from '../../features/bank/connected'
import { kioskEnding } from '../../features/case/investigateHere'
import { needsDesk } from '../../features/case/caseRules'
import { publishedForms } from '../../features/forms/formsApi'
import type { DemoFacts } from '../../features/guest/feedback'
import { DEMO_PERSON, limitsFor, loadDemoForms, questionsIn, useDemoForms } from '../../features/guest/demoForms'
import { formFirstDefinition } from '../../features/guest/formFirstForm'
import { SAMPLE_FORM } from '../../data/sampleForm'
import { REOPENS, reopens } from '../../features/guest/formAddress'
import { formFirstSelectionHref, saveFormFirstHandoff } from '../../features/guest/formFirst'
import { complaintHandover } from '../../features/guest/complaintHandover'
import { keepSpent } from '../../features/guest/spent'
import { bankDone, bankNeed, cameForChoicesWithUpload, type BankNeed, demoFacts, madeUpDetails, situationAt, situationChoices } from '../../features/guest/kioskDemo'
import type { OwnForm } from '../../features/guest/demoForms'
import OwnFormUpload from '../molecules/OwnFormUpload'
import { SCENARIOS, storyFor, titleFor, type Scenario } from '../../features/guest/scenarios'
import { exitUrl, SITE_URL } from '../../features/guest/site'
import { useKioskDemo } from '../../features/guest/useKioskDemo'
import { branchStaff, type KioskStaff } from '../../features/kiosk/kiosk'
import { leftAlone } from '../../features/kiosk/stillThere'
import { howOf, RATINGS, stepOf, useVisit } from '../../features/kiosk/measure'
import { ANYONE_WORDS, COMPLAINT_WORDS } from '../../features/kiosk/spokenChoice'
import { useReadAloud, type ReadScreen } from '../../features/kiosk/useReadAloud'
import { linesFor, type Language } from '../../features/language/lines'
import { soundAllowed } from '../../features/voice/tts/player'
import { useVoiceSettings } from '../../features/voice/settings'
import { voiceOffered } from '../../features/voice/useVoice'
import type { Workflow } from '../../types'
import TurnLine, { type LiveState } from '../atoms/TurnLine'
import DemoFeedback from '../molecules/DemoFeedback'
import { DetailsButton, DetailStrip, SituationCard } from '../molecules/DemoSituation'
import YourDetails from '../molecules/YourDetails'
import PointTag from '../atoms/PointTag'
import KioskForm from '../molecules/KioskForm'
import KioskMenu from '../molecules/KioskMenu'
import { KioskHelp, KioskSending, KioskUnsent } from '../molecules/KioskSend'
import ChatPanel, { type Outbox } from '../organisms/ChatPanel'
import { welcomeSaid } from '../../features/kiosk/welcomeSaid'
import DemoBankView from '../organisms/DemoBankView'
import { DemoComplete, FeedbackDialog } from '../organisms/DemoEnd'
import PrintSheet from '../organisms/PrintSheet'
import { LeaveKiosk } from './KioskScreen'
import { Away } from './kiosk/Away'
import { DemoClock } from './kiosk/DemoClock'
import { EndBar } from './kiosk/EndBar'
import { Finish } from './kiosk/Finish'
import { Handoff } from './kiosk/Handoff'
import { useWide } from './kiosk/hooks'
import { Icon } from './kiosk/icons'
import { Svg } from './kiosk/Svg'
import { Now } from './kiosk/Now'
import { initials, KIOSK_POINT_MS, reduceMotion, type Said, type Stage } from './kiosk/shared'
import { StaffChoice } from './kiosk/StaffChoice'
import { usePaperFollow } from './kiosk/usePaperFollow'
import { useSendState } from './kiosk/useSendState'
import { LangPick, type PeekChoice, type PeekSits } from './kiosk/PeekWelcome'
import { Welcome } from './kiosk/Welcome'

// The screen's parts live in ./kiosk; these are re-exported so the imports elsewhere stay as they were.
export { Away, DemoClock, Finish, StaffChoice }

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







/** The demo: what happens after "Get started with Assisa" (the onboarding, outside the kiosk).
 *  `selfPlaying`: the website's walkthrough, which plays this screen by itself, in a loop, and makes
 *  no paid call. It is not a visitor's demo: it spends none of their allowance and is never stopped
 *  by it (it used to use it up, and then lock itself part-way through a later loop). */
export type KioskDemo = { onGetStarted: (played?: string) => void; selfPlaying?: boolean }


export default function KioskB({ onLeave, onNext, demo, onOpenForm }: { onLeave: () => void; onNext: (lang: Language) => void; demo?: KioskDemo; onOpenForm?: (formId?: string, initialForm?: unknown, language?: Language, situation?: string) => void }) {
  const { session, forms, requests, startKiosk, wipe, patch, setValue, say: sayTo, saving, retrySave } = useStore()
  const [stage, setStage] = useState<Stage>('welcome')
  const [lang, setLang] = useState<Language>('en')
  const [form, setForm] = useState<Workflow>()
  const [id, setId] = useState<string>()
  const [away, setAway] = useState(false)
  // "Get a staff member": the form is hidden while they fetch one, and kept for when they are back.
  const [helping, setHelping] = useState(false)
  const [leaving, setLeaving] = useState(false)
  // The form is shown beside the conversation, always, on a screen wide enough for both. On a phone
  // there is room for one at a time, so the screen follows the work instead of asking a visitor to
  // press "Form" at the right moment: it turns to the paper while an answer is being written into it,
  // and back to the conversation while she is talking. `pinned` is the Form button, held until the
  // visitor closes it — a deliberate look at the whole sheet.
  const [pinned, setPinned] = useState(false)
  /*
   * "This one": what Assisa tells the customer to tap on the kiosk's own screens lights up as she
   * says it, with a small tag (features/assistant/pointAt.ts does the same in the conversation):
   * Start, when the demo's welcome says "Tap Start"; on a phone, the Form button, when she says
   * "Here is your form" (the line under it says to tap Form). Until it is used; Form settles by
   * itself after a while. (The demo's made-up answer lights up whenever it appears: DetailStrip.)
   */
  const [point, setPoint] = useState<'start' | 'form' | null>(null)
  const pointAtNow = setPoint
  useEffect(() => {
    if (!point || point === 'start') return
    const t = window.setTimeout(() => setPoint((p) => (p === point ? null : p)), KIOSK_POINT_MS)
    return () => window.clearTimeout(t)
  }, [point])
  const showForm = (open: boolean | ((was: boolean) => boolean)) => {
    setPoint((p) => (p === 'form' ? null : p))
    setPinned(open)
  }
  const [sure, setSure] = useState(false)
  const [staffList, setStaffList] = useState<KioskStaff[]>([])
  // Assisa has said the form is here (aloud, or the sound is off), so the conversation starts.
  const [explained, setExplained] = useState<'spoke' | 'silent'>()
  // It is her turn in the conversation (she has lines still to say): no screen moves on under her.
  const [herTurn, setHerTurn] = useState(false)
  // She says who she is once, on the first turn she reads.
  const [greeted, setGreeted] = useState(false)
  const wide = useWide()
  const request = requests.find((r) => r.id === id)
  const T = linesFor(lang)
  const { turned, setTurned, showPaper } = usePaperFollow(request, form)
  // The sheet is what the screen shows: held open by the visitor, or turned to while writing.
  const paperUp = pinned || showPaper
  // The demo: the complaint (with made-up situations) and one synthetic default form. Institution
  // forms are private, and a visitor's upload goes straight to their own form-first session.
  const demoForms = useDemoForms()
  useEffect(() => {
    // The landing-page stage supplies the synthetic example in its bundle. It must not depend on the
    // /try API being present on the marketing site; the visitor-driven /try demo still loads its forms.
    if (demo && !demo.selfPlaying) loadDemoForms()
  }, [demo?.selfPlaying, !!demo])
  // Warm the cache for visitor-driven /try only. The landing stage hands its bundled form directly.
  useEffect(() => {
    const form = demo && !demo.selfPlaying ? demoForms.forms[0] : undefined
    if (!form) return
    void fetch(`/api/demo/forms/${encodeURIComponent(form.id)}/form-first`).catch(() => undefined)
  }, [demo?.selfPlaying, !!demo, demoForms.forms])
  // The upload box's own file picker, opened from here: when a visitor says "upload my own form"
  // (or the box is out of reach), the box opens the chooser itself.
  const [openOwnForm, setOpenOwnForm] = useState(0)
  const askForOwnForm = () => setOpenOwnForm((n) => n + 1)
  /**
   * The form is chosen: the visitor goes to the screen that gives it the whole screen (the form-first
   * app: its camera, its cursor, its nine steps), whichever form it is — the bank's example, a
   * published one, or their own upload, just read. It is asked for there by id.
   */
  const handOver = (formId?: string, initialForm?: unknown, situation?: string, language: Language = lang) => {
    if (onOpenForm) {
      // What the feedback names: the situation's title, "Own words", or the form's title (our own list).
      // (`language`: a pill on the /try welcome starts and hands over in one tap, before `lang` is set.)
      onOpenForm(formId, initialForm, language, situation ?? (formId ? choices.find((c) => c.id === formId)?.name : undefined))
      return
    }
    const href = formFirstSelectionHref(formId)
    if (href) window.location.assign(href)
  }
  const bankForms = demo ? (demo.selfPlaying ? [SAMPLE_FORM] : demoForms.forms) : []
  const tookOwnForm = (own: OwnForm, pages: Array<{ type: string; data: string; preview?: string }>) => {
    // Hand the read form and its exact pages to the next screen in this tab. Do not depend on a
    // serverless instance remembering the upload between requests.
    // This screen is mounted in the same React tree, so give it the already-read form and exact page
    // images directly. No storage round-trip or second network request before the visitor sees it.
    const directForm = formFirstDefinition(
      own.form,
      // Only a picture is a page: a Word file has none, so its form is the extra pages alone (never a broken image).
      pages.filter((page) => page.type.startsWith('image/')).map((page) => ({ kind: 'image' as const, url: `data:${page.type};base64,${page.data}` })),
      undefined,
      { includeCustomerName: true, nameInParts: true },
    )
    if (!onOpenForm) saveFormFirstHandoff(own.form, pages)
    handOver(own.form.id, directForm, own.form.name)
    // Straight into it: they uploaded the form to try it, not to look at a tile.
    setScenario(null)
    pick(own.form)
  }
  const choices = demo ? [WORKFLOW, ...bankForms] : [WORKFLOW, ...publishedForms(forms)]
  /** The demo, on one of the bank's own forms (not the complaint). */
  const ownForm = demo && form && form.id !== WORKFLOW.id ? form : undefined
  // A longer form gets enough messages and minutes for its questions.
  const limits = useMemo(() => limitsFor(ownForm), [ownForm])
  // Who is attending to them is asked only when more than one staff member is on duty.
  const askStaff = staffList.length > 1

  // ── The demo's own parts (none at a real kiosk) ──
  // The made-up situation: undefined until chosen; null for "Use my own words".
  const [scenario, setScenario] = useState<Scenario | null>()
  // Tap-to-answer: a detail sent as if typed.
  const [outbox, setOutbox] = useState<Outbox>()
  // It answers the question that is open when it is tapped (the last message then), and no other:
  // an answer tapped earlier is never sent again (features/guest/outbox.ts).
  const lastMessage = useRef(0)
  const lastMessageNow = request?.chat.at(-1)?.id ?? 0
  useEffect(() => {
    lastMessage.current = lastMessageNow
  }, [lastMessageNow])
  const sayForMe = useCallback((text: string) => setOutbox((o) => ({ text, id: (o?.id ?? 0) + 1, at: lastMessage.current })), [])
  // All the made-up details, opened from the small button in the typing row.
  const [detailsOpen, setDetailsOpen] = useState(false)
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
  const run = useKioskDemo(request, !!demo, limits, !demo?.selfPlaying)
  // The demo's welcome is said aloud, as soon as the browser lets a page make sound (at once when it
  // does; otherwise at the first tap or key anywhere). `hear`: how many times she was asked to say it.
  const [hear, setHear] = useState(0)
  // She says it in English, then in Pidgin (the screen shows the one she is speaking).
  const [greetLang, setGreetLang] = useState<Language>('en')
  // She said the whole welcome, so she doesn't say who she is again after "Start in English".
  const [welcomed, setWelcomed] = useState<Record<Language, boolean>>({ en: false, pcm: false })
  // She is saying it now (from her first word to her last; steady between her lines).
  const [greeting, setGreeting] = useState(false)
  const sayWelcome = useCallback((lang: Language = 'en') => {
    setHear((n) => n + 1)
    setGreetLang(lang)
    setGreeting(true)
  }, [])
  // The demo at /try (not the website's walkthrough of it) opens on the pills of design F.
  const peek = !!demo && !demo.selfPlaying
  // A pill on the welcome opened the file picker: she does not read the question over it.
  const [quietAsk, setQuietAsk] = useState(false)
  // The English / Pidgin switch of the /try welcome sits in the top bar: this is the place it is drawn in.
  const [langSlot, setLangSlot] = useState<HTMLElement | null>(null)
  const need = demo && request ? bankNeed(request) : undefined
  const ended = !!demo && (!!told || run.out)

  useEffect(() => {
    if (session && !demo) void branchStaff(session).then(setStaffList)
  }, [session, demo])

  // The form question is open: what they came for, not answered yet.
  const asking = stage === 'thread' && !id && !form
  // The demo's second question, after "a money problem": which made-up situation.
  const picking = !!demo && stage === 'thread' && !id && form?.id === WORKFLOW.id && scenario === undefined
  // /try wears its own dark look on every step before the form screen: the welcome, and the two a pill
  // can land on (which made-up situation; the upload of their own form).
  const darkStep = peek && (stage === 'welcome' || asking || picking)
  // The upload pill lands on the upload step alone (not on the list of tiles it sits under).
  const ownOnly = !!demo && quietAsk && asking
  // The demo is never counted with the branch's visits.
  const measure = useVisit('B', demo ? 'welcome' : stage === 'thread' ? (id ? stepOf('chat', request) : 'form') : stage === 'bank' ? 'welcome' : stage, { lang, how: howOf(request) })

  const reset = useCallback(() => {
    setStage('welcome')
    setLang('en')
    setForm(undefined)
    setId(undefined)
    setAway(false)
    setHelping(false)
    setPinned(false)
    setSure(false)
    setExplained(undefined)
    setGreeted(false)
    setScenario(undefined)
    setQuietAsk(false)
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

  // Walking away: no touch, typing, voice or conversation for a while → hide everything at once and
  // ask (the watch itself is further down, once it is known whether she is speaking).
  // Not in the demo once the form is confirmed (the visitor reads the case, and the bank's side).
  const lastActive = useRef(0)
  // The customer's own voice is being heard in the conversation.
  const [heard, setHeard] = useState(false)
  const touch = () => {
    lastActive.current = Date.now()
  }
  const chatLength = request ? request.chat.length + (request.pending ? 1 : 0) : 0
  const confirmed = request?.phase === 'confirmed'
  const watching = (stage === 'thread' || stage === 'staff') && !(demo && (confirmed || ended))
  useEffect(() => {
    lastActive.current = Date.now()
  }, [chatLength, stage, asking, picking])

  // Nothing left of the demo's allowance, before a conversation has begun: the welcome says so, with
  // when it is back and what to do meanwhile, instead of a Start that leads to a locked box.
  const spentOut = !!demo && !id && run.demosLeft === 0
  useEffect(() => {
    // (Her recorded welcome says "You get two demos. Tap Start": not said when neither is true.)
    if (!demo || stage !== 'welcome' || hear || spentOut) return
    let live = true
    // (/try: in the language its welcome is showing. The branch kiosk: English first, as ever.)
    const go = () => live && sayWelcome(peek ? greetLang : undefined)
    // A tap on a button is its own answer ("Start" goes on; the speaker says it).
    const touched = (e: Event) => {
      if (!(e.target instanceof Element && e.target.closest('button, a'))) go()
    }
    void soundAllowed().then((ok) => ok && go())
    window.addEventListener('pointerdown', touched)
    window.addEventListener('keydown', touched)
    return () => {
      live = false
      window.removeEventListener('pointerdown', touched)
      window.removeEventListener('keydown', touched)
    }
  }, [demo, stage, hear, sayWelcome, spentOut, peek, greetLang])

  /** One tap on the welcome: the language, and straight on (to the form when there is only one).
   *  A pill of the /try welcome has chosen already (`chosen`), so nothing is picked for it: with the
   *  forms list still empty, "Upload your own form" must not turn into the money question. */
  const start = (l: Language, chosen = false) => {
    setPoint(null)
    setLang(l)
    setStage('thread')
    if (welcomed[l]) setGreeted(true)
    if (!chosen && choices.length === 1) setForm(choices[0])
  }
  /**
   * The language, changed from the menu at any point (the kiosk, and the demo of it). The words on
   * the screen follow at once; and so does Assisa: before the conversation she reads her open
   * question again in it (useReadAloud), and during it the conversation itself changes language,
   * so she asks what she was asking again in the one they chose (requestOps: inLanguage). It used
   * to change the labels only, and she went on in the first language.
   */
  const changeLanguage = (l: Language) => {
    setPoint(null)
    setLang(l)
    if (id && request && (request.language ?? 'en') !== l) patch(id, { language: l }, { actor: 'Kiosk', action: 'Changed the language', detail: l === 'pcm' ? 'Pidgin' : 'English' })
  }
  const pick = (f: Workflow) => {
    setGreeted(true)
    setExplained(undefined)
    setForm(f)
  }
  /** The demo, after "a money problem": a made-up situation, or their own words. */
  const pickSituation = (_s: Scenario | null) => {
    // The situation chosen: the complaint form on the form screen, with its made-up details offered
    // as the answers. Their own words (null) offers none: no question has a one-tap answer.
    if (demo) return handOver(WORKFLOW.id, complaintHandover(_s), _s ? _s.title : 'Own words')
    setGreeted(true)
    setExplained(undefined)
    setScenario(_s)
  }
  /** The demo's synthetic example form, filled with made-up details to answer with. */
  const pickBankForm = (f: Workflow, language?: Language) => {
    // The demo's selectable example is already in this bundle. Hand it over with its actual page
    // drawings rather than making the visitor wait for a second server lookup.
    if (demo) {
      // A money problem: first which made-up situation, then the complaint form itself.
      if (f.id === WORKFLOW.id) {
        setScenario(undefined)
        return pick(f)
      }
      if (reopens(f.id)) return handOver(f.id, REOPENS[f.id](), undefined, language)
      return handOver(f.id, undefined, undefined, language)
    }
    setScenario(null)
    pick(f)
  }
  /** Tap the situation they chose: that question again. */
  const changeSituation = () => {
    if (id) return
    setGreeted(true)
    setExplained(undefined)
    setPinned(false)
    setScenario(undefined)
  }
  /** Tap their answer: the question again (the demo with only the complaint: its situations). */
  const change = () => {
    if (id) return
    changeSituation()
    if (choices.length > 1) setForm(undefined)
  }
  /** The conversation: speaking from the start (typing is always there), or typing if the tablet
   *  can't listen, or can't follow the customer's language where listening stays on the device
   *  (Nigerian Pidgin in Bank Privacy Mode: voiceOffered). With one staff member on duty, the form
   *  goes to them. */
  const begin = useCallback(
    (f: Workflow) => {
      const only = staffList.length === 1 ? staffList[0].name : undefined
      // The made-up person is NOT written onto the form up front. Assisa asks for each detail in
      // turn, and the demo offers that person's answer to tap (DetailStrip): the visitor watches
      // the form fill in, one question and one tap at a time, which is the thing worth showing. A
      // form that arrives already full shows nothing being filled in.
      const made = startKiosk({ formId: f.id, language: lang, choice: voiceOffered(lang) ? 'voice-or-text' : 'text-touch', staff: only, met: true })
      if (made) setId(made)
    },
    [staffList, startKiosk, lang, demo, scenario, setValue],
  )
  // She says the form is here, then the conversation goes on by itself (no tap).
  useEffect(() => {
    if (stage !== 'thread' || id || !form || !explained) return
    const t = window.setTimeout(() => begin(form), explained === 'spoke' ? 500 : 4000)
    return () => window.clearTimeout(t)
  }, [stage, id, form, explained, begin])

  const { sent, unsentFor, sendAgain } = useSendState({ demo: !!demo, confirmed, id, saving, sayTo, retrySave, lang })

  // Then: Assisa thanks them, then who is attending to them, then the reference.
  // A complaint Assisa looks into: she finishes (a few seconds) before the screen moves on, so the
  // ticket is ready to show. Never more than half a minute. (The demo goes to the bank's side instead.)
  // And never while she is still speaking: the screen moves on a few seconds after her last word
  // (it used to move 6 seconds after "yes", whatever she was still saying). A voice that can't
  // finish doesn't hold the kiosk for ever: after a minute and a half it moves on anyway.
  const checking = request?.caseFile?.state === 'checking'
  // The last screen says she looked into it, and shows a ticket, only where that can be true: with a
  // bank's own systems connected. Otherwise the form is with the staff, under its own reference.
  const looked = !!request && kioskEnding(request, { guest: !!demo, bankConnected: bankConnected() }) === 'case'
  // Logged for the bank to look into, and nothing needs their ID: no desk, so no "go to … with your ID".
  const canGo = looked && !needsDesk(request?.caseFile)
  const [heldLongFor, setHeldLongFor] = useState<string>()
  useEffect(() => {
    if (!confirmed || !herTurn || !id) return
    const t = window.setTimeout(() => setHeldLongFor(id), 90000)
    return () => window.clearTimeout(t)
  }, [confirmed, herTurn, id])
  const speakingOn = herTurn && heldLongFor !== id
  useEffect(() => {
    if (demo || stage !== 'thread' || !confirmed || !id || speakingOn || sent !== 'sent') return
    const t = window.setTimeout(() => {
      // Nobody to see when nothing needs their ID: straight to the ticket.
      if (askStaff && !canGo) return setStage('staff')
      // One staff member on duty (known only now): the form goes to them.
      if (staffList.length === 1 && !request?.assignedTo) patch(id, { assignedTo: staffList[0].name }, { actor: 'Kiosk', action: 'Sent to the staff member on duty', detail: staffList[0].name })
      setStage('finish')
    }, checking ? 30000 : 4000)
    return () => window.clearTimeout(t)
  }, [demo, stage, confirmed, id, askStaff, canGo, staffList, request?.assignedTo, patch, checking, speakingOn, sent])
  /** Who is attending to them: the form goes to that staff member's queue (or to anyone). */
  const attend = (name?: string) => {
    if (id && name) patch(id, { assignedTo: name }, { actor: 'Kiosk', action: 'Chose who is attending', detail: name })
    setStage('finish')
  }

  // ── The demo: back from the bank's side ──
  /** Back at the kiosk: a decision is told by the store, as at a real desk; the form, that it is
   *  printing. Her case was told once already, in her closing line, and the card now shows the rest:
   *  she says nothing again. Not done there: the bank waits. */
  const fromBank = () => {
    setStage('thread')
    if (!request || !bankDone(request)) return
    const name = callName(request.values)
    const to = name ? `, ${name}` : ''
    if (bankFor === 'form') {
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
    // The demo: the conversation starts again, but the demos they already spent stay spent. Starting
    // over is not a second allowance — otherwise the pill's number means nothing, because the way to
    // get it back would be two taps away.
    if (demo) {
      keepSpent()
      return cleanSlate(id)
    }
    if (id) wipe(id)
    reset()
  }

  // Assisa reads each turn aloud (never the welcome, but the demo's), and listens for an answer said aloud.
  const hello = `${T.kioskGood({ partOfDay: partOfDay() })} ${T.kioskIAm}`
  // The demo's welcome, in the language she is saying it in.
  const sayIt = voiceOffered(lang) ? T.kioskSayIt : ''
  const assigned = request?.assignedTo
  const formChoices = choices.map((f) => ({ label: f.name, words: f.id === WORKFLOW.id ? COMPLAINT_WORDS : [] }))
  const staffChoices = [...staffList.map((s) => ({ label: s.name })), { label: T.kioskAnyoneTitle, words: ANYONE_WORDS }]
  const formWhere = wide ? T.kioskFormBeside : T.kioskFormTapToSee
  // The demo's situation, said: the story, and that its made-up details come up as she asks.
  const situationSaid = ownForm
    ? [T.demoFormSaid, T.demoTapHint]
    : scenario
    ? [T.demoYourSituation, storyFor(scenario, lang), T.demoTapHint]
    : scenario === null
      ? [T.demoOwnSaid]
      : []
  // The /try welcome's pills, from the same choices as the tiles of the picking step. A tap does in
  // one go what takes two steps: start in the language on screen, then what that tile does.
  const peekChoices: PeekChoice[] | undefined = peek
    ? [
        ...bankForms.map((f): PeekChoice => ({
          id: f.id,
          kind: 'form',
          label: () => f.name,
          go: (l) => {
            start(l, true)
            pickBankForm(f, l)
          },
        })),
        {
          id: WORKFLOW.id,
          kind: 'money',
          label: (l) => linesFor(l).demoMoneyTitle,
          go: (l) => {
            start(l, true)
            pickBankForm(WORKFLOW, l)
          },
        },
        {
          id: 'own',
          kind: 'upload',
          label: (l) => linesFor(l).demoOwnFormTitle,
          go: (l) => {
            start(l, true)
            setQuietAsk(true)
            askForOwnForm()
          },
        },
      ]
    : undefined
  const now: ReadScreen | undefined = away
    ? { key: 'away', lang, say: [T.kioskAway, T.kioskAwaySub] }
    : stage === 'welcome'
      ? demo && hear
        ? {
            key: `welcome-${hear}-${greetLang}`,
            lang: greetLang,
            // Her welcome never changes, so it plays from a recording that ships with the app
            // (features/kiosk/welcomeSaid.ts, public/voice), not from the voice service.
            // On the /try welcome there is no Start to tap, so she leaves out the one line that says
            // "Tap Start" (its recording stays as it is, unused there).
            say: peek ? welcomeSaid(greetLang, partOfDay()).filter((text) => text !== linesFor(greetLang).demoWelcomeSaid) : welcomeSaid(greetLang, partOfDay()),
            onLine: (text) => !peek && text === linesFor(greetLang).demoWelcomeSaid && pointAtNow('start'),
            onDone: (spoke) => {
              setWelcomed((w) => ({ ...w, [greetLang]: spoke }))
              // (The Start button is lit from the moment she says "Tap Start", below.)
              // Heard in English: now the same in Pidgin. Not heard (the sound is off), or both said: done.
              // (/try: the screen stays in the language on it, so she says her hello once, in that one.)
              if (spoke && greetLang === 'en' && !peek) setGreetLang('pcm')
              else setGreeting(false)
            },
          }
        : undefined
    : asking && demo && quietAsk
      ? undefined
    : asking && demo
      ? {
          key: 'form',
          lang,
          // She names the upload box herself: it sits under the tiles, and a visitor looking for it
          // should not have to find it on the screen.
          say: [greeted ? '' : hello, T.kioskForm, T.demoOwnFormSaid],
          choices: cameForChoicesWithUpload(lang, bankForms),
          after: [sayIt],
          onPick: (i) => {
            // The complaint/situation tile also hands over immediately to the new full-screen form.
            // It has no form id in this picker, so the form-first screen uses its default A4 form.
            if (i === 0) return pickBankForm(WORKFLOW)
            // The last choice is the upload box: open the file picker; once read, it hands over by its
            // own form id. A file picker cannot be reopened after navigation.
            if (i === bankForms.length + 1) return askForOwnForm()
            const f = bankForms[i - 1]
            if (f) pickBankForm(f)
          },
        }
      : picking
        ? {
            key: 'situation',
            lang,
            say: [greeted ? '' : hello, T.demoPick],
            choices: situationChoices(lang),
            after: [sayIt],
            onPick: (i) => pickSituation(situationAt(i)),
          }
      : asking
        ? {
            key: 'form',
            lang,
            say: [greeted ? '' : hello, T.kioskForm],
            choices: formChoices,
            after: [T.kioskFormSub, sayIt],
            onPick: (i) => {
              const chosen = choices[i]
              if (!chosen) return
              // Every tile hands over. The complaint choice has no form-first id, so it opens the
              // default A4 form; published forms keep their own ids.
              handOver(chosen.id)
            },
          }
        : stage === 'thread' && form && !id
          ? {
              key: `here-${form.id}-${scenario?.id ?? scenario}`,
              lang,
              say: [greeted ? '' : hello, ...situationSaid, T.kioskFormHere],
              onDone: (spoke) => setExplained(spoke ? 'spoke' : 'silent'),
              // On a phone the form is behind the Form button: it lights up as she says it is here.
              onLine: (text) => text === T.kioskFormHere && !wide && pointAtNow('form'),
            }
          : stage === 'staff'
            ? { key: 'staff', lang, say: [T.kioskStaff], choices: staffChoices, after: [T.kioskStaffSub, sayIt], onPick: (i) => attend(staffList[i]?.name) }
            : stage === 'finish'
              ? { key: 'finish', lang, say: [canGo ? T.kioskCaseSaidCanGo : looked ? (assigned ? T.kioskCaseSaid({ staff: assigned }) : T.kioskCaseSaidDesk) : assigned ? T.kioskRefSaid({ staff: assigned }) : T.kioskRefSaidDesk, T.kioskEasy], choices: RATINGS.map((r) => ({ label: { easy: T.kioskEasyYes, okay: T.kioskEasyOkay, hard: T.kioskEasyHard }[r] })) }
              : undefined
  const reader = useReadAloud(now ?? { lang, say: [] })

  // The watch for a customer who has walked away (features/kiosk/stillThere.ts). Someone is there
  // while Assisa speaks and while their own voice is heard, so "Are you still there?" never comes up
  // over either; when she stops, the quiet is counted from her last word. With the read-back open
  // they are reading, so it waits longer. Touches, keys and new messages count as they always did.
  const speakingNow = herTurn || reader.speaking
  const hearingNow = heard || reader.hearing
  const speakingSince = useRef<number>(undefined)
  const hearingSince = useRef<number>(undefined)
  useEffect(() => {
    speakingSince.current = speakingNow ? Date.now() : undefined
    lastActive.current = Date.now()
  }, [speakingNow])
  useEffect(() => {
    hearingSince.current = hearingNow ? Date.now() : undefined
    lastActive.current = Date.now()
  }, [hearingNow])
  const reading = stage === 'thread' && (request?.phase === 'readback' || request?.phase === 'correct')
  useEffect(() => {
    if (!watching || away) return
    const timer = window.setInterval(() => {
      const presence = { speakingSince: speakingSince.current, hearingSince: hearingSince.current, reading, helping }
      if (leftAlone(Date.now(), lastActive.current, presence)) setAway(true)
    }, 1000)
    return () => window.clearInterval(timer)
  }, [watching, away, helping, reading])
  const { sound } = useVoiceSettings()

  /** The demo: behind the counter, as the bank's staff member. What she said so far was heard. */
  const quiet = reader.quiet
  const toBank = useCallback(() => {
    if (!request || !need) return
    quiet()
    setSeenUpTo(request.chat.at(-1)?.id ?? 0)
    setPlayed(true)
    setBankFor(need)
    setPinned(false)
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
  }, [asking, picking, form, stage, wide])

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
      {choices.map((f, i) => tile(f.id, i, () => handOver(f.id), <>
        <span className="kb-glyph"><Svg>{f.id === WORKFLOW.id ? Icon.complaint : Icon.form}</Svg></span>
        <b>{f.name}</b>
      </>))}
    </div>
  )
  // The demo's first question: a money problem, or the single synthetic account-opening example.
  const ownUpload = <OwnFormUpload key="own-upload" lang={lang} open={openOwnForm} onRead={tookOwnForm} onSkip={peek ? reset : changeSituation} onBack={ownOnly ? (peek ? reset : () => setQuietAsk(false)) : undefined} />
  const cameForTiles = (
    <div key="t-form" className="kb-tiles kb-tiles-form" role="group" aria-label={T.kioskForm}>
      {tile(WORKFLOW.id, 0, () => pickBankForm(WORKFLOW), <>
        <span className="kb-glyph"><Svg>{Icon.complaint}</Svg></span>
        <span className="kd-own-text">
          <b>{T.demoMoneyTitle}</b>
          <small>{T.demoMoneySub}</small>
        </span>
      </>)}
      {bankForms.map((f, n) => tile(f.id, n + 1, () => pickBankForm(f), <>
        <span className="kb-glyph"><Svg>{Icon.form}</Svg></span>
        <span className="kd-own-text">
          <b>{f.name}</b>
          <small>{T.demoFormExample({ questions: questionsIn(f) })}</small>
        </span>
      </>, ' kd-bankform'))}
      {/* Their own document: the demo's promise, tested with a form the bank has never seen. One tile
          among the others here (the website's walkthrough); the upload step opens alone when it is tapped. */}
      {tile('own', bankForms.length + 1, () => setQuietAsk(true), <>
        <span className="kb-glyph"><Svg>{Icon.form}</Svg></span>
        <span className="kd-own-text">
          <b>{T.demoOwnFormTitle}</b>
          <small>{T.demoOwnFormLead}</small>
        </span>
      </>, ' kd-own')}
    </div>
  )
  // Its second: the situations (the amount large, then what happened); their own words last, full width.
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
  // Their answers stay in the thread as their replies; until the conversation starts, a tap changes one.
  const answered = (key: string, chosen: ReactNode, onChange: () => void) =>
    !id ? (
      <button key={key} type="button" className="kb-me" onClick={onChange} title={T.kioskChangeTip}>
        {chosen}
        <span className="kb-chg">
          <Svg>{Icon.pen}</Svg>
          <b>{T.kioskChange}</b>
        </span>
      </button>
    ) : (
      <div key={key} className="kb-me">{chosen}</div>
    )
  const reply = answered('r-form', <>
    <Svg>{form?.id === WORKFLOW.id ? Icon.complaint : Icon.form}</Svg>
    <span>{demo && form?.id === WORKFLOW.id ? T.demoMoneyTitle : form?.name}</span>
  </>, change)
  const situationReply = answered('r-situation', <>
    <Svg>{scenario ? Icon.complaint : Icon.pen}</Svg>
    <span>{scenario ? titleFor(scenario, lang) : T.demoOwnTitle}</span>
  </>, changeSituation)
  // On a phone, the form's preview sits in the thread: tap it to see the whole form.
  const preview = form && !wide && (
    <div className="kb-peek">
      {/* A picture of the form: nothing in it is tapped or read out here. */}
      <div className="kb-peek-page" aria-hidden="true" inert>
        <KioskForm form={form} />
      </div>
      <button type="button" className="kb-peek-go" onClick={() => showForm(true)}>
        <Svg>{Icon.form}</Svg>
        {T.kioskSeeForm}
      </button>
    </div>
  )

  // The thread starts at her question: her hello was the welcome (said again aloud only if it wasn't heard).
  const thread: ReactNode[] = []
  if (ownOnly) {
    thread.push(ownUpload)
  } else if (demo) {
    // One question at a time: what they came for; then, for a money problem, which situation (and
    // once that is chosen, only it stays: it says what they came for).
    if (choices.length > 1 && !(form && !ownForm && scenario !== undefined)) {
      thread.push(say('q-form', [{ text: T.kioskForm }], asking))
      thread.push(asking ? cameForTiles : reply)
    }
    if (form && !ownForm) {
      thread.push(say('q-situation', [{ text: T.demoPick }], picking))
      thread.push(picking ? situationTiles : situationReply)
    }
    if (ownForm) thread.push(say('situation', [{ text: T.demoFormSaid }, { text: T.demoTapHint }], false))
    else if (form && scenario) thread.push(say('situation', [{ text: T.demoYourSituation }], false, <SituationCard scenario={scenario} lang={lang} />))
    else if (form && scenario === null) thread.push(say('situation', [{ text: T.demoOwnSaid }], false))
  } else if (choices.length > 1) {
    thread.push(say('q-form', [{ text: T.kioskForm, sub: T.kioskFormSub }], asking))
    thread.push(asking ? formTiles : reply)
  }
  if (form && !picking) thread.push(say('here', [{ text: T.kioskFormHere, sub: formWhere }], !id, preview))

  // Whose turn it is, under the thread: Assisa reading, listening for their answer, or theirs to tap.
  // Choosing a situation is a question on its own, like "What did you come for?": no form beside it
  // (the form is on the form screen, once a situation is picked).
  const formBeside = !!form && !picking
  const turn: LiveState = reader.speaking ? 'speaking' : reader.listening ? (reader.hearing ? 'hearing' : 'listening') : 'waiting'
  // The /try demo asks its second question (which made-up situation) on the welcome's own screen:
  // the words change, and the form that waits below is the one that rises when they choose.
  const peekPicking = peek && picking
  const peekSits: PeekSits | undefined = peekPicking
    ? {
        lang,
        onLang: changeLanguage,
        title: T.demoPick,
        chosen: T.demoMoneyTitle,
        change: T.kioskChange,
        onChange: reset,
        note: turn === 'listening' || turn === 'hearing' ? T.demoSayOrTap : T.demoTapOne,
        paper: T.demoComplaintPaper,
        items: [...SCENARIOS.map((sc) => ({ id: sc.id, amount: sc.amount, label: titleFor(sc, lang), go: () => pickSituation(sc) })), { id: 'own', label: T.demoOwnTitle, go: () => pickSituation(null) }],
      }
    : undefined
  const turnLabel = turn === 'speaking' ? T.liveSpeaking : turn === 'hearing' ? T.liveHearing : turn === 'listening' ? T.kioskListening : asking || picking || stage === 'staff' ? T.kioskYourTurn : T.kioskStarting
  const dock = (
    <div className="kb-dock">
      <TurnLine state={turn} label={turnLabel} onTap={() => {}} disabled />
      <p className="kb-status" aria-live="polite">{turnLabel}</p>
    </div>
  )


  // The demo, under the conversation: the details to tap; then the turn to the bank's side; then the end.
  const facts: DemoFacts = demoFacts(request, scenario, lang, run.now, ownForm ? { name: ownForm.name, limits } : undefined)
  const feedback = <DemoFeedback demo={facts} sent={feedbackSent} onSent={() => setFeedbackSent(true)} />
  const madeUp = demo && request && !ended && (scenario || ownForm)
  const demoHelp = madeUp ? <DetailStrip scenario={scenario ?? undefined} details={scenario ? madeUpDetails(scenario) : DEMO_PERSON} request={request} lang={lang} locked={run.out} open={detailsOpen} onSay={sayForMe} /> : undefined
  const demoTool = madeUp ? <DetailsButton request={request} lang={lang} locked={run.out} open={detailsOpen} onToggle={() => setDetailsOpen((o) => !o)} /> : undefined
  // "Your details" sits beside the typing box for the whole conversation: what the form has so far,
  // without waiting for the read-back at the end. Not once it is confirmed — then it is the read-back.
  const detailsTool =
    !demo && request && !confirmed && Object.keys(request.values).length > 0 ? (
      <button type="button" className="kb-tool kb-details-tool" onClick={() => setDetailsOpen((o) => !o)} aria-expanded={detailsOpen}>
        <Svg>{Icon.form}</Svg>
        <span>{T.yourDetails}</span>
      </button>
    ) : undefined
  const demoFoot = !demo || !request ? undefined : ended ? (
    <EndBar lang={lang} feedbackSent={feedbackSent} onResult={() => { setEndShown(true); setEndClosed(false) }} onFeedback={() => setFeedbackOpen(true)} />
  ) : need ? (
    <Handoff key={`${need}-${seenUpTo}`} lang={lang} need={need} again={played} speaking={herTurn} onGo={toBank} onFinish={finishNow} />
  ) : confirmed ? (
    <p className="kd-wait" role="status">
      <i aria-hidden="true" />
      {T.caseTitle}
    </p>
  ) : undefined
  // A real kiosk, once confirmed, in place of the typing box: on its way, or not sent. (Sent: the
  // screen moves on by itself as soon as she has finished speaking.)
  const sendFoot =
    !sent || sent === 'sent' ? undefined
    : unsentFor === id || sent === 'not-sent' ? <KioskUnsent lang={lang} trying={sent === 'sending'} onRetry={sendAgain} onStaff={() => setHelping(true)} />
    : <KioskSending lang={lang} />

  return (
    <div className={`kiosk kb${demo ? ' is-demo' : ''}${darkStep ? ' is-peek' : ''}`} onPointerDown={touch} onKeyDown={touch} onInput={touch} onWheel={touch}>
      {stage !== 'bank' && (
        <header className="kiosk-bar kb-bar">
          {/* Left: whose screen this is — the bank's name, and who is speaking for it. */}
          <span className="kb-brand">
            <span className="kiosk-mark" aria-hidden="true">A</span>
            <span className="kiosk-bank">
              <b>{demo ? 'Sandbox Bank' : session?.branch}</b>
              <small>{peek ? 'Demo. Assisa helps you fill the form' : demo ? 'Demo · Assisa helps you fill the form' : 'Assisa'}</small>
            </span>
          </span>
          {/* The demo's budget sits on its own, away from the bank's name: it is the one number a
              visitor needs to understand before they start, so it gets its own space and a word. */}
          {peek && (stage === 'welcome' || peekPicking) && <div className="kp-langslot" ref={setLangSlot} />}
          {/* After the welcome a phone or a tablet keeps its language button in the bar (the design's boards). */}
          {darkStep && stage !== 'welcome' && !peekPicking && (
            <div className="kp-langslot is-step">
              <LangPick value={lang} onChange={changeLanguage} soon={T.kioskSoon} />
            </div>
          )}
          {demo && <DemoClock demosLeft={run.demosLeft} backAt={run.backAt} plain={peek} />}
          <span className="kb-right">
            {stage === 'welcome' && <Now />}
            {/* Everything that is not the conversation is behind the three dots: the sound, the
                language, a staff member, and starting over (never how she is set up: that is the
                staff's, in the console). The bar is then two facts a visitor can read in
                one glance — what this is, and how many demos are left — and one place to go. */}
            {stage !== 'welcome' && !darkStep && (
              <KioskMenu
                lang={lang}
                sound={sound}
                sure={sure}
                onLang={changeLanguage}
                onHelp={!demo && (stage === 'thread' || stage === 'staff') ? () => setHelping(true) : undefined}
                onStartOver={stage === 'thread' ? startOver : undefined}
              />
            )}
            {stage === 'thread' && form && !picking && !wide && (
              <button type="button" className={`kb-tool kb-form-tool${pinned ? ' is-on' : ''}${point === 'form' ? ' is-pointed' : ''}`} aria-pressed={pinned} onClick={() => showForm((p) => !p)} title={T.kioskFormTip} data-tip={point === 'form' ? undefined : T.kioskFormTip}>
                <Svg>{Icon.form}</Svg>
                <span>{T.kioskFormButton}</span>
                {point === 'form' && <PointTag text={T.pointTapHere} className="is-below" />}
              </button>
            )}
            {demo ? (
              <a className="kb-tool kd-exit" href={exitUrl()} aria-label="Leave the demo" data-tip={SITE_URL ? 'Leave the demo, back to the site' : 'Leave this demo and start again'}>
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
        {(stage === 'welcome' || peekPicking) && <Welcome sits={peekSits} startIn={greetLang} onLanguage={setGreetLang} point={point === 'start'} onStart={start} demo={!!demo} speaking={peek ? (turn === 'speaking' ? (stage === 'welcome' ? greetLang : lang) : undefined) : greeting ? greetLang : undefined} heard={hear > 0} onHear={sayWelcome} onChoose={() => setGreeting(false)} peek={peekChoices} langSlot={langSlot} demosLeft={run.demosLeft} spent={spentOut ? { backAt: run.backAt, onNext: () => demo?.onGetStarted() } : undefined} />}

        {stage === 'thread' && !away && !helping && !peekPicking && (
          <div className={`kb-body${formBeside ? ' has-form' : ''}${picking ? ' is-picking' : ''}${paperUp ? ' is-form-open' : ''}${pinned ? ' is-pinned' : ''}${seenUpTo ? ' kd-returned' : ''}`}>
            <div className="kb-thread">
              {request ? (
                <ChatPanel request={request} layout={form && form.pages?.length ? 'paper' : 'thread'} lead={<div className="kb-col is-past">{thread}</div>} locked={!!demo && run.out} outbox={outbox} help={<>{detailsOpen && detailsTool ? <YourDetails request={request} lang={lang} /> : null}{demoHelp}</>} tool={demoTool ?? detailsTool} footer={demoFoot ?? sendFoot} seenUpTo={seenUpTo} onHerTurn={setHerTurn} onCustomerVoice={setHeard} />
              ) : (
                <>
                  <div className="kb-stream" ref={stream}>
                    <div className={`kb-col${ownOnly ? ' is-own' : ''}`} aria-live="polite">{thread}</div>
                  </div>
                  {!ownOnly && dock}
                </>
              )}
            </div>
            {formBeside && (
              <aside className="kb-form" aria-label={T.kioskYourForm}>
                <header className="kb-form-head">
                  <span>
                    <Svg>{Icon.form}</Svg>
                    {request ? T.kioskYourFormLive : T.kioskYourForm}
                  </span>
                  {/* (Only a phone turns to the paper: on a wide screen the paper is simply there.) */}
                  {paperUp && !wide && (
                    <button type="button" className="kb-tool" onClick={() => { setPinned(false); setTurned(null) }}>
                      <Svg>{Icon.close}</Svg>
                      <span>{T.kioskBackToChat}</span>
                    </button>
                  )}
                </header>
                <div className="kb-form-page">
                  <KioskForm form={form} request={request} written={wide ? undefined : turned?.keys} shown={wide || paperUp} />
                </div>
              </aside>
            )}
          </div>
        )}

        {/* Who is attending to them: the conversation is already hidden (it has their details). */}
        {stage === 'staff' && !away && !helping && (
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
          <Finish request={request} looked={looked} canGo={canGo} staff={assigned} lang={lang} lit={reader.lit} onDone={finished} onRate={measure.rate} />
        )}

        {/* The demo: the visitor steps behind the counter. */}
        {stage === 'bank' && request && bankFor && <DemoBankView request={request} need={bankFor} formName={ownForm?.name} onBack={fromBank} />}

        {helping && !away && <KioskHelp lang={lang} onBack={() => { touch(); setHelping(false) }} />}

        {away && <Away lang={lang} onStay={() => { setAway(false); setHelping(false) }} onWipe={walkedAway} />}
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
          formName={ownForm?.name}
          onStart={() => demo.onGetStarted(ownForm?.name ?? scenario?.title)}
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
