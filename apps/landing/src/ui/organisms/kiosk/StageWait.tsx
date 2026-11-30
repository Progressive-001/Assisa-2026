// The demo's place on the page, held until the demo itself has arrived.
//
// The demo is the heaviest thing on the site (the staff app's own kiosk and its stylesheet), so it is
// fetched only when the visitor scrolls near it. Until then this is drawn where it will be: a quiet
// block of the stage's exact size (stageFit works that out the way the stage does), over the stage's
// own strip of controls, which is kept invisible so its height is reserved too. When the demo
// arrives it takes this place, and nothing on the page moves.

import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import StageBar from './StageBar'
import { stageBox, useScreenRoom } from './stageFit'

const nothing = () => {}

export default function StageWait({ onFit }: { onFit: (fit: { room: number; width: number }) => void }) {
  const shell = useRef<HTMLDivElement>(null)
  const column = useRef<HTMLDivElement>(null)
  const room = useScreenRoom(shell, false)
  const [width, setWidth] = useState(0)

  // The column's width, kept up as the window changes.
  useLayoutEffect(() => {
    const el = column.current
    if (!el) return
    const measure = () => setWidth(el.clientWidth)
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  // What was measured is handed on, so the stage starts at this size instead of finding it again.
  useEffect(() => {
    if (room > 0 && width > 0) onFit({ room, width })
  }, [room, width, onFit])

  const box = stageBox(width, room)
  return (
    <div ref={shell} className="kiosk-stage">
      <div ref={column} className="kiosk-stage-screen">
        <div className="kiosk-wait" style={box ?? undefined} />
      </div>
      {/* Not shown and not reachable: only its height counts, until the real strip replaces it. */}
      <div className="kiosk-wait-bar" aria-hidden="true" inert>
        <StageBar full={false} onFull={nothing} paused={false} onPause={nothing} sound={false} onSound={nothing} />
      </div>
    </div>
  )
}
