import { useEffect, useRef } from 'react'
import { hearingLevel } from '../../features/voice/level'
import { speakingLevel } from '../../features/voice/tts/player'
import GuestAvatar from './GuestAvatar'
import PointTag from './PointTag'

/** What the spoken conversation is doing now. */
export type LiveState = 'speaking' | 'hearing' | 'listening' | 'thinking' | 'waiting' | 'muted' | 'resting'

const DOTS = 11
const reduceMotion = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches

/**
 * Whose turn it is, at a glance, like two people talking across a counter: Assisa's "A" on the left,
 * the customer's picture on the right, joined by a line of dots. Light travels along the line toward
 * whoever should be listening, and the speaker's face rings with sound, following how loud their
 * voice really is. Older customers' biggest trouble with voice assistants is not knowing whose turn
 * it is, or whether they are heard; this answers both. Tapping the customer's picture starts
 * listening (or unmutes). With reduced motion on, it changes colour only.
 */
export default function TurnLine({ state, label, onTap, disabled, point }: { state: LiveState; label: string; onTap: () => void; disabled?: boolean; /** "Tap here", over the customer's picture, while Assisa asks them to tap it. */ point?: string }) {
  const root = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const el = root.current
    if (!el || reduceMotion()) return
    const dots = [...el.querySelectorAll<HTMLElement>('.tl-dot')]
    let level = 0
    let frame = 0
    const tick = (now: number) => {
      const t = now / 1000
      const target = state === 'speaking' ? speakingLevel() : state === 'hearing' ? hearingLevel() : 0
      // Rises quickly with a voice, settles slowly, so it moves like speech, not flicker.
      level += (target - level) * (target > level ? 0.3 : 0.08)
      el.style.setProperty('--level', level.toFixed(3))
      dots.forEach((d, i) => {
        let glow = 0
        if (state === 'speaking' || state === 'hearing') {
          // Light runs from the speaker to the listener: Assisa → you, or you → Assisa.
          const along = state === 'speaking' ? i : DOTS - 1 - i
          glow = Math.max(0, Math.sin(along * 0.75 - t * 7)) * (0.35 + level * 0.65)
        } else if (state === 'listening') {
          // Your turn: the dots by your picture breathe.
          glow = i > DOTS / 2 ? 0.35 + 0.3 * Math.sin(t * 2.4) : 0
        } else if (state === 'thinking') {
          glow = i === Math.floor((t * 7) % DOTS) ? 1 : 0
        }
        d.style.setProperty('--glow', glow.toFixed(3))
      })
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => {
      cancelAnimationFrame(frame)
      el.style.setProperty('--level', '0')
      dots.forEach((d) => d.style.setProperty('--glow', '0'))
    }
  }, [state])

  return (
    <div ref={root} className={`turn-line is-${state}`}>
      <span className="tl-face tl-assisa" aria-hidden="true">
        A<span className="tl-ring" />
      </span>
      <span className="tl-trail" aria-hidden="true">
        {Array.from({ length: DOTS }, (_, i) => <i key={i} className="tl-dot" />)}
      </span>
      <button type="button" className={`tl-face tl-you${point ? ' is-pointed' : ''}`} onClick={onTap} disabled={disabled} aria-label={label} title={label}>
        {point && <PointTag text={point} className="is-above" />}
        <GuestAvatar size={34} label="You" />
        <span className="tl-ring" aria-hidden="true" />
        {state === 'muted' && (
          <span className="tl-badge" aria-hidden="true">
            <svg viewBox="0 0 24 24"><path d="M19 11h-2c0 .74-.16 1.43-.43 2.05l1.47 1.47A6.9 6.9 0 0 0 19 11ZM15 11.17V5a3 3 0 0 0-5.94-.6L15 10.34v.83ZM4.27 3 3 4.27l6 6V11a3 3 0 0 0 4.52 2.59l1.66 1.66A4.95 4.95 0 0 1 7 11H5a7 7 0 0 0 6 6.92V21h2v-3.08c.91-.13 1.77-.45 2.54-.9L19.73 21 21 19.73 4.27 3Z" fill="currentColor" /></svg>
          </span>
        )}
        {/* Resting (nobody spoke for a while): a pause sign, not a crossed-out microphone. */}
        {state === 'resting' && (
          <span className="tl-badge is-pause" aria-hidden="true">
            <svg viewBox="0 0 24 24"><path d="M7 5h3.5v14H7V5Zm6.5 0H17v14h-3.5V5Z" fill="currentColor" /></svg>
          </span>
        )}
      </button>
    </div>
  )
}
