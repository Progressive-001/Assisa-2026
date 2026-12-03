// "Watch it fill the form": the form-first screen, played on the landing page.
//
// KioskReal begins with /try's real welcome and form picker. The script uses both real form choices:
// Money wahala (transaction complaint) and Sandbox Bank's account-opening sample. It completes both
// in English, then both in Pidgin, on the same TryPage used after a visitor's form handoff.
//
// Stageshow draws the cursor and makes each press on a real control. Pause gives the visitor control;
// sound is the local score, off until the visitor asks for it. While playing, the screen is inert and
// out of the reading order; pause makes its controls available, like the kiosk's own demo.
// Reduced-motion visitors start paused on the welcome and can begin with the same control.

import { useCallback, useEffect, useRef, useState, type RefObject } from 'react'
// The stage alone, by its own file: the kit's front door (`./stageshow/kit`) also brings every part
// the kit has, and this section uses none of them.
import { Stage } from './stageshow/kit/stage'
import type { Act } from './stageshow/kit/act'
import KioskReal, { type KioskHandle } from './kiosk/KioskReal'
import { createScore, type Cue, type Score } from './kiosk/score'
import StageBar from './kiosk/StageBar'
import { COMPACT, HEIGHT, WIDTH, designWidth, useScreenRoom } from './kiosk/stageFit'

type State = { step: number }

/** A real click on an element (Stageshow's own click draws the press; this is what the product hears). */
const reallyClick = (el: HTMLElement) => {
  const init = { bubbles: true, cancelable: true, pointerId: 1, isPrimary: true }
  el.dispatchEvent(new PointerEvent('pointerdown', init))
  el.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }))
  el.dispatchEvent(new PointerEvent('pointerup', init))
  el.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, cancelable: true }))
  el.click()
}

/**
 * Full screen: the demo on a screen of its own.
 *
 * The section's stage is a tablet's shape, so on a laptop the visitor sees its middle band — the
 * conversation's newest line, part of the form — and has to scroll inside it to follow what she is
 * filling. Full screen is the way out: the demo is given the whole screen, its frame is measured
 * against that screen instead of the page's column, and both panels are whole at once (see
 * `fitToHeight` on the stage). It is a mode, not a page: the same kiosk, the same walkthrough, the
 * same beat it was on — nothing restarts, and closing it puts the visitor back where they were.
 *
 * Two full screens, in this order: the browser's own (the element over everything, the Escape key,
 * the screen without the page around it) when it will have this element, and the site's own
 * (the element pinned over the page in a dark room) when it will not — an iPhone's Safari, an
 * embedded frame, or a visitor whose browser refuses. The visitor gets the same picture either way.
 */
function useFullScreen(ref: RefObject<HTMLDivElement | null>, onEnter: () => void) {
  const [open, setOpen] = useState(false)
  const [native, setNative] = useState(false)

  /** The browser's full screen, if it will take this element and the moment is the visitor's press. */
  const enterNative = async (el: HTMLElement) => {
    if (!el.requestFullscreen) return false
    try {
      await el.requestFullscreen({ navigationUI: 'hide' })
      return true
    } catch {
      // A browser that refuses (a frame without the permission, a phone that will not) gets the
      // site's own full screen instead, which looks the same to the visitor.
      return false
    }
  }

  const openFull = useCallback(async () => {
    const el = ref.current
    if (!el) return
    setOpen(true)
    const took = await enterNative(el)
    setNative(took)
  }, [ref])

  const close = useCallback(() => {
    setOpen(false)
    setNative(false)
    if (document.fullscreenElement) void document.exitFullscreen?.()
  }, [])

  // Leaving the browser's full screen by its own Escape (or its own button) closes this one too.
  useEffect(() => {
    if (!native) return
    const onFullScreenChange = () => {
      if (!document.fullscreenElement) close()
    }
    document.addEventListener('fullscreenchange', onFullScreenChange)
    return () => document.removeEventListener('fullscreenchange', onFullScreenChange)
  }, [native, close])

  // Escape closes the site's own full screen as well; the page behind it is held still, so nothing
  // scrolls under the pointer while the visitor watches.
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close()
    }
    document.addEventListener('keydown', onKey)
    const root = document.documentElement
    const had = root.style.overflow
    root.style.overflow = 'hidden'
    // The stage rescales to the screen it now has; one redraw so its targets are measured against it.
    onEnter()
    return () => {
      document.removeEventListener('keydown', onKey)
      root.style.overflow = had
    }
  }, [open, close, onEnter])

  return { open, native, openFull, close }
}

