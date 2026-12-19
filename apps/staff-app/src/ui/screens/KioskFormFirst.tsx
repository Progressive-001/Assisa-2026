import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useStore } from '../../app/store'
import { bankConnected } from '../../features/bank/connected'
import { kioskEnding } from '../../features/case/investigateHere'
import { needsDesk } from '../../features/case/caseRules'
import { noticeChoiceOf, type ScreenResult } from '../../features/guest/formFirstEnd'
import { checkFormFirstAnswer } from '../../features/guest/formFirstGuard'
import '../../features/guest/formFirstListening'
import { numbersVoice } from '../../features/guest/formFirstNumbers'
import { understandFor } from '../../features/guest/formFirstUnderstand'
import { formFilled, workflowFor } from '../../features/guest/formFirstWorkflow'
import { SEND_PATIENCE_MS, sentState } from '../../features/kiosk/sent'
import { leftAlone } from '../../features/kiosk/stillThere'
import { branchStaff, type KioskStaff } from '../../features/kiosk/kiosk'
import { FORM_IDLE_MS, type OpenedForm } from '../../features/kiosk/openedForm'
import { linesFor, type Language } from '../../features/language/lines'
import { isFailedLoad, loadingCode } from '../../lib/failedLoad'
import { bankPrivacyMode } from '../../features/privacy/bankMode'
import { useListenMode } from '../../features/privacy/useListenMode'
import { setVoiceSettings, useVoiceSettings } from '../../features/voice/settings'
import { KioskHelp, KioskSending, KioskUnsent } from '../molecules/KioskSend'
import CatchError from '../organisms/CatchError'
import { Away, Finish, StaffChoice } from './KioskB'
import { WentWrong } from './kiosk/WentWrong'

// The form screen (apps/form-first) on the branch kiosk, in the SAME React tree as the kiosk, so that the kiosk's
// own settings reach it: the secret guard, the kiosk's reader of answers, the voice setting, and above all where the
// customer's voice is turned into words (`listen`). In Bank Privacy Mode, or while it is not known whether the
// tablet is in it, that is this tablet only (features/privacy/useListenMode.ts). The standalone page this used to
// go to had none of that.
//
// When the customer says yes, the request is made the way the kiosk always made one (`startKiosk`, with the
// answers as the customer confirmed them), saved to the server, and the customer sees the kiosk's own ending once
// the server has it (the reference, who to see only when their ID is needed, "Done").
//
// Who is there. The form screen tells this one when someone is at it (`onActivity`: Assisa speaking, an answer heard
// or typed, a box tapped, speech heard), as a touch or a key does. After a minute of none of it the form is hidden
// behind "Are you still there?" (nothing private on show), and 30 seconds later it is wiped, as the kiosk's own
// conversation is (KioskB): the same watch (features/kiosk/stillThere.ts) and the same card.
//
// Who attends. As KioskB does: one member of staff on duty, the form goes to them (also when the list only arrives
// after the customer said yes); several, the customer is asked; none, the form is left unassigned and the ending
// says to go to the desk.

const loadFormFirstScreen = loadingCode(() => import('../../../../form-first/src/pages/TryPage').then(({ TryPage }) => ({ default: TryPage })))
const FormFirstScreen = lazy(loadFormFirstScreen)

