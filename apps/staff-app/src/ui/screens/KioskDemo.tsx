import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useStore } from '../../app/store'
import { formFirstChoice } from '../../features/guest/formFirst'
import { addressWithForm, markOf, onLoad, onPopstate, REOPENS, reopenedName, reopens, type FormMark } from '../../features/guest/formAddress'
import { closingFor, formFirstFacts, noticeChoiceOf, type ScreenResult } from '../../features/guest/formFirstEnd'
import { checkFormFirstAnswer } from '../../features/guest/formFirstGuard'
import '../../features/guest/formFirstListening'
import { numbersVoice } from '../../features/guest/formFirstNumbers'
import { understandFor } from '../../features/guest/formFirstUnderstand'
import { formFilled, workflowFor } from '../../features/guest/formFirstWorkflow'
import { exitUrl } from '../../features/guest/site'
import { loadOwner } from '../../features/guest/owner'
import { demosLeft, noteDemoStarted, spentDemos, watchSpent } from '../../features/guest/spent'
import type { DemoFacts } from '../../features/guest/feedback'
import type { Language } from '../../features/language/lines'
import { bankPrivacyMode } from '../../features/privacy/bankMode'
import { useListenMode } from '../../features/privacy/useListenMode'
import { setVoiceSettings, useVoiceSettings } from '../../features/voice/settings'
import { isFailedLoad, loadingCode } from '../../lib/failedLoad'
import DemoEndedNote from '../molecules/DemoEndedNote'
import CatchError from '../organisms/CatchError'
import DemoFormEnd from './DemoFormEnd'
import DemoOnboarding from './DemoOnboarding'
import KioskB from './KioskB'
import { FormTopBar } from './kiosk/FormTopBar'
import { cancelRise } from '../../lib/riseBridge'
import { WentWrong } from './kiosk/WentWrong'

// The same form-first screen used by its standalone app, mounted as a normal React child here.
// It is loaded only when a visitor chooses a form, so the kiosk's first paint stays small.
const loadFormFirstScreen = loadingCode(() => import('../../../../form-first/src/pages/TryPage').then(({ TryPage }) => ({ default: TryPage })))
const FormFirstScreen = lazy(loadFormFirstScreen)

/** What the page shows on its first draw: a form named in the address (and let in by `onLoad`) opens at
 *  once, so the welcome never draws first. Pure, so React's double call in development is harmless. */
function firstDraw(): { clean: boolean; choice?: ReturnType<typeof formFirstChoice>; named?: string; sameDemo?: true } {
  if (typeof window === 'undefined') return { clean: false }
  // Only a reload is the same demo: the browser says how this page was reached.
  const reached = window.performance?.getEntriesByType?.('navigation')[0] as PerformanceNavigationTiming | undefined
  const load = onLoad({ search: window.location.search, state: window.history.state, demosLeft: demosLeft(spentDemos()), reload: reached?.type === 'reload' })
  if (!load.open) return { clean: load.clean }
  const { formId, language } = load.open
  return { clean: false, choice: formFirstChoice(formId, REOPENS[formId]!(), language), named: reopenedName(formId), sameDemo: load.sameDemo }
}

