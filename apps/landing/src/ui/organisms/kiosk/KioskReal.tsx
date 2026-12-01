// The landing-page stage starts on the same welcome and form picker as /try. Once a form is chosen,
// it hands that form directly to TryPage in this React tree: no route change, session storage, or API
// lookup for the bundled Sandbox Bank sample.

import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react'
import { setGuest } from '../../../../../staff-app/src/features/guest/guest'
import { setKiosk, setSelfPlaying } from '../../../../../staff-app/src/features/kiosk/kiosk'
import { setVoiceSettings } from '../../../../../staff-app/src/features/voice/settings'
import { SAMPLE_FORM } from '../../../../../staff-app/src/data/sampleForm'
import { WORKFLOW } from '../../../../../staff-app/src/data/workflow'
import KioskB from '../../../../../staff-app/src/ui/screens/KioskB'
import { TryPage } from '../../../../../form-first/src/pages/TryPage'
import { accountOpeningForm, transactionComplaintForm } from './stageForms'
import { DemoStore } from './DemoStore'
import '../../../styles/home/kiosk-real.css'

/** What the stage driver can ask of the mounted /try flow. */
export type KioskHandle = {
  root(): HTMLElement | null
  /** Return to the /try welcome before another scripted visit. */
  restart(): void
  say(text: string): void
  sound(on: boolean): void
}

type ChosenForm = { formId?: string; initialForm?: unknown; language?: 'en' | 'pcm' }

const screenFormId = (id?: string) => id || 'bank'

const KioskReal = forwardRef<KioskHandle>(function KioskReal(_props, ref) {
  const [visit, setVisit] = useState(0)
  const [chosen, setChosen] = useState<ChosenForm | null>(null)
  const box = useRef<HTMLDivElement>(null)

  useEffect(() => {
    setKiosk(true)
    setSelfPlaying(true)
    setGuest(true)
    setVoiceSettings({ sound: false, listen: 'browser' })
    return () => {
      setKiosk(false)
      setSelfPlaying(false)
      setGuest(false)
    }
  }, [])

  const restart = useCallback(() => {
    setChosen(null)
    setVisit((n) => n + 1)
  }, [])

  const openForm = useCallback((formId?: string, initialForm?: unknown, language?: 'en' | 'pcm') => {
    if (formId === WORKFLOW.id) {
      setChosen({ formId, initialForm: transactionComplaintForm(), language })
      return
    }
    if (formId === SAMPLE_FORM.id) {
      setChosen({ formId, initialForm: accountOpeningForm(), language })
      return
    }
    setChosen({ formId, initialForm, language })
  }, [])

  useImperativeHandle(ref, () => ({
    root: () => box.current,
    restart,
    say: () => {},
    sound: (on) => setVoiceSettings({ sound: on }),
  }), [restart])

  if (chosen) {
    const id = screenFormId(chosen.formId)
    return (
      <div ref={box} className="form-first-stage" style={{ position: 'relative', width: '100%', height: '100%', overflow: 'hidden' }}>
        {/* Keep /try's active-field camera framing; fitting both A4 pages shrank the form in this stage. */}
        <TryPage
          key={`${visit}-${id}`}
          formId={id}
          initialForm={chosen.initialForm}
          initialLanguage={chosen.language}
          embedded
          silent
          localOnly
          onExit={restart}
        />
      </div>
    )
  }

  return (
    <div ref={box} className="sk-scope" style={{ position: 'relative', width: '100%', height: '100%', overflow: 'hidden' }}>
      <DemoStore key={visit}>
        <KioskB
          demo={{ onGetStarted: () => {}, selfPlaying: true }}
          onNext={restart}
          onLeave={restart}
          onOpenForm={openForm}
        />
      </DemoStore>
    </div>
  )
})

export default KioskReal
