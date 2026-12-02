// What a real kiosk does once the form is confirmed: wait for the server, and say so if it cannot be sent.
import { useEffect, useRef, useState } from 'react'
import { linesFor, type Language } from '../../../features/language/lines'
import { SEND_PATIENCE_MS, sentState } from '../../../features/kiosk/sent'
import type { useStore } from '../../../app/store'

type Store = ReturnType<typeof useStore>

export function useSendState({ demo, confirmed, id, saving, sayTo, retrySave, lang }: { demo: boolean; confirmed: boolean; id: string | undefined; saving: Store['saving']; sayTo: Store['say']; retrySave: Store['retrySave']; lang: Language }) {
  // Confirmed: the form is sent to the staff. Only once the server has it, in the version the
  // customer confirmed, does the kiosk move on to say so and show its reference (it used to move on
  // a few seconds after "yes", whatever the save had done). Until then it waits calmly; and if it
  // can't be sent it says so, keeps their answers, and offers "Try again" and a staff member.
  const [slowFor, setSlowFor] = useState<string>()
  const sent = demo || !confirmed || !id ? undefined : sentState(id, saving, slowFor === id ? SEND_PATIENCE_MS : 0)
  useEffect(() => {
    if (sent !== 'sending' || !id) return
    const t = window.setTimeout(() => setSlowFor(id), SEND_PATIENCE_MS)
    return () => window.clearTimeout(t)
  }, [sent, id])
  // It failed once: from then on "Try again" and the staff member stay in reach until it is sent
  // (while it tries again too), and she says so aloud, once, for someone who is not reading.
  const [unsentFor, setUnsentFor] = useState<string>()
  if (sent === 'not-sent' && id && unsentFor !== id) setUnsentFor(id)
  const toldUnsent = useRef<string>(undefined)
  useEffect(() => {
    if (!unsentFor || toldUnsent.current === unsentFor) return
    toldUnsent.current = unsentFor
    sayTo(unsentFor, linesFor(lang).kioskNotSentSaid)
  }, [unsentFor, sayTo, lang])
  const sendAgain = () => {
    setSlowFor(undefined)
    retrySave()
  }
  return { sent, unsentFor, sendAgain }
}
