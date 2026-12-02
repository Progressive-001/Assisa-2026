import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { useStore } from '../../app/store'
import { kioskStarted } from '../../features/kiosk/kiosk'
import { linesFor, type Language } from '../../features/language/lines'
import { signInWithPassword } from '../../features/staff/staffApi'
import { setVoiceSettings } from '../../features/voice/settings'
import { useVoicePreload } from '../../features/voice/useVoice'
import KioskB from './KioskB'
import { openedFormFor, type OpenedForm } from '../../features/kiosk/openedForm'
import KioskFormFirst from './KioskFormFirst'
import LoginScreen from './LoginScreen'
import { useDialogFocus } from '../../lib/dialogFocus'
import { useScrollLock } from '../../lib/smoothScroll'

// The branch kiosk: a tablet on the wall of the banking hall. A staff member signs in and starts it;
// from then on each customer has one conversation with Assisa (KioskB), and the tablet is wiped for
// the next customer. Leaving the kiosk is for staff: their password, behind the small "Staff" button.

export default function KioskScreen() {
  const { session } = useStore()
  // Which voice services are set up, and, in Bank Privacy Mode, on-device listening made ready now
  // (not when the first customer speaks).
  useVoicePreload()
  // A kiosk started before on this tablet goes straight back to the welcome after a reload.
  const [started, setStartedState] = useState(() => kioskStarted.get())
  const setStarted = (on: boolean) => {
    kioskStarted.set(on)
    setStartedState(on)
  }
  // Each customer gets a fresh screen (nothing of the last one carries over), and the last one's
  // "Cleared" in their language. The sound is on again for them, whatever the last one chose.
  const [customer, setCustomer] = useState(0)
  const [cleared, setCleared] = useState<Language>()
  // The form the customer picked, on the form screen (it is mounted here, in the kiosk's own tree, so that listening
  // follows Bank Privacy Mode). None: the kiosk's own screens.
  const [opened, setOpened] = useState<OpenedForm>()
  const next = useCallback((last: Language) => {
    setCustomer((n) => n + 1)
    setCleared(last)
    setVoiceSettings({ sound: true })
  }, [])
  // Stable: the form screen's watch must not be restarted each time this screen draws.
  const closeForm = useCallback(
    (language: Language) => {
      setOpened(undefined)
      next(language)
    },
    [next]
  )
  useEffect(() => {
    if (!cleared) return
    const t = window.setTimeout(() => setCleared(undefined), 2600)
    return () => window.clearTimeout(t)
  }, [cleared, customer])
  if (!session) return <LoginScreen />
  if (!started) return <KioskSetup onStart={() => setStarted(true)} />
  if (opened) {
    return (
      <KioskFormFirst key={customer} opened={opened} onDone={closeForm} />
    )
  }
  return (
    <>
      <KioskB key={customer} onLeave={() => setStarted(false)} onNext={next} onOpenForm={(formId, handed, language) => setOpened(openedFormFor(formId, handed, language ?? 'en'))} />
      {cleared && <p className="kiosk-toast kiosk-cleared" role="status">{linesFor(cleared).kioskCleared}</p>}
    </>
  )
}

/** Signed in on the tablet: start the kiosk for this branch. */
function KioskSetup({ onStart }: { onStart: () => void }) {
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
        <div className="ks-actions">
          <button type="button" className="primary" onClick={onStart}>Start the kiosk</button>
          <button type="button" className="secondary" onClick={() => signOut()}>Sign out</button>
        </div>
      </div>
    </main>
  )
}

/** Staff only: leave the kiosk. With a staff account, its password; on the demo sign-in, a long press
 *  (or Enter or Space held down). It takes the keyboard when it opens (the password box, or "Hold to
 *  leave"), Tab stays inside it, and Escape is Cancel. */
export function LeaveKiosk({ onCancel, onLeave }: { onCancel: () => void; onLeave: () => void }) {
  useScrollLock()
  const { session } = useStore()
  const [password, setPassword] = useState('')
  const [wrong, setWrong] = useState(false)
  const [busy, setBusy] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  useDialogFocus(box, onCancel)
  // The long press: two seconds held, by finger, mouse or key. Letting go, or closing the card, stops it.
  const hold = useRef(0)
  const letGo = () => window.clearTimeout(hold.current)
  const press = () => {
    letGo()
    hold.current = window.setTimeout(onLeave, 2000)
  }
  useEffect(() => () => window.clearTimeout(hold.current), [])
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
    <div className="kiosk-leave" role="dialog" aria-modal="true" aria-labelledby="kl-title" ref={box}>
      <div className="kl-card">
        <h2 id="kl-title">Leave the kiosk</h2>
        {session?.email ? (
          <form onSubmit={submit}>
            <label htmlFor="kl-pass">Password for {session.name}</label>
            <input id="kl-pass" type="password" className="input" value={password} onChange={(e) => { setPassword(e.target.value); setWrong(false) }} />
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
                onPointerDown={press}
                onPointerUp={letGo}
                onPointerLeave={letGo}
                onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && !e.repeat && press()}
                onKeyUp={letGo}
                onBlur={letGo}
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
