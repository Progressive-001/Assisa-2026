import { useEffect, useState } from 'react'
import useInView from './useInView'
import usePrefersReducedMotion from './usePrefersReducedMotion'

/**
 * One card in a row is "in focus" at a time; the others dim (see `.spot` styles), but stay readable
 * and are always read in full by screen readers. Focus moves on by itself every `interval` ms while
 * the row is on screen. Hovering a card brings it forward and pauses the rotation until the pointer
 * leaves; clicking or tapping a card, or moving keyboard focus into it, picks it and stops the rotation.
 * With reduced motion there is no rotation and no dimming. Cards never move position.
 */
export default function useSpotlight(count: number, interval = 5000) {
  const [ref, inView] = useInView<HTMLDivElement>(0.35)
  const [active, setActive] = useState(0)
  const [hovering, setHovering] = useState(false)
  const [picked, setPicked] = useState(false)
  const reducedMotion = usePrefersReducedMotion()
  const enabled = !reducedMotion && count > 1

  useEffect(() => {
    if (!enabled || !inView || hovering || picked) return
    const timer = window.setTimeout(() => setActive((current) => (current + 1) % count), interval)
    return () => window.clearTimeout(timer)
  }, [active, enabled, inView, hovering, picked, count, interval])

  const pick = (index: number) => {
    setActive(index)
    setPicked(true)
  }

  const cardProps = (index: number) => ({
    'data-spot': enabled ? (index === active ? 'on' : 'off') : undefined,
    onMouseEnter: () => {
      setActive(index)
      setHovering(true)
    },
    onMouseLeave: () => setHovering(false),
    onClick: () => pick(index),
    // A link or button inside the card received keyboard focus.
    onFocus: () => pick(index),
  })

  return { ref, cardProps }
}