// "Try the demo" (…/try): the branch kiosk, Design B, in demo mode. No staff sign-in and no "Start
// the kiosk": it opens on the welcome, as a visitor at the branch would see it. Each visit gets a
// fresh screen (start over, or walking away, clears it), and "Get started with Assisa" leads to a
// short onboarding.
export default function KioskDemo() {
  // Warm the form screen while the visitor is on the welcome/questions, so choosing a form does not
  // make them wait for its lazy-loaded bundle for the first time.
  useEffect(() => {
    void loadFormFirstScreen().catch(() => undefined)
  }, [])

  // Whether this is the owner (they may try their own forms many times: owner.ts, spent.ts).
  useEffect(() => {
    loadOwner()
  }, [])

  // Redraw when the allowance changes (a demo spent at the first answer, or in another tab): whether
  // "New Form" can start another depends on it.
  const [, setSpentSeen] = useState(0)
  useEffect(() => watchSpent(() => setSpentSeen((n) => n + 1)), [])

  const [visit, setVisit] = useState(0)
  const [stage, setStage] = useState<'kiosk' | 'onboarding' | 'thanks'>('kiosk')
  const [played, setPlayed] = useState<string>()
  // The address may already name a form to open (a reload, a link): see `firstDraw`.
  const [first] = useState(firstDraw)
  const [formId, setFormId] = useState<string | null>(first.choice?.formId ?? null)
  const [initialForm, setInitialForm] = useState<unknown>(first.choice?.initialForm)
  // The language the visitor chose on the welcome, kept for the form screen.
  const [formLanguage, setFormLanguage] = useState<Language>(first.choice?.language ?? 'en')
  const { startKiosk, wipe, requests } = useStore()
  // One choice rules both: the kiosk's voice setting and the switch on the form screen.
  const { sound } = useVoiceSettings()
  // Where listening happens (a guest, the public demo: 'auto', the cloud until the visitor's device proves it can listen for itself).
  const listen = useListenMode()
  // The form was confirmed: the request the staff side shows (its id), or nothing if none could be made;
  // and the language the visitor was using when they said yes.
  const [ended, setEnded] = useState<{ id?: string; language: Language; facts: DemoFacts }>()
  // What the visitor chose (a situation's title, "Own words", or the form's title) and when the form was
  // handed over: the only things the feedback carries besides counts. Never a word they said.
  const situation = useRef(first.named ?? '')
  const startedAt = useRef(0)
  // A second tap on the same tile opens nothing more. (The demo itself is spent at the first answer.)
  const handedOver = useRef(!!first.choice)
  // What the form screen asks the kiosk to read, for the form the visitor chose.
  // (The drawn bank form is not one the kiosk holds: it keeps the screen's own way of answering.)
  const understand = useMemo(() => {
    const held = workflowFor(formId)
    return held ? understandFor(held) : undefined
  }, [formId])

  // One demo is one form started: the form screen says so at the customer's first answer written to the
  // form, once for each form. A form that failed to open, or was left before any answer, spends nothing.
  // The history entry is marked spent too: a reload of this form is the same demo, not a new one.
  const formStarted = useCallback(() => {
    const mark = markOf(window.history.state)
    if (mark?.spent) return
    noteDemoStarted()
    if (mark) window.history.replaceState({ ...mark, spent: true }, '')
  }, [])
  // "New Form" after a finished form (the drawn example, which made no request): a fresh form, no ending.
  const newForm = useCallback(() => {
    // A new form is a new demo: its first answer spends one.
    const mark = markOf(window.history.state)
    if (mark?.spent) window.history.replaceState({ ...mark, spent: false }, '')
    setEnded(undefined)
    // The next form's time (and the feedback's seconds) start now, not at the first form's hand-over.
    startedAt.current = Date.now()
  }, [])

  const next = useCallback(() => {
    setVisit((n) => n + 1)
    setVoiceSettings({ sound: true })
  }, [])
  // What the history listener reads: always the latest, and set at once when a form is left or opened
  // (a render may not have happened yet when the browser reports Back).
  const now = useRef<{ stage: string; formId: string | null; madeId?: string; wipe: (id: string) => void }>({ stage, formId, wipe })
  // The welcome again, in this page only: the address and history are left as they are.
  const showWelcome = useCallback(() => {
    // (Back pressed while the form was still rising: its cover must not lie over the welcome.)
    cancelRise()
    setFormId(null)
    setInitialForm(undefined)
    setFormLanguage('en')
    setEnded(undefined)
    handedOver.current = false
    now.current = { ...now.current, formId: null, madeId: undefined }
    setVisit((n) => n + 1)
    setVoiceSettings({ sound: true })
  }, [])
  // Leaving by the screen's own controls: the form's history entry goes too, so Back never reopens it.
  // (The welcome is shown first, so the listener finds nothing left to do.)
  const returnToWelcome = useCallback(() => {
    const mark = markOf(window.history.state)
    showWelcome()
    if (mark && !mark.deepLink) window.history.back()
    else if (mark) window.history.replaceState(null, '', addressWithForm(window.location.pathname, window.location.search))
  }, [showWelcome])

  /** Open a form: the tile, the first load and Forward all come here (`fromHistory`: Forward, whose
   *  entry already exists). Every other form gets a history entry, so Back returns to the welcome from
   *  any form; only a form that reopens puts its ID in the address. */
  const open = useCallback((id?: string, handed?: unknown, language?: Language, named?: string, fromHistory = false) => {
    if (!fromHistory) {
      if (handedOver.current) return
      // Nothing is spent here: a demo is spent at the first answer. If none is left (another tab spent
      // the last), no form opens: the welcome shows it, which is before a form, never in the middle of one.
      if (demosLeft(spentDemos()) === 0) return showWelcome()
    }
    handedOver.current = true
    situation.current = named ?? ''
    startedAt.current = Date.now()
    // The complaint is handed over as its own drawn form (with the chosen situation's details); a
    // choice with no form of its own opens the screen's drawn A4 bank form. The visitor's language
    // is kept: a Pidgin visitor goes on in Pidgin.
    const choice = formFirstChoice(id, handed, language)
    setInitialForm(choice.initialForm)
    setFormLanguage(choice.language)
    setFormId(choice.formId)
    now.current = { ...now.current, formId: choice.formId }
    if (fromHistory) {
      // The form was left and is opened afresh: its first answer spends a demo, as a tile's would.
      const mark = markOf(window.history.state)
      if (mark?.spent) window.history.replaceState({ ...mark, spent: false }, '')
      return
    }
    const mark: FormMark = { assisaForm: choice.formId, language: choice.language, reopens: reopens(choice.formId) }
    const { pathname, search } = window.location
    window.history.pushState(mark, '', addressWithForm(pathname, search, mark.reopens ? choice.formId : undefined))
  }, [showWelcome])

  // The address on first draw: take a form that cannot open out of it. A form opened by the page's own
  // load (a link, a reload, Back or Forward from another page) is marked as one: leaving it changes this
  // entry and does not go Back, which would load a whole page again or leave the demo. Its spent mark
  // stays only on a reload; any other way in is a new demo, spent at its first answer.
  useEffect(() => {
    const { pathname, search } = window.location
    if (first.choice) startedAt.current = Date.now()
    if (first.clean) window.history.replaceState(null, '', addressWithForm(pathname, search))
    else if (first.choice) {
      const mark: FormMark = { assisaForm: first.choice.formId, language: first.choice.language, reopens: true, deepLink: true }
      window.history.replaceState(first.sameDemo ? { ...mark, spent: true } : mark, '')
    }
  }, [first])

  // The browser's Back and Forward: the address and the entry's state say what to show.
  useEffect(() => {
    const onPop = () => {
      const here = now.current
      if (here.stage !== 'kiosk') return
      const { search, pathname } = window.location
      const act = onPopstate({ search, state: window.history.state, openForm: here.formId, demosLeft: demosLeft(spentDemos()) })
      if (act.do === 'forget') window.history.replaceState(null, '')
      if ((act.do === 'welcome' || act.do === 'open') && here.formId) {
        // Leave the open form, and wipe the request it made if the ending was showing.
        if (here.madeId) here.wipe(here.madeId)
        showWelcome()
      }
      if (act.do === 'welcome' && act.clean) window.history.replaceState(null, '', addressWithForm(pathname, search))
      if (act.do === 'open') open(act.formId, REOPENS[act.formId]!(), act.language, reopenedName(act.formId), true)
    }
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [open, showWelcome])

  /** The customer said yes on the form screen: the demo makes the request the way a kiosk does, and the
   *  staff side shows it. The request is for the form that was actually filled in (the visitor may have
   *  switched form on the screen), never for the one first chosen. A form the demo has no request for
   *  (the drawn example, an upload on that screen) makes none, and the screen says nothing was sent. */
  const confirmed = (result: ScreenResult) => {
    const language = result.language ?? formLanguage
    const form = formFilled(result, formId)
    const id = form ? startKiosk({ formId: form.id, language, choice: noticeChoiceOf(result), filled: result }) : undefined
    const facts = formFirstFacts({ result, situation: situation.current, startedAt: startedAt.current, endedAt: Date.now() })
    setEnded({ id, language, facts })
    // The demo is finished: a reload after this is not the same demo, so the entry's spent mark goes.
    const mark = markOf(window.history.state)
    if (mark?.spent) window.history.replaceState({ ...mark, spent: false }, '')
  }

  const made = ended?.id ? requests.find((r) => r.id === ended.id) : undefined
  useEffect(() => {
    now.current = { stage, formId, madeId: formId ? made?.id : undefined, wipe }
  })
  if (stage !== 'kiosk') return <DemoOnboarding stage={stage} played={played} onDone={() => setStage('thanks')} />
  if (formId && made) {
    return (
      <DemoFormEnd
        request={made}
        lang={ended?.language ?? formLanguage}
        facts={ended?.facts}
        onDone={() => {
          wipe(made.id)
          returnToWelcome()
        }}
      />
    )
  }
  if (formId) {
    return (
      <CatchError
        fallback={(error) => {
          const reload = isFailedLoad(error)
          return (
            <div className="kiosk kb kb-away-host">
              <WentWrong lang={formLanguage} reload={reload} onBack={reload ? () => window.location.reload() : returnToWelcome} />
            </div>
          )
        }}
      >
        <Suspense fallback={
          <div
            role="status"
            style={{
              position: 'fixed',
              inset: 0,
              zIndex: 100,
              display: 'grid',
              placeItems: 'center',
              background: '#08090a',
              color: '#ffffff',
              font: '500 16px/1.5 "IBM Plex Sans", system-ui, sans-serif',
            }}
          >
            Opening your form…
          </div>
        }>
          <FormFirstScreen
            key={formId}
            formId={formId}
            initialForm={initialForm}
            initialLanguage={formLanguage}
            guard={checkFormFirstAnswer}
            understand={understand}
            onConfirmed={confirmed}
            onFormStarted={formStarted}
            onNewForm={newForm}
            canFillAnother={demosLeft(spentDemos()) > 0}
            voiceOn={sound}
            onVoiceOnChange={(on) => setVoiceSettings({ sound: on })}
            numbersVoice={numbersVoice}
            privacyMode={bankPrivacyMode()}
            listen={listen}
            handsFree
            confirmedLine={ended && !ended.id ? closingFor(undefined, ended.language).line : undefined}
            onExit={returnToWelcome}
            topBar={({ language, onLanguageChange }) => <FormTopBar demosLeft={demosLeft(spentDemos())} language={language} onLanguageChange={onLanguageChange} />}
          />
        </Suspense>
        {/* A form that made no request ends here too: "Demo complete", and the feedback. */}
        {ended && !ended.id && <DemoEndedNote facts={ended.facts} lang={ended.language} />}
      </CatchError>
    )
  }
  return (
    <KioskB
      key={visit}
      demo={{
        onGetStarted: (title) => {
          setPlayed(title)
          setStage('onboarding')
        },
      }}
      onNext={next}
      onLeave={() => window.location.assign(exitUrl())}
      onOpenForm={(selectedFormId, handedForm, language, named) => open(selectedFormId, handedForm, language, named)}
    />
  )
}
