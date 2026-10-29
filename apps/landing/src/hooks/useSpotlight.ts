import { useEffect, useState } from 'react'
import useInView from './useInView'
import usePrefersReducedMotion from './usePrefersReducedMotion'

/**
 * One card in a row is "in focus" at a time; the others are dimmed (see `.spot` styles).
 * Focus moves on by itself every `interval` ms while the row is on screen, and jumps to
 * whichever card the visitor hovers or tabs into. Cards never move position.
 */
export default function useSpotlight(count: number, interval = 5000) {
  const [ref, inView] = useInView<HTMLDivElement>(0.35)
  const [active, setActive] = useState(0)
  const [hovering, setHovering] = useState(false)
  const reducedMotion = usePrefersReducedMotion()
  const enabled = !reducedMotion && count > 1

  useEffect(() => {
    if (!enabled || !inView || hovering) return
    const timer = window.setTimeout(() => setActive((current) => (current + 1) % count), interval)
    return () => window.clearTimeout(timer)
  }, [active, enabled, inView, hovering, count, interval])

  const cardProps = (index: number) => ({
    'data-spot': enabled ? (index === active ? 'on' : 'off') : undefined,
    onMouseEnter: () => {
      setActive(index)
      setHovering(true)
    },
    onMouseLeave: () => setHovering(false),
    onFocus: () => setActive(index),
  })

  return { ref, cardProps }
}
