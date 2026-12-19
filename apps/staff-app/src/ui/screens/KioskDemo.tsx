import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useStore } from '../../app/store'
import { formFirstChoice } from '../../features/guest/formFirst'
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
import { WentWrong } from './kiosk/WentWrong'

// The same form-first screen used by its standalone app, mounted as a normal React child here.
// It is loaded only when a visitor chooses a form, so the kiosk's first paint stays small.
const loadFormFirstScreen = loadingCode(() => import('../../../../form-first/src/pages/TryPage').then(({ TryPage }) => ({ default: TryPage })))
const FormFirstScreen = lazy(loadFormFirstScreen)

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
  const [formId, setFormId] = useState<string | null>(null)
  const [initialForm, setInitialForm] = useState<unknown>()
  // The language the visitor chose on the welcome, kept for the form screen.
  const [formLanguage, setFormLanguage] = useState<Language>('en')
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
  const situation = useRef('')
  const startedAt = useRef(0)
  // A second tap on the same tile opens nothing more. (The demo itself is spent at the first answer.)
  const handedOver = useRef(false)
  // What the form screen asks the kiosk to read, for the form the visitor chose.
  // (The drawn bank form is not one the kiosk holds: it keeps the screen's own way of answering.)
  const understand = useMemo(() => {
    const held = workflowFor(formId)
    return held ? understandFor(held) : undefined
  }, [formId])

  // One demo is one form started: the form screen says so at the customer's first answer written to the
  // form, once for each form. A form that failed to open, or was left before any answer, spends nothing.
  const formStarted = useCallback(() => noteDemoStarted(), [])
  // "New Form" after a finished form (the drawn example, which made no request): a fresh form, no ending.
  const newForm = useCallback(() => {
    setEnded(undefined)
    // The next form's time (and the feedback's seconds) start now, not at the first form's hand-over.
    startedAt.current = Date.now()
  }, [])

  const next = useCallback(() => {
    setVisit((n) => n + 1)
    setVoiceSettings({ sound: true })
  }, [])
  const returnToWelcome = useCallback(() => {
    setFormId(null)
    setInitialForm(undefined)
    setFormLanguage('en')
    setEnded(undefined)
    handedOver.current = false
    setVisit((n) => n + 1)
    setVoiceSettings({ sound: true })
  }, [])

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
  }

  if (stage !== 'kiosk') return <DemoOnboarding stage={stage} played={played} onDone={() => setStage('thanks')} />
  const made = ended?.id ? requests.find((r) => r.id === ended.id) : undefined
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
      onOpenForm={(selectedFormId, handedForm, language, named) => {
        // Nothing is spent here: a demo is spent at the first answer. If none is left (another tab spent
        // the last), no form opens: the welcome shows it, which is before a form, never in the middle of one.
        if (handedOver.current) return
        if (demosLeft(spentDemos()) === 0) return returnToWelcome()
        handedOver.current = true
        situation.current = named ?? ''
        startedAt.current = Date.now()
        // The complaint is handed over as its own drawn form (with the chosen situation's details); a
        // choice with no form of its own opens the screen's drawn A4 bank form. The visitor's language
        // is kept: a Pidgin visitor goes on in Pidgin.
        const choice = formFirstChoice(selectedFormId, handedForm, language)
        setInitialForm(choice.initialForm)
        setFormLanguage(choice.language)
        setFormId(choice.formId)
      }}
    />
  )
}
