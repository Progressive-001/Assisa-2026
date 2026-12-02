import { lazy, Suspense, useCallback, useEffect, useState } from 'react'
import { formFirstChoice } from '../../features/guest/formFirst'
import { checkFormFirstAnswer } from '../../features/guest/formFirstGuard'
import { exitUrl } from '../../features/guest/site'
import type { Language } from '../../features/language/lines'
import { setVoiceSettings } from '../../features/voice/settings'
import DemoOnboarding from './DemoOnboarding'
import KioskB from './KioskB'

// The same form-first screen used by its standalone app, mounted as a normal React child here.
// It is loaded only when a visitor chooses a form, so the kiosk's first paint stays small.
const loadFormFirstScreen = () =>
  import('../../../../form-first/src/pages/TryPage').then(({ TryPage }) => ({ default: TryPage }))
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

  const [visit, setVisit] = useState(0)
  const [stage, setStage] = useState<'kiosk' | 'onboarding' | 'thanks'>('kiosk')
  const [played, setPlayed] = useState<string>()
  const [formId, setFormId] = useState<string | null>(null)
  const [initialForm, setInitialForm] = useState<unknown>()
  // The language the visitor chose on the welcome, kept for the form screen.
  const [formLanguage, setFormLanguage] = useState<Language>('en')

  const next = useCallback(() => {
    setVisit((n) => n + 1)
    setVoiceSettings({ sound: true })
  }, [])
  const returnToWelcome = useCallback(() => {
    setFormId(null)
    setInitialForm(undefined)
    setFormLanguage('en')
    setVisit((n) => n + 1)
    setVoiceSettings({ sound: true })
  }, [])

  if (stage !== 'kiosk') return <DemoOnboarding stage={stage} played={played} onDone={() => setStage('thanks')} />
  if (formId) {
    return (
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
          onExit={returnToWelcome}
        />
      </Suspense>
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
      onOpenForm={(selectedFormId, handedForm, language) => {
        // This choice has no form-first definition; the old URL handoff translated it to the screen's
        // drawn A4 bank form. Preserve that mapping in the in-tree handoff too, and keep the visitor's
        // language: a Pidgin visitor goes on in Pidgin.
        const choice = formFirstChoice(selectedFormId, handedForm, language)
        setInitialForm(choice.initialForm)
        setFormLanguage(choice.language)
        setFormId(choice.formId)
      }}
    />
  )
}
