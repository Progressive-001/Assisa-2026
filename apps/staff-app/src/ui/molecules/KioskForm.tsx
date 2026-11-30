import { useLayoutEffect, useRef, useState } from 'react'
import { cameraFor, frameToShow, type Camera, type SheetFrame, type Viewfinder } from '../../features/kiosk/camera'
import { askOrder } from '../../data/forms'
import { useStore } from '../../app/store'
import type { AssistedRequest, Staff, Workflow } from '../../types'
import BankForm from '../organisms/BankForm'

// The bank's real form at the kiosk, so the customer can always see what they are filling in: blank
// the moment they choose it, then filling in live as they talk. Read-only: they change an answer by
// telling Assisa.
//
// It is drawn as one A4 sheet, at the size the screen allows, with a camera on it (features/kiosk/
// camera.ts): the sheet fills the window, and it moves to the box she is asking about so the answer
// is written where the customer is already looking. On a phone the same sheet is drawn a little
// smaller, so the strip under it keeps room to answer in.

/** A form with nothing in it yet, to show before the conversation starts. */
function blankRequest(form: Workflow, session: Staff): AssistedRequest {
  return {
    id: '—',
    workflowId: form.id,
    branch: session.branch,
    staffName: session.name,
    createdAt: 0,
    status: 'draft',
    phase: 'greet',
    asking: null,
    chat: [],
    notice: null,
    identity: { state: 'not-checked' },
    narrative: '',
    quarantined: 0,
    values: {},
    version: 0,
    confirmedVersion: null,
    handoff: 'sandbox',
    idempotencyKey: 'preview',
    audit: [],
    channel: 'kiosk',
  }
}

/** Whether the sheet travels to the box, or is held still for someone who asked for less motion. */
const reduceMotion = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches

/** The page's height over its width: A4, as every one of these forms is printed. */
const A4_RATIO = 297 / 210

/** The width the sheet is drawn at before the camera scales it (page units, as on the printed A4). */
const SHEET_WIDTH = 595

/**
 * `written`: the boxes an answer just landed in, shown and marked while the screen is turned to the
 * paper (a phone). `shown`: whether the paper is on screen now, so it can turn to the right place as
 * it appears.
 */
export default function KioskForm({
  form,
  request,
  written,
  shown,
  pen,
  camera = true,
}: {
  form: Workflow
  request?: AssistedRequest
  written?: readonly string[]
  shown?: boolean
  pen?: boolean
  /** The camera: the sheet fills the window and moves to the box she is asking about. Off for a
   *  small preview of the sheet drawn whole (the phone's peek). */
  camera?: boolean
}) {
  const { session } = useStore()
  const sheet = request ?? (session ? blankRequest(form, session) : undefined)
  const viewport = useRef<HTMLDivElement>(null)
  const [view, setView] = useState<Viewfinder>({ width: 0, height: 0 })
  const [held, setHeld] = useState(false)

  // The window the paper is drawn in, measured rather than assumed: it changes with the screen, the
  // browser's chrome, and whether the strip under it has grown to two lines.
  useLayoutEffect(() => {
    const el = viewport.current
    if (!el) return
    const read = () => setView({ width: el.clientWidth, height: el.clientHeight })
    read()
    if (typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(read)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  if (!sheet) return null

  // Where the camera is looking: the box she is asking about, else the one just written, else the
  // whole page.
  const places: Record<string, { page: number; box: { x: number; y: number; w: number; h: number } } | undefined> = {}
  for (const def of form.fields) if (def.place) places[def.key] = def.place
  // The box she is asking about — whatever phase the conversation is in. (It used to be read only in
  // `ask`, and the customer's name is asked in its own phase, so at the very first question the
  // camera had no box to look at and pulled back to the whole sheet.)
  const askedNow = sheet.asking?.key ?? null
  const answered = new Set(Object.keys(sheet.values).filter((k) => sheet.values[k]?.value || sheet.values[k]?.skipped))
  const frame: SheetFrame | null = camera
    ? frameToShow({ asked: askedNow, written: written ?? null, places, order: askOrder(form), answered })
    : null

  const ratio = form.pages?.[0] ? form.pages[0].h / form.pages[0].w : A4_RATIO
  const shot: Camera | null = camera && view.width > 0 ? cameraFor(frame, view, ratio) : null

  // Held still: the customer has taken the paper in hand (touched it, scrolled it, or asked for less
  // motion). Nothing moves under their finger until they let go.
  const still = held || reduceMotion()

  const paper = (
    <div className="kf-paper">
      <div className="kf-sheet">
        <BankForm request={sheet} mode="live" written={written} paperShown={shown} pen={pen} />
      </div>
    </div>
  )

  return (
    <div className="kiosk-form">
      {shot ? (
        <div
          className={`kf-view kf-camera${still ? ' is-still' : ''}`}
          ref={viewport}
          onPointerDown={() => setHeld(true)}
          onWheel={() => setHeld(true)}
          onKeyDown={() => setHeld(true)}
          // Let go when the thing being asked changes: that is a new place on the page, and the
          // customer has long since stopped touching it.
          data-frame={frame ? `${frame.page}:${Math.round(frame.box.x * 100)}:${Math.round(frame.box.y * 100)}` : 'page'}
        >
          <div
            className="kf-lens"
            style={{
              transform: `translate3d(${shot.left}px, ${shot.top}px, 0) scale(${shot.scale / SHEET_WIDTH})`,
              transition: still ? 'none' : undefined,
            }}
          >
            {paper}
          </div>
        </div>
      ) : (
        <div className="kf-view is-whole" ref={viewport}>{paper}</div>
      )}
    </div>
  )
}
