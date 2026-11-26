// The real /try screen, mounted in the landing page inside the Stageshow stage.
//
// Nothing here draws any part of the demo. The welcome, the questions, the conversation, the live bank
// form, the staff side and the end are the staff app's own components (KioskB and everything it brings
// with it: ChatPanel, KioskForm, DemoBankView, DemoEnd, KioskWelcomeArt), wearing the staff app's own
// stylesheet — scoped to this box by scripts/kiosk-css.mjs, so it paints this box exactly as /try
// paints a tablet, and nothing else on the page.
//
// Two promises this file keeps:
//   · nothing on this page can reach a server: fetch is refused inside the demo, so no AI, no voice
//     clip and no visit count can be called;
//   · Assisa's sound is off, so a screen is never held up waiting for a voice to finish. Every word she
//     would say is on the screen, exactly as at the kiosk with its sound turned down.

import { useCallback, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState, forwardRef, type ReactNode } from 'react'
import KioskB from '../../../../../staff-app/src/ui/screens/KioskB'
import { setKiosk, setSelfPlaying } from '../../../../../staff-app/src/features/kiosk/kiosk'
import { setGuest } from '../../../../../staff-app/src/features/guest/guest'
import { setVoiceSettings } from '../../../../../staff-app/src/features/voice/settings'
import type { AssistedRequest } from '../../../../../staff-app/src/types'
import { DemoStore } from './DemoStore'
import '../../../styles/home/kiosk-real.css'

/** What the stage's script can ask of the mounted screen. */
export type KioskHandle = {
  /** The box the kiosk is drawn in: everything the script looks for is inside it. */
  root(): HTMLElement | null
  /** A fresh visit, from the welcome. */
  restart(): void
  /** The customer's own words, said to Assisa, as tapping a made-up detail or an answer would say them. */
  say(text: string): void
  /** Put the demo's sound back on or off (the kiosk's own speaker button does the same). */
  sound(on: boolean): void
}

/** The page's own fetch, kept so it can be put back when the demo goes. */
let realFetch: typeof window.fetch | undefined

/**
 * Refuse every request made from inside the demo. Nothing in the demo needs one: no AI, no voice, no
 * saving, no counting. Installed while the section is on the page, and put back on the way out — the
 * landing page's own contact form must still be able to send.
 */
const refused = () => Promise.reject(new Error('The demo on this page stays on this page.'))

export type KioskRealProps = {
  /** The conversation changed: the stage redraws, and follows Assisa to the desk when it is time. */
  onChange?: (requests: AssistedRequest[]) => void
  /** "Get started with Assisa" at the end of the demo: back to the top of the loop. */
  onDone?: () => void
  children?: ReactNode
}

const KioskReal = forwardRef<KioskHandle, KioskRealProps>(function KioskReal({ onChange, onDone }, ref) {
  const [visit, setVisit] = useState(0)
  const box = useRef<HTMLDivElement>(null)
  // The store's own `converse`, once the conversation has started (it changes with each store).
  const speak = useRef<(text: string) => void>(() => {})
  const ready = useCallback((converse: (text: string) => void) => {
    speak.current = converse
  }, [])

  // Requests are refused from before the kiosk's own start-up work runs (a layout effect comes before
  // every ordinary effect, the kiosk's included): the kiosk asks for the demo's list of forms as it
  // mounts, and that first request used to leave the page before the refusal was in place.
  useLayoutEffect(() => {
    realFetch = realFetch ?? window.fetch
    window.fetch = refused as typeof window.fetch
    return () => {
      window.fetch = realFetch as typeof window.fetch
    }
  }, [])

  // The kiosk's own switches, before it mounts: it is the kiosk, in its guest demo, with the sound off.
  useEffect(() => {
    // The kiosk's demo, playing itself: no microphone is opened, so a browser never asks this page's
    // visitor for permission. `setSelfPlaying` says so beside `setKiosk`: the screen leaves out what
    // only a person at the tablet could use (asking them to tap or talk), and the walkthrough answers
    // with the demo's own words.
    setKiosk(true)
    setSelfPlaying(true)
    setGuest(true)
    // The sound is off, and so are the ears: the browser's own listening, never a service, and no
    // "listening is getting ready" line while a download that can't happen is attempted.
    setVoiceSettings({ sound: false, listen: 'browser' })
    return () => {
      setKiosk(false)
      setSelfPlaying(false)
      setGuest(false)
    }
  }, [])

  const restart = useCallback(() => setVisit((n) => n + 1), [])
  // Passed down as one function, so a redraw never looks like a change to the store.
  const changed = useCallback((requests: AssistedRequest[]) => onChange?.(requests), [onChange])
  useImperativeHandle(
    ref,
    () => ({
      root: () => box.current,
      restart,
      say: (text) => speak.current(text),
      sound: (on) => setVoiceSettings({ sound: on }),
    }),
    [restart],
  )

  return (
    <div ref={box} className="sk-scope">
      <DemoStore key={visit} onChange={changed} onReady={ready}>
        <KioskB
          demo={{ onGetStarted: () => onDone?.(), selfPlaying: true }}
          onNext={() => setVisit((n) => n + 1)}
          onLeave={() => setVisit((n) => n + 1)}
        />
      </DemoStore>
    </div>
  )
})

export default KioskReal