/** What the placeholder measured while it held the demo's place, so the stage's first drawing is its size. */
export type FirstFit = { room: number; width: number }

export default function KioskStage({ first }: { first?: FirstFit }) {
  const [, setState] = useState<State>({ step: 0 })
  const kiosk = useRef<KioskHandle>(null)
  // Paused from the start for a visitor who prefers less motion: the first screen, still, and Play.
  const [paused, setPaused] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  /** Playing by itself: nobody's hands are on it but the script's. */
  const selfPlaying = !paused
  const [sound, setSound] = useState(false)
  const score = useRef<Score>(null)
  score.current ??= createScore()

  // The score follows the visitor's switch, and stays quiet once the section is off the page.
  useEffect(() => {
    score.current?.setOn(sound)
  }, [sound])
  // Pausing the walkthrough pauses the brand's bed too (a paused film has no music), and the bed is
  // silent while the section is off the page: a visitor who has scrolled past the demo must not hear
  // it looping on from behind them.
  const shellRef = useRef<HTMLDivElement>(null)
  const [onScreen, setOnScreen] = useState(false)
  useEffect(() => {
    const el = shellRef.current
    if (!el) return
    const io = new IntersectionObserver(([entry]) => setOnScreen(entry.isIntersecting), { threshold: 0.15 })
    io.observe(el)
    return () => io.disconnect()
  }, [])
  useEffect(() => {
    score.current?.setAudible(!paused && onScreen)
  }, [paused, onScreen])
  useEffect(() => () => score.current?.dispose(), [])

  /** Play a cue, unless the walkthrough is paused (a paused film has no sound). */
  const cue = useCallback(
    (name: Cue) => {
      if (!paused) score.current?.play(name)
    },
    [paused],
  )

  /** Redraw the stage, so it holds the kiosk's newest markup and measures the newest targets. */
  const bump = useCallback(async () => {
    setState((s) => ({ step: s.step + 1 }))
    // One paint, so the next target is measurable (the stage measures after each commit).
    await new Promise<void>((done) => requestAnimationFrame(() => done()))
  }, [])

  /** Visits run both forms in English, then both forms in Pidgin, before the sequence repeats. */
  const visit = useRef(0)

  const script = useCallback(
    async (act: Act<State>) => {
      // Count completed demos, not stage attempts: a cancelled first frame must not skip the first form.
      const visitNumber = visit.current % 4
      const pidgin = Math.floor(visitNumber / 2) % 2 === 1
      const formIndex = visitNumber % 2
      const root = () => kiosk.current?.root() ?? null

      const press = async (
        find: () => HTMLElement | null,
        name: string,
        settle = 600,
        wait = 80,
      ) => {
        let element = find()
        for (let i = 0; i < wait && !element; i++) {
          await act.wait(150)
          if (act.signal.aborted) return false
          element = find()
        }
        if (!element) throw new Error(`stage form-first beat not playable: ${name}`)
        element.setAttribute('data-target', name)
        await bump()
        await act.move(name, { duration: 460 })
        await act.click(name)
        reallyClick(element)
        cue('tap')
        await act.wait(settle)
        await bump()
        return true
      }

      try {
        act.mark('welcome')
        kiosk.current?.restart()
        await bump()
        await act.wait(1400)

        // Choose each language on the real /try welcome screen, in order: English, then Pidgin.
        // The welcome's start wording is translated ("Make we start for Pidgin"), so target its
        // actual Start control instead of assuming both languages share English copy.
        await press(
          () => root()?.querySelector<HTMLElement>(`.kb-lang[lang="${pidgin ? 'pcm' : 'en'}"]`) ?? null,
          pidgin ? 'language-pcm' : 'language-en',
          500,
        )
        await press(() => root()?.querySelector<HTMLElement>('.kb-welcome .kb-start') ?? null, 'start', 1100)

        // Use both form choices in /try's real picker: the first tile is Money wahala; the second is
        // Sandbox Bank's account-opening form. Each demo pass begins at the first question on its form.
        act.mark(formIndex === 0 ? 'transaction-complaint' : 'account-opening')
        await press(
          () => root()?.querySelectorAll<HTMLElement>('.kb-tiles-form .kb-tile')[formIndex] ?? null,
          formIndex === 0 ? 'transaction-complaint' : 'account-opening',
          1400,
          80,
        )

        act.mark('form-fills')
        cue('filling')
        let answers = 0
        // Wait for the form's own choreography after each tap. The loop is time-bounded as a safety
        // net, but waits for the next real suggestion rather than guessing at fixed field positions.
        for (let wait = 0; wait < 900 && !act.signal.aborted; wait++) {
          const confirm = root()?.querySelector<HTMLElement>('[data-testid="readback-yes-btn"]')
          if (confirm) {
            act.mark('read-back')
            cue('readback')
            await press(
              () => root()?.querySelector<HTMLElement>('[data-testid="readback-yes-btn"]') ?? null,
              'confirm-form',
              1500,
            )
            visit.current = (visit.current + 1) % 4
            // Let the confirmation sit; the next script pass returns to the /try welcome and starts
            // the next language in sequence.
            await act.wait(1200)
            await bump()
            act.mark('done')
            cue('loop')
            return
          }

          const suggestion = root()?.querySelector<HTMLElement>('[data-testid="suggested-answer"]')
          if (suggestion && !suggestion.hasAttribute('disabled')) {
            await press(
              () => root()?.querySelector<HTMLElement>('[data-testid="suggested-answer"]') ?? null,
              `answer-${answers++}`,
              450,
              30,
            )
            continue
          }
          await act.wait(150)
        }
        if (!act.signal.aborted) throw new Error(`stage form-first demo did not reach read-back after ${answers} answers`)
      } catch (error) {
        console.info(`[stage] ${(error as Error).message}`)
        if (!act.signal.aborted) kiosk.current?.restart()
      }
    },
    [bump, cue],
  )

  const full = useFullScreen(shellRef, bump)
  // The room the visitor's screen leaves for the demo: the stage is drawn to it.
  const room = useScreenRoom(shellRef, full.open, first?.room)

  /**
   * The kiosk's design width, in full screen only. The tablet's own width is 1180, and a screen is
   * rarely that shape: a laptop is wider per unit of height, so fitting the tablet's height leaves
   * room either side of it, and the demo is drawn smaller than the screen could read. Full screen
   * instead gives the kiosk a box as wide as the screen's own shape allows (up to the width its own
   * stylesheet is built for), so the visitor's `fill` is spent on the demo, not on the dark around
   * it: the conversation and the form are both wider, and the type is back to its real size.
   */
  /*
   * The kiosk's design width: wider than the tablet's 1180, so the demo fills the room it is given
   * rather than being letterboxed inside it.
   *
   * The stage is drawn to the height the window leaves it (see `useScreenRoom`), and the scene it
   * draws is a tablet's shape — 1180 × 872, taller than it is wide. Fit a shape that tall into a
   * column this wide by height alone and the demo is a small tablet in the middle of an empty one:
   * the visitor's width is spent on margin. So the scene is given a box shaped like the room instead
   * (never narrower than the tablet's own layout, never wider than the widest one its stylesheet is
   * written for), and the kiosk's own container queries lay it out for that box. Same components,
   * same words — more room for the conversation and the form, and the demo at the screen's size.
   */
  const [designW, setDesignW] = useState(() => (first ? designWidth(first.width, first.room) : WIDTH))
  useEffect(() => {
    const measure = () => {
      // How much room the column gives, and how much it is tall: the shape the demo should take.
      const column = shellRef.current?.querySelector<HTMLElement>('.ss-kiosk-stage')?.parentElement
      const width = column?.clientWidth || window.innerWidth
      const height = full.open ? window.innerHeight : room
      // The design box takes the shape of the column, so the demo's width is the column's width: the
      // conversation gets its share and the form gets its share of everything the page has. Its
      // *height* is untouched — the stage is still drawn to the room the window leaves (see
      // `useScreenRoom`), so it stays exactly as tall as it was; only the scene inside is wider.
      setDesignW(designWidth(width, height))
    }
    measure()
    window.addEventListener('resize', measure)
    return () => window.removeEventListener('resize', measure)
  }, [full.open, room])

  const stage = (
    <Stage<State>
      width={designW}
      height={HEIGHT}
      // A phone: the kiosk's own narrow layout (its own breakpoints), not this one shrunk.
      compact={COMPACT}
      initial={{ step: 0 }}
      script={script}
      paused={paused}
      play="loop"
      cursor={{ at: 'cursor-rest', kind: 'pointer', ripple: true, idle: 2600 }}
      unframed
      // Fill the section's width: the kiosk is a tablet, but the page is wider than one, and a stage
      // that stopped at 1180 left the demo small with empty room beside it. Its layout is still the
      // kiosk's own (the box it measures stays 1180 wide); only the drawing is bigger.
      fill
      // Full screen, the screen is the box: the whole tablet fits top to bottom, both panels at
      // once, with no page around it to scroll past. (Its layout is still the kiosk's own.)
      // On the page, the stage fits the screen the visitor has (so nothing is cut off and nothing has
      // to be scrolled to); in full screen it fits the whole screen.
      fitToHeight
      // The script may run for a visitor whose device asks for less motion, but only when they
      // start it: it begins paused for them (see `paused`), on the still welcome screen, and Play
      // under the stage plays it. (Without this the stage would never play for them at all.)
      playWhenReduced
      maxFitHeight={full.open ? undefined : room}
      className="ss-kiosk-stage"
    >
      {() => (
        <>
          {/* Where the cursor waits between loops, clear of every control. */}
          <span className="kiosk-rest" data-target="cursor-rest" aria-hidden="true" />
          <div className="kiosk-frame">
            <KioskReal ref={kiosk} />
          </div>
        </>
      )}
    </Stage>
  )

  // One tree in both modes, in this order: the screen, the bar, the way back. Full screen only
  // restyles it — the bar above the screen (CSS `order`) — because moving the stage to a different
  // parent would unmount it, and the visitor's demo would start again from the welcome.
  return (
    <div ref={shellRef} className={`kiosk-stage${full.open ? ' is-full' : ''}`} data-fullscreen={full.native ? 'native' : undefined}>
      {selfPlaying && (
        <p className="sr-only">
          This demo plays by itself: choose English or Pidgin, then watch Assisa Agent fill the transaction complaint and account-opening forms from the beginning. Pause to choose a form yourself.
        </p>
      )}
      {/* Playing by itself, the screen is the script's alone: not focusable, not pressable, not read out. */}
      <div className="kiosk-stage-screen" inert={selfPlaying} aria-hidden={selfPlaying || undefined}>
        {stage}
      </div>
      <StageBar
        full={full.open}
        onFull={full.open ? full.close : () => void full.openFull()}
        paused={paused}
        onPause={() => setPaused((p) => !p)}
        sound={sound}
        onSound={() => setSound((on) => !on)}
      />
      <p className="kiosk-stage-hint">Esc, or Close, to come back to the page</p>
    </div>
  )
}
