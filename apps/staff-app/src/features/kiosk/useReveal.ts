// The screen's side of "Show my details" (features/kiosk/reveal.ts): whether this conversation's
// private details are shown in full now, and the seconds left before they hide again.
import { useEffect, useState, useSyncExternalStore } from 'react'
import { hideDetails, revealedUntil, secondsLeft, watchReveal } from './reveal'

/** Until when this conversation's details are shown in full (nothing while they are hidden). */
function useRevealedUntil(id: string | undefined): number | undefined {
  return useSyncExternalStore(
    watchReveal,
    () => revealedUntil(id),
    () => undefined,
  )
}

/** The customer asked to see their details, and the time isn't up. */
export function useRevealed(id: string | undefined): boolean {
  return useRevealedUntil(id) !== undefined
}

/** The seconds left before they hide again, counting down; nothing while they are hidden. */
export function useRevealLeft(id: string | undefined): number | undefined {
  const until = useRevealedUntil(id)
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (until === undefined) return
    const tick = window.setInterval(() => {
      // Time's up: hidden everywhere at once, even if the store's own clock is running late.
      if (Date.now() >= until) hideDetails()
      setNow(Date.now())
    }, 250)
    return () => window.clearInterval(tick)
  }, [until])
  // (Before the first tick `now` is from when the control appeared: `secondsLeft` never says more
  // than the whole time.)
  return until === undefined ? undefined : secondsLeft(until, now)
}
