// Two small hooks of the kiosk: a wide screen, and a countdown.
import { useEffect, useState } from 'react'

/** A wide screen: the form sits beside the conversation. Narrower: behind the "Form" button. */
const WIDE = '(min-width: 960px)'
export function useWide() {
  const [wide, setWide] = useState(() => typeof matchMedia !== 'undefined' && matchMedia(WIDE).matches)
  useEffect(() => {
    const query = matchMedia(WIDE)
    const change = () => setWide(query.matches)
    query.addEventListener('change', change)
    return () => query.removeEventListener('change', change)
  }, [])
  return wide
}

/** Seconds left, one a second; at none, `onEnd`. */
export function useCountdown(total: number, onEnd: () => void) {
  const [left, setLeft] = useState(total)
  useEffect(() => {
    if (left <= 0) return onEnd()
    const t = window.setTimeout(() => setLeft((n) => n - 1), 1000)
    return () => window.clearTimeout(t)
  }, [left, onEnd])
  return left
}
