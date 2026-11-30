import { useEffect, useRef, useState } from 'react'
import { PAGE_HEIGHT, PAGE_WIDTH, PRINT, type Paper, type Placed } from '../../features/forms/paper'
import { cameraFor, layOutPaperPages, type View } from '../../features/kiosk/camera'
import PaperPage from './PaperPage'

// The paper on the screen: the pages in their world, the camera's transform, and the ink.
//
// The transform is the reference's: one `scale` and one `translate`, applied to the world, animated
// with a single easing curve. The ink is drawn inside the same transformed world (not on top of it in
// screen space) so an answer is always exactly in its box, at any zoom, and the cursor — which is in
// screen space, so it stays the same size — is placed by the caller from the camera's arithmetic.

type Props = {
  paper: Paper
  /** The box to hold in view, or null for the whole form. */
  target: Placed | null
  /** What is written, by field key. */
  written: ReadonlyMap<string, string>
  /** The option chosen, by field key, for tick boxes. */
  ticked: ReadonlyMap<string, string>
  bank: string
  code: string
  title: string
  subtitle: string
  /** Marked while a write is in flight: the box draws its ink in. */
  writing?: string | null
}

/** How long the camera takes to travel between two boxes. The reference's is 0.72s. */
const TRAVEL_MS = 720

/** The ink for one box, in page units. The hand's size follows the box it is written in. */
function inkStyle(placed: Placed, text: string): React.CSSProperties {
  const { rect } = placed
  if (placed.as === 'cells') {
    const size = Math.min(rect.h * 0.78, (rect.w / (placed.cells ?? 8)) * 0.9)
    return { fontSize: size, lineHeight: 1 }
  }
  if (placed.as === 'tall') {
    // A long answer: fit by height, and smaller still when it runs to many lines.
    const size = Math.min(rect.h * 0.22, (rect.w / Math.max(text.length, 1)) * 2.6)
    return { fontSize: Math.max(11, size), lineHeight: 1.3 }
  }
  // One line in a box: by the box's height, but never wider than the box is.
  const byHeight = rect.h * 0.62
  const byWidth = (rect.w / Math.max(text.length, 1)) * 1.55
  return { fontSize: Math.max(12, Math.min(byHeight, byWidth)), lineHeight: 1 }
}

export default function PaperStage({ paper, target, written, ticked, bank, code, title, subtitle, writing }: Props) {
  const host = useRef<HTMLDivElement>(null)
  const [view, setView] = useState<View>({ width: 0, height: 0 })

  // Measure the window the camera looks through. Until it has a size nothing is drawn: a camera
  // worked out against a zero-width window puts the sheet in a corner and leaves it there.
  useEffect(() => {
    const el = host.current
    if (!el) return
    const read = () => setView({ width: el.clientWidth, height: el.clientHeight })
    read()
    const watcher = new ResizeObserver(read)
    watcher.observe(el)
    return () => watcher.disconnect()
  }, [])

  const ready = view.width > 0 && view.height > 0
  const layout = ready ? layOutPaperPages(paper, view) : null
  const camera = layout ? cameraFor(target, paper, view, layout) : null

  // Travel, not teleport: the sheet slides to the new box. Under reduced motion it is simply there.
  const [settled, setSettled] = useState(false)
  useEffect(() => {
    if (!camera) return
    setSettled(false)
    const still = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
    if (still) {
      setSettled(true)
      return
    }
    const t = window.setTimeout(() => setSettled(true), TRAVEL_MS)
    return () => window.clearTimeout(t)
  }, [camera?.x, camera?.y, camera?.scale])

  /** The answer as it is written down: a ticked option, a cell row, or words. */
  const inkFor = (placed: Placed) => {
    if (placed.as === 'tick') return ticked.has(placed.key) && ticked.get(placed.key) === placed.option ? '✓' : ''
    return written.get(placed.key) ?? ''
  }

  return (
    <div ref={host} className="pp-stage" data-settled={settled ? 'true' : undefined}>
      {camera && (
        <div
          className="pp-world"
          style={{
            width: layout!.worldWidth,
            height: layout!.worldHeight,
            transform: `translate3d(${camera.x}px, ${camera.y}px, 0) scale(${camera.scale})`,
          }}
        >
          {paper.pages.map((page) => {
            const offset = layout!.offsets[page.index] ?? { x: 0, y: 0 }
            return (
              <div
                key={page.index}
                className="pp-page"
                style={{ left: offset.x, top: offset.y, width: PAGE_WIDTH, height: PAGE_HEIGHT }}
              >
                <PaperPage page={page} pages={paper.pages.length} bank={bank} code={code} title={title} subtitle={subtitle} />

                {/* The ink: what Assisa wrote, on the paper, in the box it belongs in. */}
                {page.places.map((placed, i) => {
                  const ink = inkFor(placed)
                  if (!ink) return null
                  const { rect } = placed
                  if (placed.as === 'tick') {
                    return (
                      <svg
                        key={`ink-${placed.key}-${placed.option}-${i}`}
                        className="pp-tick-ink"
                        style={{ left: rect.x - 2, top: rect.y - 2, width: rect.w + 4, height: rect.h + 4 }}
                        viewBox="0 0 18 18"
                        fill="none"
                      >
                        <path d="M3.2 9.4 L7.4 13.6 L15.4 3.4" stroke={PRINT.ink} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
                      </svg>
                    )
                  }
                  if (placed.as === 'cells') {
                    const cells = placed.cells ?? 10
                    const cw = rect.w / cells
                    // A date is written DD/MM/YYYY across eight cells, and the printed slashes take the
                    // two that sit between them, so the digits step over those cells.
                    const dateSlots = [0, 1, 3, 4, 6, 7, 8, 9]
                    const glyphs = [...ink]
                    return (
                      <div key={`ink-${placed.key}-${i}`} className="pp-cells-ink" style={{ left: rect.x, top: rect.y, width: rect.w, height: rect.h }}>
                        {glyphs.slice(0, placed.date ? 8 : cells).map((ch, n) => {
                          const slot = placed.date ? dateSlots[n] : n
                          return (
                            <span key={n} className="pp-cell-ink" style={{ left: cw * slot, width: cw, ...inkStyle(placed, ch) }}>
                              {ch}
                            </span>
                          )
                        })}
                      </div>
                    )
                  }
                  return (
                    <div
                      key={`ink-${placed.key}-${i}`}
                      className={`pp-ink${placed.as === 'tall' ? ' is-tall' : ''}${writing === placed.key ? ' is-writing' : ''}`}
                      style={{ left: rect.x, top: rect.y, width: rect.w, height: rect.h, ...inkStyle(placed, ink) }}
                    >
                      {ink}
                    </div>
                  )
                })}
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
