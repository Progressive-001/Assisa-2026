import { useRef, useState, type AnimationEvent, type CSSProperties, type KeyboardEvent, type ReactNode, type TouchEvent } from 'react'
import useInView from '../../lib/hooks/useInView'
import usePrefersReducedMotion from '../../lib/hooks/usePrefersReducedMotion'

export type DeckItem = {
  id: string
  /** Short name, used to label the card when it sits behind and can be brought forward. */
  label: string
  content: ReactNode
}

type StackedDeckProps = {
  items: DeckItem[]
  active: number
  onChange: (index: number) => void
  /** How many cards peek out behind the front one. */
  layers?: number
  /** Auto-advance to the next card after this many milliseconds. */
  autoplay?: number
  className?: string
  label: string
}

/**
 * One card in front with its full content; the following cards sit behind it,
 * shifted right, dimmed and fading out. Clicking (or pressing Enter on) a card
 * behind brings it to the front.
 *
 * With `autoplay`, a progress line fills along the front card and the deck moves
 * on when it completes. It pauses while hovered, focused, or off screen.
 */
export default function StackedDeck({ items, active, onChange, layers = 2, autoplay, className, label }: StackedDeckProps) {
  const count = items.length
  const shown = Math.min(layers, count - 1)
  const touchStart = useRef<{ x: number; y: number } | null>(null)
  const [deckRef, inView] = useInView<HTMLDivElement>(0.35)
  const [hovered, setHovered] = useState(false)
  const [focused, setFocused] = useState(false)
  const reducedMotion = usePrefersReducedMotion()

  const next = () => onChange((active + 1) % count)
  const canAutoplay = Boolean(autoplay) && count > 1 && !reducedMotion
  const running = canAutoplay && inView && !hovered && !focused

  // Swipe left/right on touch screens, where the cards behind are too thin to tap.
  const onTouchStart = (event: TouchEvent) => {
    const t = event.touches[0]
    touchStart.current = { x: t.clientX, y: t.clientY }
  }
  const onTouchEnd = (event: TouchEvent) => {
    const start = touchStart.current
    touchStart.current = null
    if (!start) return
    const t = event.changedTouches[0]
    const dx = t.clientX - start.x
    if (Math.abs(dx) < 40 || Math.abs(dx) < Math.abs(t.clientY - start.y)) return
    onChange((active + (dx < 0 ? 1 : -1) + count) % count)
  }

  const onProgressEnd = (event: AnimationEvent) => {
    if (event.target === event.currentTarget) next()
  }

  return (
    <div
      ref={deckRef}
      className={['deck', className, running ? 'is-running' : ''].filter(Boolean).join(' ')}
      style={{ '--deck-layers': shown, '--deck-autoplay': `${autoplay ?? 0}ms` } as CSSProperties}
      role="group"
      aria-roledescription="card stack"
      aria-label={label}
      onTouchStart={onTouchStart}
      onTouchEnd={onTouchEnd}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocus={(event) => {
        // Pause for keyboard focus only; a mouse click also focuses a card but should not stop autoplay.
        if ((event.target as HTMLElement).matches(':focus-visible')) setFocused(true)
      }}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setFocused(false)
      }}
    >
      {items.map((item, index) => {
        const depth = (index - active + count) % count
        const isFront = depth === 0
        const isHidden = depth > shown
        const bringForward = () => onChange(index)
        const onKeyDown = (event: KeyboardEvent) => {
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault()
            bringForward()
          }
        }

        return (
          <div
            key={item.id}
            className="deck-card"
            data-depth={isHidden ? 'hidden' : depth}
            style={{ '--d': Math.min(depth, shown + 1), zIndex: count - depth } as CSSProperties}
            {...(isFront
              ? {}
              : {
                  role: 'button',
                  tabIndex: isHidden ? -1 : 0,
                  'aria-label': `Show: ${item.label}`,
                  'aria-hidden': isHidden || undefined,
                  onClick: bringForward,
                  onKeyDown,
                })}
          >
            {item.content}
            {isFront && canAutoplay && (
              <span key={`progress-${active}`} className="deck-progress" aria-hidden="true" onAnimationEnd={onProgressEnd} />
            )}
          </div>
        )
      })}
    </div>
  )
}
