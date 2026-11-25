// Recording the bank's ID check from the console or the desk. The check is the server's record
// (server/requests.ts): it writes the result, its reference, who recorded it and when. The screen
// only shows what the server answered; it can't mark anyone verified by itself.
import { useCallback, useRef, useState } from 'react'
import { useStore } from '../../app/store'
import type { IdentityState } from '../../types'
import { isGuest } from '../guest/guest'
import { opaqueRef } from './fields'
import { recordIdCheck } from './saved'

/** Said to the staff member when the check couldn't be recorded (nothing changed). */
export const ID_CHECK_TROUBLE = 'The ID check couldn’t be recorded. Check the connection, then try again.'

/** `check(result)`: record it as the signed-in staff member. `busy` while the server is asked;
 *  `trouble` when it couldn't be recorded. */
export function useIdCheck(id: string) {
  const { session, requests, identity, retrySave } = useStore()
  const [busy, setBusy] = useState(false)
  const [trouble, setTrouble] = useState<string | null>(null)
  const running = useRef(false)
  const example = !!requests.find((r) => r.id === id)?.example

  const check = useCallback(
    async (state: IdentityState) => {
      if (running.current) return
      // "Try the demo" and the synthetic examples are never saved: the check stays on this screen.
      if (isGuest() || example || !session) return identity(id, state, state === 'verified' ? opaqueRef() : undefined)
      running.current = true
      setBusy(true)
      setTrouble(null)
      try {
        // Not saved yet (just started, or the connection was down): saved first, then recorded.
        const recorded = await recordIdCheck(session, id, state, retrySave)
        identity(id, recorded.state, recorded.ref)
      } catch {
        setTrouble(ID_CHECK_TROUBLE)
      } finally {
        running.current = false
        setBusy(false)
      }
    },
    [session, example, id, identity, retrySave],
  )
  return { check, busy, trouble }
}
