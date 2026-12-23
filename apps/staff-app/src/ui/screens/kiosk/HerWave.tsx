// Assisa's line on the /try welcome, between the question and the choices.
//
// It tells the visitor one thing: whether she is speaking. Silent, it is a straight lime line.
// While she speaks it makes waves that move along it. When she stops, the waves sink back into
// the straight line. With reduced motion nothing moves: the line holds one wave while she speaks.
import { useEffect, useRef } from 'react'
import { STRAIGHT, WAVE_HEIGHT, WAVE_WIDTH, voiceLevel, wavePath } from '../../../lib/herWave'

/** The waves come up quickly when she starts, and sink a little more slowly when she stops. */
const UP = 14
const DOWN = 7

export function HerWave({ speaking }: { speaking: boolean }) {
  const line = useRef<SVGPathElement>(null)
  const level = useRef(0)
  const seconds = useRef(0)

  useEffect(() => {
    const path = line.current
    if (!path) return
    const still = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches
    if (import.meta.env.MODE === 'test' || still || typeof requestAnimationFrame !== 'function') {
      level.current = speaking ? 0.6 : 0
      path.setAttribute('d', wavePath(level.current, 0))
      return
    }
    let frame = 0
    let last = performance.now()
    const draw = (now: number) => {
      const passed = Math.min(0.05, Math.max(0, (now - last) / 1000))
      last = now
      seconds.current += passed
      const want = speaking ? voiceLevel(seconds.current) : 0
      level.current += (want - level.current) * Math.min(1, passed * (want > level.current ? UP : DOWN))
      if (!speaking && level.current < 0.004) {
        // Straight again, and nothing more to draw until she next speaks.
        level.current = 0
        path.setAttribute('d', STRAIGHT)
        return
      }
      path.setAttribute('d', wavePath(level.current, seconds.current))
      frame = requestAnimationFrame(draw)
    }
    frame = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(frame)
  }, [speaking])

  return (
    <div className={`kp-wave${speaking ? ' is-speaking' : ''}`} aria-hidden="true">
      <svg viewBox={`0 0 ${WAVE_WIDTH} ${WAVE_HEIGHT}`} fill="none" focusable="false">
        <path ref={line} d={STRAIGHT} stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </div>
  )
}
