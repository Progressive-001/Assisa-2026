import { useEffect, useRef, useState, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent, type RefObject } from 'react'

type Thumb = { size: number; at: number; needed: boolean }

/**
 * Our own slim scrollbar for a scrolling area, in place of the browser's grey one. The area still
 * scrolls natively (wheel, touch, keyboard); this only draws a rail with a lime handle that shows
 * while you hover or scroll, can be dragged, and fades the area's top and bottom edges while there
 * is more to see. Put it beside the scrolling element, inside a parent with class "scroll-wrap".
 */
export default function ScrollRail({ target }: { target: RefObject<HTMLElement | null> }) {
  const [thumb, setThumb] = useState<Thumb>({ size: 0, at: 0, needed: false })
  const [active, setActive] = useState(false)
  const rail = useRef<HTMLDivElement>(null)
  const drag = useRef<{ startY: number; startTop: number } | null>(null)

  useEffect(() => {
    const el = target.current
    if (!el) return
    let idle = 0
    const measure = () => {
      const { scrollTop, scrollHeight, clientHeight } = el
      const needed = scrollHeight > clientHeight + 2
      const track = rail.current?.clientHeight ?? clientHeight
      const size = needed ? Math.max(36, (clientHeight / scrollHeight) * track) : 0
      const at = needed ? (scrollTop / (scrollHeight - clientHeight)) * (track - size) : 0
      setThumb({ size, at, needed })
      // Fade the edges where there is more to scroll to.
      el.classList.toggle('fade-top', needed && scrollTop > 4)
      el.classList.toggle('fade-bottom', needed && scrollTop + clientHeight < scrollHeight - 4)
    }
    const wake = () => {
      setActive(true)
      window.clearTimeout(idle)
      idle = window.setTimeout(() => !drag.current && setActive(false), 1200)
    }
    const onScroll = () => {
      measure()
      wake()
    }
    el.classList.add('no-native-scroll')
    el.addEventListener('scroll', onScroll, { passive: true })
    el.addEventListener('pointerenter', wake)
    const resized = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null
    resized?.observe(el)
    // The content inside changes size too (new messages, a section opening).
    const changed = typeof MutationObserver !== 'undefined' ? new MutationObserver(measure) : null
    changed?.observe(el, { childList: true, subtree: true })
    const first = requestAnimationFrame(measure)
    return () => {
      cancelAnimationFrame(first)
      window.clearTimeout(idle)
      el.removeEventListener('scroll', onScroll)
      el.removeEventListener('pointerenter', wake)
      resized?.disconnect()
      changed?.disconnect()
    }
  }, [target])

  const onPointerDown = (e: ReactPointerEvent<HTMLSpanElement>) => {
    const el = target.current
    if (!el) return
    e.preventDefault()
    e.currentTarget.setPointerCapture(e.pointerId)
    drag.current = { startY: e.clientY, startTop: el.scrollTop }
    setActive(true)
  }
  const onPointerMove = (e: ReactPointerEvent<HTMLSpanElement>) => {
    const el = target.current
    const track = rail.current?.clientHeight ?? 0
    if (!el || !drag.current || track <= thumb.size) return
    const ratio = (el.scrollHeight - el.clientHeight) / (track - thumb.size)
    el.scrollTo({ top: drag.current.startTop + (e.clientY - drag.current.startY) * ratio })
  }
  const onPointerUp = () => {
    drag.current = null
    setActive(false)
  }
  // A click on the rail itself moves a page towards it.
  const onRailClick = (e: ReactMouseEvent<HTMLDivElement>) => {
    const el = target.current
    if (!el || e.target !== e.currentTarget) return
    const below = e.nativeEvent.offsetY > thumb.at + thumb.size
    el.scrollBy({ top: (below ? 1 : -1) * el.clientHeight * 0.9, behavior: 'smooth' })
  }

  if (!thumb.needed) return null
  return (
    <div ref={rail} className={`scroll-rail${active ? ' is-active' : ''}`} aria-hidden="true" onClick={onRailClick}>
      <span
        className="scroll-thumb"
        style={{ height: thumb.size, transform: `translateY(${thumb.at}px)` }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
      />
    </div>
  )
}
