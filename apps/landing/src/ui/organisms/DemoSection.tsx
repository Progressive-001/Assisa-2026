import { useCallback, useEffect, useRef, useState, type ComponentType } from 'react'
import SectionHead from '../molecules/SectionHead'
import type { FirstFit } from './KioskStage'
import StageWait from './kiosk/StageWait'

type Demo = ComponentType<{ first?: FirstFit }>

/** How near the section must be before its demo is fetched: within one screen above or below. */
const NEAR = '100% 0px'

/**
 * The demo, played by the product itself: the customer's conversation, then the bank's side.
 *
 * The demo's code (the staff app's kiosk and its stylesheet) is most of the site's weight, and the
 * section is several screens down the page. So it is fetched only when the visitor scrolls near it;
 * until then a placeholder of the stage's exact size holds its place (StageWait), so the page does
 * not move when the demo arrives.
 */
export default function DemoSection() {
  const stage = useRef<HTMLDivElement>(null)
  const [Demo, setDemo] = useState<Demo | null>(null)
  // What the placeholder measured, handed to the demo so it starts at that size.
  const [fit, setFit] = useState<FirstFit>()
  const onFit = useCallback((measured: FirstFit) => {
    setFit((had) => (had && had.room === measured.room && had.width === measured.width ? had : measured))
  }, [])

  useEffect(() => {
    const el = stage.current
    if (!el || Demo) return
    let asked = false
    let gone = false
    let tries = 0
    let again = 0
    const fetchDemo = () => {
      if (asked || gone) return
      asked = true
      import('./HeroScene').then(
        (m) => {
          if (!gone) setDemo(() => m.default)
        },
        // The download failed (a dropped connection): the placeholder stays. A few more tries by
        // itself, and after that coming near the section again tries once more.
        () => {
          asked = false
          if (++tries <= 3) again = window.setTimeout(fetchDemo, 3000)
        },
      )
    }
    const stop = () => {
      gone = true
      window.clearTimeout(again)
    }
    if (typeof IntersectionObserver === 'undefined') {
      fetchDemo()
      return stop
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) fetchDemo()
      },
      { rootMargin: NEAR },
    )
    observer.observe(el)
    return () => {
      observer.disconnect()
      stop()
    }
  }, [Demo])

  return (
    <section id="demo" className="demo-section">
      <div className="wrap">
        <SectionHead
          title="Watch Assisa Agent fill the form."
          lede="Start at the kiosk welcome, choose English or Pidgin, then pick the bank’s sample form or upload your own. The stage show follows the sample account-opening form as Assisa asks, fills it, and reads her answers back."
        />
        <div className="demo-stage" ref={stage}>
          {Demo ? <Demo first={fit} /> : <StageWait onFit={onFit} />}
        </div>
      </div>
    </section>
  )
}
