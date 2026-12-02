// The phone's paper-follow: turn the screen to the paper while an answer is written into a box.
import { useEffect, useRef, useState } from 'react'
import { paperHoldMs, snapshotOf, writtenKeys, type Snapshot } from '../../../features/kiosk/follow'
import type { AssistedRequest, Workflow } from '../../../types'

export function usePaperFollow(request: AssistedRequest | undefined, form: Workflow | undefined) {
  /*
   * On a phone the screen turns to the paper when an answer lands in a box, and back to the
   * conversation afterwards — so a visitor watches each answer go into its box, and never loses the
   * chat to do it. What it watches is the boxes themselves: a
   * value arriving (or being corrected) is the moment worth seeing. Keying it on `request.pending`
   * would only fire while an AI call is in flight, which in practice mode never happens at all.
   */
  // The boxes an answer just landed in, while the screen is turned to the paper to show them: the
  // form brings the first of them (in its own order) to the middle and marks them all. A new answer
  // while it is up starts the count again, on the new boxes. The decisions: features/kiosk/follow.ts.
  const [turned, setTurned] = useState<{ keys: string[]; hold: number } | null>(null)
  const showPaper = !!turned
  const seen = useRef<{ id?: string; values: Snapshot }>({ values: {} })
  useEffect(() => {
    if (!request || !form) return
    const now = snapshotOf(request.values)
    // A new conversation: what it starts with was not just written.
    const before = seen.current.id === request.id ? seen.current.values : now
    seen.current = { id: request.id, values: now }
    const keys = writtenKeys(before, now, form.fields.map((f) => f.key))
    if (!keys.length) return
    setTurned({ keys, hold: paperHoldMs(keys.map((k) => request.values[k]?.value ?? '')) })
  }, [request, form])
  // Left on the paper long enough to read the answer in its box, then back to what she is saying.
  useEffect(() => {
    if (!turned) return
    const t = setTimeout(() => setTurned(null), turned.hold)
    return () => clearTimeout(t)
  }, [turned])
  return { turned, setTurned, showPaper }
}
