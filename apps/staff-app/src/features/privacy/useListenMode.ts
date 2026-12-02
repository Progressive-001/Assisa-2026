// Where the form screen turns a customer's voice into words: this tablet ('on-device'), the cloud ('cloud'), or, for
// the public demo, 'auto': the cloud until the visitor's own device proves it can listen for itself, then the device
// (form-first/src/lib/autoListening.ts). The bank's kiosk is never 'auto'.
//
// A signed-in tablet is on the device whenever Bank Privacy Mode is on OR is not known yet (the server has not
// answered the status call, or could not be reached): never the cloud on a guess. Only a guest (the public
// demo) is 'auto', and only a signed-in tablet that the server has said is NOT in Bank Privacy Mode is in the cloud.
// The answer is read again once the status call settles, and asked again while it is still not known.

import { useEffect, useReducer } from 'react'
import { probeVoice } from '../voice/tts/cloudTts'
import { isGuest } from '../guest/guest'
import { mustStayOnDevice, privacyKnown } from './bankMode'

export type ListenWhere = 'cloud' | 'on-device' | 'auto'

/** How long to wait before asking the server again, while it is still not known whether it is in the mode. */
export const ASK_AGAIN_MS = 10_000

export const listenWhere = (): ListenWhere => (isGuest() ? 'auto' : mustStayOnDevice() ? 'on-device' : 'cloud')

export function useListenMode(): ListenWhere {
  const [, redraw] = useReducer((n: number) => n + 1, 0)
  useEffect(() => {
    let live = true
    let timer: ReturnType<typeof setTimeout> | undefined
    const ask = () =>
      void probeVoice().then(() => {
        if (!live) return
        redraw()
        // Still not known (the server could not be reached): the screen stays on the device, and asks again.
        if (!privacyKnown()) timer = setTimeout(ask, ASK_AGAIN_MS)
      })
    ask()
    return () => {
      live = false
      clearTimeout(timer)
    }
  }, [])
  return listenWhere()
}
