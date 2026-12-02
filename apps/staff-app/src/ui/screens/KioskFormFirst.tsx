import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useStore } from '../../app/store'
import { bankConnected } from '../../features/bank/connected'
import { kioskEnding } from '../../features/case/investigateHere'
import { needsDesk } from '../../features/case/caseRules'
import { noticeChoiceOf, type ScreenResult } from '../../features/guest/formFirstEnd'
import { checkFormFirstAnswer } from '../../features/guest/formFirstGuard'
import '../../features/guest/formFirstListening'
import { understandFor } from '../../features/guest/formFirstUnderstand'
import { formFilled, workflowFor } from '../../features/guest/formFirstWorkflow'
import { SEND_PATIENCE_MS, sentState } from '../../features/kiosk/sent'
import { branchStaff, type KioskStaff } from '../../features/kiosk/kiosk'
import { FORM_IDLE_MS, type OpenedForm } from '../../features/kiosk/openedForm'
import { linesFor, type Language } from '../../features/language/lines'
import { bankPrivacyMode } from '../../features/privacy/bankMode'
import { useListenMode } from '../../features/privacy/useListenMode'
import { setVoiceSettings, useVoiceSettings } from '../../features/voice/settings'
import { KioskHelp, KioskSending, KioskUnsent } from '../molecules/KioskSend'
import { Finish } from './KioskB'

// The form screen (apps/form-first) on the branch kiosk, in the SAME React tree as the kiosk, so that the kiosk's
// own settings reach it: the secret guard, the kiosk's reader of answers, the voice setting, and above all where the
// customer's voice is turned into words (`listen`). In Bank Privacy Mode, or while it is not known whether the
// tablet is in it, that is this tablet only (features/privacy/useListenMode.ts). The standalone page this used to
// go to had none of that.
//
// When the customer says yes, the request is made the way the kiosk always made one (`startKiosk`, with the
// answers as the customer confirmed them), saved to the server, and the customer sees the kiosk's own ending once
// the server has it (the reference, who to see only when their ID is needed, "Done").

const loadFormFirstScreen = () => import('../../../../form-first/src/pages/TryPage').then(({ TryPage }) => ({ default: TryPage }))
const FormFirstScreen = lazy(loadFormFirstScreen)

export default function KioskFormFirst({ opened, onDone }: { opened: OpenedForm; onDone: (language: Language) => void }) {
  const { session, startKiosk, requests, saving, wipe, retrySave } = useStore()
  const { sound } = useVoiceSettings()
  // Where the customer's voice goes: this tablet unless the server has said this deployment is not in Bank Privacy Mode.
  const listen = useListenMode()
  const [ended, setEnded] = useState<{ id?: string; language: Language }>()
  const [helping, setHelping] = useState(false)
  const [slowFor, setSlowFor] = useState<string>()
  const [staffList, setStaffList] = useState<KioskStaff[]>([])
  const held = workflowFor(opened.formId)
  const understand = useMemo(() => (held ? understandFor(held) : undefined), [held])

  useEffect(() => {
    void loadFormFirstScreen().catch(() => undefined)
  }, [])
  useEffect(() => {
    if (session) void branchStaff(session).then(setStaffList)
  }, [session])

  const endedId = ended?.id
  const leave = useCallback(
    (language: Language) => {
      if (endedId) wipe(endedId)
      setVoiceSettings({ sound: true })
      onDone(language)
    },
    [endedId, wipe, onDone]
  )

  // Walked away: no touch or key for a long while clears the form screen (nothing of it stays on the tablet).
  const lastTouch = useRef(0)
  const touch = () => {
    lastTouch.current = Date.now()
  }
  useEffect(() => {
    touch()
    const timer = window.setInterval(() => {
      if (Date.now() - lastTouch.current > FORM_IDLE_MS) leave(ended?.language ?? opened.language)
    }, 5_000)
    return () => window.clearInterval(timer)
  }, [leave, ended?.language, opened.language])

  /** The customer said yes: the request is made the way the kiosk makes one, for the form actually filled in. */
  const confirmed = (result: ScreenResult) => {
    const language = result.language ?? opened.language
    const form = formFilled(result, opened.formId)
    // One staff member on duty: the form goes to them (as the conversation's end does).
    const only = staffList.length === 1 ? staffList[0].name : undefined
    const id = form ? startKiosk({ formId: form.id, language, choice: noticeChoiceOf(result), filled: result, ...(only ? { staff: only } : {}) }) : undefined
    setEnded({ id, language })
  }

  const request = endedId ? requests.find((r) => r.id === endedId) : undefined
  const id = endedId
  const sent = id ? sentState(id, saving, slowFor === id ? SEND_PATIENCE_MS : 0) : undefined
  useEffect(() => {
    if (sent !== 'sending' || !id) return
    const t = window.setTimeout(() => setSlowFor(id), SEND_PATIENCE_MS)
    return () => window.clearTimeout(t)
  }, [sent, id])

  if (request && ended) {
    const looked = kioskEnding(request, { guest: false, bankConnected: bankConnected() }) === 'case'
    const canGo = looked && !needsDesk(request.caseFile)
    const checking = request.caseFile?.state === 'checking'
    return (
      <div className="kiosk kb" onPointerDown={touch} onKeyDown={touch} onInput={touch}>
        <header className="kiosk-bar kb-bar">
          <span className="kb-brand">
            <span className="kiosk-mark" aria-hidden="true">A</span>
            <span className="kiosk-bank">
              <b>{session?.branch}</b>
              <small>Assisa</small>
            </span>
          </span>
        </header>
        <main className="kiosk-view kb-view">
          {helping ? (
            <KioskHelp lang={ended.language} onBack={() => setHelping(false)} />
          ) : sent === 'sent' ? (
            <Finish request={request} looked={looked} canGo={canGo} staff={request.assignedTo} lang={ended.language} pending={checking} onDone={() => leave(ended.language)} />
          ) : (
            <section className="kb-finish">
              <div className="kb-col">
                {sent === 'not-sent' ? (
                  <KioskUnsent
                    lang={ended.language}
                    trying={false}
                    onRetry={() => {
                      setSlowFor(undefined)
                      retrySave()
                    }}
                    onStaff={() => setHelping(true)}
                  />
                ) : (
                  <KioskSending lang={ended.language} />
                )}
              </div>
            </section>
          )}
        </main>
      </div>
    )
  }

  return (
    <div onPointerDown={touch} onKeyDown={touch} onInput={touch}>
      <Suspense
        fallback={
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
        }
      >
        <FormFirstScreen
          key={opened.formId}
          formId={opened.formId}
          initialForm={opened.initialForm}
          initialLanguage={opened.language}
          guard={checkFormFirstAnswer}
          understand={understand}
          onConfirmed={confirmed}
          voiceOn={sound}
          onVoiceOnChange={(on) => setVoiceSettings({ sound: on })}
          privacyMode={bankPrivacyMode()}
          listen={listen}
          handsFree
          confirmedLine={ended && !ended.id ? linesFor(ended.language).kioskNotSent : undefined}
          onExit={() => leave(ended?.language ?? opened.language)}
        />
      </Suspense>
    </div>
  )
}
