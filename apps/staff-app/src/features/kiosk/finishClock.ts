// The kiosk's last screen: the customer's ticket number and who to see. It stays until they tap
// "Done", so there is time to copy the number down (it used to clear after 15 seconds, whatever they
// were doing). Only a screen left alone clears by itself, for the next customer: after a long quiet
// spell it counts down, and any touch stops the count.
import { useEffect, useState } from 'react'
import { FINISH_CLEAR_S, FINISH_STAYS_S } from './kiosk'

/** Seconds left before the screen clears, once it has been left alone long enough; nothing
 *  (undefined) while it simply stays. `idle`: seconds since the screen was last touched. */
export function finishLeft(idle: number): number | undefined {
  if (idle < FINISH_STAYS_S) return undefined
  return Math.max(0, FINISH_STAYS_S + FINISH_CLEAR_S - idle)
}

/** The finish screen's clock: the seconds left while it counts down (see `finishLeft`), and `onDone`
 *  when it reaches none. A touch or a key anywhere on the screen starts the quiet spell again. */
export function useFinishClock(onDone: () => void): number | undefined {
  const [idle, setIdle] = useState(0)
  useEffect(() => {
    const tick = window.setInterval(() => setIdle((n) => n + 1), 1000)
    const touched = () => setIdle(0)
    window.addEventListener('pointerdown', touched)
    window.addEventListener('keydown', touched)
    return () => {
      window.clearInterval(tick)
      window.removeEventListener('pointerdown', touched)
      window.removeEventListener('keydown', touched)
    }
  }, [])
  const left = finishLeft(idle)
  useEffect(() => {
    if (left === 0) onDone()
  }, [left, onDone])
  return left
}