export default function KioskFormFirst({ opened, onDone }: { opened: OpenedForm; onDone: (language: Language) => void }) {
  const { session, startKiosk, requests, saving, wipe, retrySave, patch } = useStore()
  const { sound } = useVoiceSettings()
  // Where the customer's voice goes: this tablet unless the server has said this deployment is not in Bank Privacy Mode.
  // 'auto' is the public demo's alone: the bank's kiosk is never on it, so a guest marker that should not be here
  // still leaves the signed-in tablet on the device and the model on its own server (never "on-device if capable").
  const heard = useListenMode()
  const listen = heard === 'auto' ? 'on-device' : heard
  const [ended, setEnded] = useState<{ id?: string; language: Language }>()
  const [helping, setHelping] = useState(false)
  const [slowFor, setSlowFor] = useState<string>()
  const [staffList, setStaffList] = useState<KioskStaff[]>([])
  // The customer answered "Who is attending to you today?".
  const [attended, setAttended] = useState(false)
  // Walked away: the form is hidden and "Are you still there?" counts down.
  const [away, setAway] = useState(false)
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

  const language = ended?.language ?? opened.language
  const request = endedId ? requests.find((r) => r.id === endedId) : undefined
  const id = endedId
  const sent = id ? sentState(id, saving, slowFor === id ? SEND_PATIENCE_MS : 0) : undefined
  const looked = !!request && kioskEnding(request, { guest: false, bankConnected: bankConnected() }) === 'case'
  const canGo = looked && !needsDesk(request?.caseFile)
  const checking = request?.caseFile?.state === 'checking'
  // With several staff on duty the customer is asked, once the check is done, and only when somebody must see them.
  const asking = !!request && sent === 'sent' && staffList.length > 1 && !attended && !checking && !canGo && !request.assignedTo
  // The watch covers the form (also a confirmed one that went nowhere: it is still on show), and the question of who
  // is attending. The ending's own screens hold nothing but the reference.
  const ending = !!request && !!ended
  const watching = !ending || asking

  // The watch below is made ONCE, on mount, and must not be remade (its clock restarted) each time the store or the
  // parent changes what `leave` is: it reads the latest from here.
  const latest = useRef({ leave, language, watching, reading: false })
  useEffect(() => {
    latest.current.leave = leave
    latest.current.language = language
    latest.current.watching = watching
  })
  const lastTouch = useRef(0)
  /** Someone is at the screen. `now.reading`: the read-back is open (they read slowly and quietly there). */
  const present = useCallback((now?: { reading: boolean }) => {
    lastTouch.current = Date.now()
    if (now) latest.current.reading = now.reading
    setAway(false)
  }, [])
  const touch = useCallback(() => present(), [present])
  // A new screen to watch (the form, then the question of who attends) starts its own minute: the time spent on the
  // screen before it is not held against the customer.
  const screenNow = !ending ? 'form' : asking ? 'asking' : 'ending'
  useEffect(() => {
    if (watching) lastTouch.current = Date.now()
  }, [watching, screenNow])
  useEffect(() => {
    lastTouch.current = Date.now()
    const timer = window.setInterval(() => {
      const now = latest.current
      if (now.watching) {
        if (leftAlone(Date.now(), lastTouch.current, { reading: now.reading })) setAway(true)
      } else if (Date.now() - lastTouch.current > FORM_IDLE_MS) {
        // The ending's own screens (sending, not sent, help) are not watched like the form: a long wait clears them.
        now.leave(now.language)
      }
    }, 1_000)
    return () => window.clearInterval(timer)
  }, [])
  /** The 30 seconds ran out: the form leaves the screen and memory, and the welcome comes back. Stable, so that the
   *  countdown of the card is never restarted by a re-render. */
  const wipeAway = useCallback(() => latest.current.leave(latest.current.language), [])
  const showAway = away && watching

  /** The customer said yes: the request is made the way the kiosk makes one, for the form actually filled in. */
  const confirmed = (result: ScreenResult) => {
    const said = result.language ?? opened.language
    const form = formFilled(result, opened.formId)
    // One staff member on duty: the form goes to them (as the conversation's end does).
    const only = staffList.length === 1 ? staffList[0].name : undefined
    const made = form ? startKiosk({ formId: form.id, language: said, choice: noticeChoiceOf(result), filled: result, ...(only ? { staff: only } : {}) }) : undefined
    // No list yet (late, or it failed): asked again now. When it arrives, the one on duty is put on the form below.
    if (!staffList.length && session) void branchStaff(session).then(setStaffList)
    setEnded({ id: made, language: said })
  }
  // One member of staff on duty, known only after the customer said yes: the form goes to them now.
  useEffect(() => {
    if (!id || !request || request.assignedTo || staffList.length !== 1) return
    patch(id, { assignedTo: staffList[0].name }, { actor: 'Kiosk', action: 'Sent to the staff member on duty', detail: staffList[0].name })
  }, [id, request, staffList, patch])
  /** Who is attending to them: the form goes to that staff member's queue (or to anyone). */
  const attend = (name?: string) => {
    if (id && name) patch(id, { assignedTo: name }, { actor: 'Kiosk', action: 'Chose who is attending', detail: name })
    setAttended(true)
  }

  useEffect(() => {
    if (sent !== 'sending' || !id) return
    const t = window.setTimeout(() => setSlowFor(id), SEND_PATIENCE_MS)
    return () => window.clearTimeout(t)
  }, [sent, id])

  if (request && ended) {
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
          ) : asking ? (
            <StaffChoice staff={staffList} lang={ended.language} onPick={attend} />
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
        {showAway && <Away lang={ended.language} onStay={touch} onWipe={wipeAway} />}
      </div>
    )
  }

  return (
    <div onPointerDown={touch} onKeyDown={touch} onInput={touch}>
      {/* Hidden behind "Are you still there?": the form stays in memory (the customer may be back), but nothing of
          it is on show, and nothing in it can be reached. */}
      <div data-testid="form-first-holder" style={showAway ? { visibility: 'hidden' } : undefined} aria-hidden={showAway || undefined} inert={showAway}>
        <CatchError
          fallback={(error) => {
            const reload = isFailedLoad(error)
            return (
              <div className="kiosk kb kb-away-host">
                <WentWrong lang={language} reload={reload} onBack={reload ? () => window.location.reload() : () => leave(ended?.language ?? opened.language)} />
              </div>
            )
          }}
        >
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
              onActivity={present}
              voiceOn={sound}
              onVoiceOnChange={(on) => setVoiceSettings({ sound: on })}
              numbersVoice={numbersVoice}
              privacyMode={bankPrivacyMode()}
              listen={listen}
              handsFree
              confirmedLine={ended && !ended.id ? linesFor(ended.language).kioskNotSent : undefined}
              onExit={() => leave(ended?.language ?? opened.language)}
            />
          </Suspense>
        </CatchError>
      </div>
      {showAway && (
        <div className="kiosk kb kb-away-host">
          <Away lang={language} onStay={touch} onWipe={wipeAway} />
        </div>
      )}
    </div>
  )
}
