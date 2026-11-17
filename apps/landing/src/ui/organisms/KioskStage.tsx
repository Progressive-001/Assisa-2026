// "Watch it fill the form": the real /try demo, played on the landing page.
//
// The screen in this section is not an illustration of the demo — it is the demo. KioskReal mounts the
// staff app's own KioskB (its welcome, its ChatPanel, its live bank form, its staff side, its end) with
// the staff app's own stylesheet, and this file does what a visitor's hands would do: choose a
// language, pick a made-up situation, say the story, answer her questions, confirm the read-back, step
// behind the counter, approve the refund, come back and see the result.
//
// Stageshow runs the script and draws the cursor; every press is a real press on the real button. So
// the section cannot drift from the product: if the kiosk changes what it says or what it offers, this
// follows it, because it only ever acts on what is actually on the screen.
//
// Two controls under it, both under the visitor's hand: pause (the whole walkthrough holds where it is,
// cursor and all) and sound (the score in score.ts, made in the browser, and off until asked for).

import { useCallback, useEffect, useRef, useState, type RefObject } from 'react'
import { Stage, type Act } from './stageshow/kit'
import KioskReal, { type KioskHandle } from './kiosk/KioskReal'
import { createScore, type Cue, type Score } from './kiosk/score'

/** The stage is designed at the kiosk's own tablet size, so its layout is the kiosk's layout. */
const WIDTH = 1180
const HEIGHT = 872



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

const textOf = (el: Element) => (el.textContent ?? '').replace(/\s+/g, ' ').trim()

/** What the kiosk is showing just now, read fresh each time: nothing here is cached between beats. */
function reader(root: () => HTMLElement | null) {
  const all = () => [...(root()?.querySelectorAll<HTMLElement>('button, a[href], [role="button"]') ?? [])]
  return {
    /** The first button whose words match, on the screen the customer is looking at. */
    button(text: RegExp) {
      return all().find((el) => text.test(textOf(el))) ?? null
    },
    /** Is this any of the words on the screen (not only a button)? */
    says(text: RegExp) {
      return text.test(textOf(root()?.querySelector('.kb-thread, .kb-finish, .kd-bank') ?? root() ?? document.body))
    },
    /** One of the quick answers she offers under her question (the kiosk's own reply row). */
    reply(text: RegExp) {
      return [...(root()?.querySelectorAll<HTMLElement>('.replies .reply') ?? [])].find((el) => text.test(textOf(el))) ?? null
    },
    /** Every quick answer on the screen just now (their words, for the audit trail above). */
    replyTexts() {
      return [...(root()?.querySelectorAll<HTMLElement>('.replies .reply') ?? [])].map((el) => textOf(el))
    },
    /** The made-up detail or story the demo offers to say, one tap away. */
    strip() {
      return root()?.querySelector<HTMLElement>('.kd-say') ?? null
    },
    /**
     * The quick answer this walkthrough wants next.
     *
     * Her preferences first (the walkthrough reads best with a card payment at a POS terminal, a
     * refund, and every question she asks confirmed), and then — this is the part that keeps it
     * moving — whatever answers she is actually offering. The kiosk changes its questions and its
     * wording; a list of exact answers goes stale the moment one of them is reworded ("Refund or
     * reverse it", "Investigate it for me"), and a stale list is what used to leave the walkthrough
     * frozen on a question it could not answer. Any offered answer is a true answer, so the
     * walkthrough takes it rather than stopping.
     */
    replyWanted() {
      for (const want of [/^Card payment$/, /^POS terminal$/, /^Mobile app$/, /^I (don.t|no) (get|have)/, /^Refund or reverse/, /^Investigate and explain$/, /^Yes$/, /^No, na only that$/, /^Yes, e correct$/]) {
        const el = this.reply(want)
        if (el) return el
      }
      // Nothing on the list: answer what she asked, in her own offered words. Never the button that
      // says something is wrong (the walkthrough's form is right), and never "No" to a read-back.
      const offered = [...(root()?.querySelectorAll<HTMLElement>('.replies .reply') ?? [])]
      const right = offered.find((el) => !/something is wrong|\bsomething wrong\b/i.test(textOf(el)))
      return right ?? offered[0] ?? null
    },
    /** Every button's words, for the audit trail the console keeps while the record is being built. */
    texts() {
      return all().map((el) => textOf(el).slice(0, 40))
    },
    /** The kiosk's own sound switch, if it is on the screen (the demo's "Sound dey off"). */
    kioskSound() {
      return all().find((el) => /sound dey (on|off)/i.test(textOf(el))) ?? null
    },
    /** The bank's own form, filling in beside the conversation. */
    form() {
      return root()?.querySelector<HTMLElement>('.kb-form-page') ?? null
    },
    /** The box on the form a detail is written in (the one she is asking about, or filling). */
    box(key: string) {
      return root()?.querySelector<HTMLElement>(`.kb-form-page [data-cf="${key}"]`) ?? null
    },
  }
}

/** The two controls under the stage, drawn in the site's own line weight (not the demo's). */
const icon = { viewBox: '0 0 24 24', width: 15, height: 15, 'aria-hidden': true } as const
const PauseIcon = () => (
  <svg {...icon} fill="currentColor">
    <rect x="7" y="5" width="3.4" height="14" rx="1.1" />
    <rect x="13.6" y="5" width="3.4" height="14" rx="1.1" />
  </svg>
)
const PlayIcon = () => (
  <svg {...icon} fill="currentColor">
    <path d="M8.4 5.6a1 1 0 0 1 1.53-.85l8.1 5.4a1 1 0 0 1 0 1.7l-8.1 5.4a1 1 0 0 1-1.53-.85Z" />
  </svg>
)
const SoundOnIcon = () => (
  <svg {...icon} fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
    <path d="M11 5.5 6.8 9H4.5v6h2.3L11 18.5Z" fill="currentColor" stroke="none" />
    <path d="M15 9.2a3.6 3.6 0 0 1 0 5.6M17.6 6.6a7.2 7.2 0 0 1 0 10.8" />
  </svg>
)
const ExpandIcon = () => (
  <svg {...icon} fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
    <path d="M9.5 4.5H4.5v5M14.5 19.5h5v-5M4.9 4.9l4.6 4.6M19.1 19.1l-4.6-4.6" />
  </svg>
)
const CollapseIcon = () => (
  <svg {...icon} fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
    <path d="M10 4.5v5.5H4.5M14 19.5V14h5.5M4.9 4.9 9.5 9.5M19.1 19.1 14.5 14.5" />
  </svg>
)
const SoundOffIcon = () => (
  <svg {...icon} fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
    <path d="M11 5.5 6.8 9H4.5v6h2.3L11 18.5Z" fill="currentColor" stroke="none" />
    <path d="m15.2 9.6 4.6 4.8M19.8 9.6l-4.6 4.8" />
  </svg>
)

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

/**
 * How much room the visitor's screen leaves for the demo, so the stage can be drawn to fit it.
 *
 * The section is a tablet's shape at its design size — 1180 × 872 — and at the page's full column
 * width the stage is scaled *up*, so on a laptop the demo ran past the bottom of the screen: the
 * visitor had to scroll to see the end of the conversation and the foot of the form, and then scroll
 * back. Nobody watching a walkthrough should have to follow it with the mouse. So the stage is sized
 * to the screen it is on: as big as the column allows, never taller than what the window has left
 * once the section's own heading and the controls under the stage are accounted for. The demo reads a
 * little smaller and everything is in one view, which is the point of a section that plays itself.
 */
function useScreenRoom(shell: RefObject<HTMLDivElement | null>, on: boolean) {
  const [room, setRoom] = useState(0)
  useEffect(() => {
    const measure = () => {
      const el = shell.current
      if (!el) return
      const bar = el.querySelector('.kiosk-stage-bar')
      const hint = el.querySelector('.kiosk-stage-hint')
      // How much of the window the demo does not get: everything from the section's own top to the
      // stage's top (the section's padding, its heading and lede, the gap above the stage), plus the
      // strip under the stage. Both tops move with the page as it scrolls, so their difference is the
      // same wherever the visitor is.
      const below = (bar?.getBoundingClientRect().height ?? 0) + (hint?.getBoundingClientRect().height ?? 0) + 18
      // The site's header is sticky: scrolled to this section, it covers the top of the window, so the
      // room is what is left under it once the strip below the stage has been taken off. The heading
      // above the stage is deliberately not taken off: it scrolls away as the visitor comes down to
      // the demo, and counting it would cost the demo a third of the screen it could have had. Sized
      // this way, the whole walkthrough is on screen at once — all of the conversation, all of the form
      // — and the visitor never scrolls while it plays.
      const header = document.querySelector<HTMLElement>('header')?.offsetHeight ?? 0
      setRoom(Math.max(360, window.innerHeight - header - below - 12))
    }
    measure()
    // Again once the fonts are in: a heading set in the real face is taller than its fallback, and the
    // stage would be a few pixels too tall for the screen that was measured before it.
    void document.fonts?.ready.then(measure)
    const ro = new ResizeObserver(measure)
    const head = shell.current?.closest('section')?.firstElementChild
    if (head) ro.observe(head)
    window.addEventListener('resize', measure)
    window.addEventListener('orientationchange', measure)
    return () => {
      ro.disconnect()
      window.removeEventListener('resize', measure)
      window.removeEventListener('orientationchange', measure)
    }
  }, [shell, on])
  return room
}

/** The frame's own bar: what this is, pause, sound, and the way back to the page. */
function StageBar({
  full,
  onFull,
  paused,
  onPause,
  sound,
  onSound,
}: {
  full: boolean
  onFull: () => void
  paused: boolean
  onPause: () => void
  sound: boolean
  onSound: () => void
}) {
  return (
    <div className="kiosk-stage-bar">
      <p className="kiosk-stage-note">Stageshow walkthrough · the demo itself, with made-up details</p>
      <div className="kiosk-stage-controls">
        <button type="button" className="kiosk-ctl" onClick={onSound} aria-pressed={sound} title={sound ? 'Turn the sound off' : 'Turn the sound on'}>
          {sound ? <SoundOnIcon /> : <SoundOffIcon />}
          <span>{sound ? 'Sound on' : 'Sound off'}</span>
        </button>
        <button type="button" className="kiosk-ctl" onClick={onPause} aria-pressed={paused}>
          {paused ? <PlayIcon /> : <PauseIcon />}
          <span>{paused ? 'Play' : 'Pause'}</span>
        </button>
        <button type="button" className="kiosk-ctl kiosk-ctl-full" onClick={onFull} aria-pressed={full} title={full ? 'Back to the page (Esc)' : 'Watch it full screen'}>
          {full ? <CollapseIcon /> : <ExpandIcon />}
          <span>{full ? 'Close' : 'Full screen'}</span>
        </button>
      </div>
    </div>
  )
}

export default function KioskStage() {
  const [, setState] = useState<State>({ step: 0 })
  const kiosk = useRef<KioskHandle>(null)
  const [paused, setPaused] = useState(false)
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

  /** How many visits the stage has played: the language alternates with it, visit by visit. */
  const visit = useRef(0)

  const script = useCallback(
    async (act: Act<State>) => {
      /**
       * Which language this visit is in. English first — it is what the kiosk opens in, and what most
       * visitors to this page read — then Pidgin, and so on. A visitor who stays sees the same demo in
       * both of the languages it really speaks, rather than the same words twice.
       */
      const pidgin = visit.current++ % 2 === 1
      const play = reader(() => kiosk.current?.root() ?? null)

      /** Aim the cursor at an element and press it, for real. Waits for it to appear first. */
      /** Which beats this visit got through, for the console: a walkthrough that cannot finish says where. */
      const got: string[] = []
      const missed = (name: string) => {
        console.info(`[stage] visit gave up at: ${name} (reached: ${got.join(', ') || 'the welcome'})`)
        return null
      }
      const press = async (find: () => HTMLElement | null, name: string, opts: { wait?: number; settle?: number } = {}) => {
        let el = find()
        for (let i = 0; i < (opts.wait ?? 80) && !el; i++) {
          await act.wait(150)
          if (act.signal.aborted) return null
          el = find()
        }
        must(el, name)
        got.push(name)
        el = el as HTMLElement
        el.setAttribute('data-target', name)
        await bump()
        await act.move(name, { duration: 460 })
        await act.click(name)
        reallyClick(el)
        cue('tap')
        await act.wait(opts.settle ?? 1200)
        await bump()
        return el
      }

      /**
       * The customer says what this control says. A tap on a made-up detail, a quick answer or a
       * picked tile is the customer's own turn: the kiosk hands its words to the assistant
       * (`converse`). The cursor presses it, and the same words take the same route, so the
       * walkthrough follows the product's own path without racing its paint.
       */
      const choose = async (find: () => HTMLElement | null, name: string, opts: { wait?: number; settle?: number } = {}) => {
        let el = find()
        for (let i = 0; i < (opts.wait ?? 80) && !el; i++) {
          await act.wait(150)
          if (act.signal.aborted) return false
          el = find()
        }
        must(el, name)
        got.push(name)
        el = el as HTMLElement
        const words = textOf(el)
        el.setAttribute('data-target', name)
        await bump()
        await act.move(name, { duration: 460 })
        await act.click(name)
        // Every press the walkthrough makes is a click, whoever is pressing: the customer's own taps
        // (a made-up detail, a quick answer) sound the same as the controls do.
        cue('tap')
        // What this control says when it is tapped; the story and the quick answers are both "what the
        // customer said", so they go where a typed answer goes.
        const said = el.getAttribute('data-say') ?? (el.classList.contains('kd-say') ? el.querySelector('.kd-say-v')?.textContent : words) ?? words
        kiosk.current?.say(said.replace(/^[“"]|[”"]$/g, '').trim())
        await act.wait(opts.settle ?? 1400)
        await bump()
        return true
      }

      /**
       * Every beat goes through one of these, so a visit can never end standing still.
       *
       * A walkthrough is watched, not driven: if one control it expects is not on the screen — a
       * wording change, a step that has not painted yet, a beat that went past — the old code simply
       * moved on to the next press, pressed nothing, and left the demo frozen on whatever screen it
       * had reached. That is the "stuck" a visitor sees. Now a beat that cannot be played at all
       * throws, and the loop starts the visit again instead of sitting there: the visitor sees the
       * walkthrough go round, which is a demo, rather than a still screen that looks broken.
       */
      const must = (found: unknown, name: string) => {
        if (found) return
        // Recording it is the point: the console line says which beat, and the throw goes round again.
        throw new Error(`stage beat not playable: ${name} (reached: ${got.join(', ') || 'the welcome'})`)
      }

      /**
       * Scroll the page the button is on until the button is in view, the way a person does: the
       * pointer goes to the page, and the page moves under it. The kiosk's own scroll containers
       * (`.kd-bank-scroll`, `.kb-form-page`) are the ones that move; nothing else on the landing page
       * is touched.
       */
      const scrollTo = async (text: RegExp, name: string) => {
        const el = play.button(text)
        const scroller = el?.closest<HTMLElement>('.kd-bank-scroll, .kb-form-page, .kb-stream')
        if (!el || !scroller) return false
        scroller.setAttribute('data-target', 'page-scroll')
        el.setAttribute('data-target', name)
        await bump()
        await act.scroll('page-scroll', name, { offset: 120, duration: 900 })
        await act.wait(400)
        await bump()
        return true
      }

      /**
       * Read the sheet: the form is longer than the panel it sits in, and a visitor watching it fill
       * in from the top would never see the lower half — the amount, what happened, what the customer
       * wants — being written. So the walkthrough scrolls the form itself, as a person following the
       * writing does: down the sheet to the box she is filling, and on to each new section as the
       * conversation reaches it. The kiosk's own keep-in-view (BankForm) only nudges a box that is
       * already out of the window; this is the deliberate read of the whole thing.
       */
      const readDownTo = async (key: string, name: string, opts: { wait?: number } = {}) => {
        let box = play.box(key)
        for (let i = 0; i < (opts.wait ?? 40) && !box; i++) {
          await act.wait(150)
          if (act.signal.aborted) return false
          box = play.box(key)
        }
        const sheet = play.form()
        if (!box || !sheet) return false
        sheet.setAttribute('data-target', 'form-sheet')
        box.setAttribute('data-target', name)
        await bump()
        await act.scroll('form-sheet', name, { offset: 90, duration: 1100 })
        await act.wait(500)
        await bump()
        return true
      }

      /**
       * One visit, played for real. If any beat cannot be played, this throws (see `must`),
       * and the caller starts the visit again rather than leaving the demo standing still.
       */
      const oneVisit = async () => {
        // ── The welcome: her hello in English, and one way to start ────────
        // English is what the kiosk opens in, and what most visitors to this page read. The Pidgin visit
        // is the next loop: the same walkthrough, in the language most customers actually use.
        act.mark('welcome')
        cue('welcome')
        kiosk.current?.restart()
        await bump()
        await act.wait(1800)
        if (pidgin) {
          await press(() => play.button(/^Pidgin$/), 'lang-pcm', { settle: 900 })
        }
        await press(() => play.button(/Make we start|Start in English/), 'start', { settle: 1600 })

        // ── Which made-up situation: charged twice ─────────────────────────
        act.mark('situations')
        await press(() => play.button(/Dem charge me two times|charged twice/i), 'situation', { settle: 1800 })

        // ── The story, said by tapping it: her form appears beside it ──────
        act.mark('story')
        await choose(() => play.strip(), 'say-story', { settle: 1000 })
        act.mark('form-fills')
        cue('filling')

        // ── Her questions, one answer at a time ───────────────────────────
        // She offers the made-up detail to tap (`.kd-say`), or quick replies (`.reply`). The read-back is
        // the card with her check in it: that is the next beat.
        //
        // One answer per beat. The demo sends an answer only once her turn is over (DemoStore waits for
        // it), and between beats this loop waits for the next control to actually appear — so what plays
        // is what a person at the kiosk would see: her question, then the answer to it, then her next
        // question. Answering as soon as anything is on screen made her reply look faster than the
        // question it was answering.
        /**
         * Which box on the form she is on about now, read from the form itself: the panel marks the
         * box she is asking about (`.is-asked`) and the one she is filling in (`.is-filling`). Nothing
         * here keeps its own idea of where the conversation has got to — it looks at the screen.
         */
        const boxOn = (cls: string) => play.form()?.querySelector<HTMLElement>(`.cf-box.${cls}`)?.getAttribute('data-cf') ?? undefined
        const askedBox = async () => {
          for (let i = 0; i < 20; i++) {
            const key = boxOn('is-asked') ?? boxOn('is-filling')
            if (key) return key
            await act.wait(150)
            if (act.signal.aborted) return undefined
          }
          return undefined
        }
        /** The box just written in: the form pops the value it has just taken (`cf-pop`). */
        const filledThisTurn = async () => {
          for (let i = 0; i < 20; i++) {
            const key = play.form()?.querySelector<HTMLElement>('.cf-pop')?.closest<HTMLElement>('[data-cf]')?.getAttribute('data-cf') ?? undefined
            if (key) return key
            await act.wait(150)
            if (act.signal.aborted) return undefined
          }
          return undefined
        }

        const readback = () => play.reply(/e correct|that.s correct|^Yes, that.s correct/)
        let answered = 0
        let last = ''
        /** How long without a new control before the walkthrough gives up on this visit (ms). */
        const QUIET_MS = 24000
        /** The next control to answer with, waiting (briefly) for her to finish asking. */
        const nextAnswer = async (): Promise<HTMLElement | null> => {
          for (let i = 0; i < 60; i++) {
            if (act.signal.aborted || readback()) return null
            const strip = play.strip()
            if (strip && textOf(strip) !== last) return strip
            const offered = play.replyWanted()
            if (offered) return offered
            await act.wait(150)
          }
          return null
        }
        // Every question the form asks, and a moment of silence after the last one to be sure there is
        // nothing more. The clock is a guard against a screen that has stopped changing, not a budget
        // the form has to fit in: a long form used to run out mid-question, and the walkthrough then
        // pressed controls that were not there and left the demo on a question nobody answered.
        let quietSince = Date.now()
        while (answered < 24 && !readback() && Date.now() - quietSince < QUIET_MS) {
          if (act.signal.aborted) return
          const control = await nextAnswer()
          if (!control) break
          quietSince = Date.now()
          const words = textOf(control)
          if (control.classList.contains('kd-say')) {
            last = words
            await choose(() => play.strip(), `say-${answered}`, { settle: 1000 })
            if (answered === 2) act.mark('details-fill')
            // The box that has just been written in: read down the sheet to it, so the writing is
            // seen happening rather than happening off the bottom of the panel.
            const filled = await filledThisTurn()
            if (filled) await readDownTo(filled, `read-${answered}`)
          } else {
            last = words
            const exact = new RegExp(`^${words.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`)
            await choose(() => play.reply(exact), `answer-${answered}`, { settle: 1000 })
            if (answered <= 3) act.mark('answers')
            const asked = await askedBox()
            if (asked) await readDownTo(asked, `follow-${answered}`)
          }
          answered++
          quietSince = Date.now()
        }

        // ── The read-back: the whole form, checked with the customer ───────
        act.mark('read-back')
        cue('readback')
        // The card appears once she has asked about every detail; wait for it, then confirm it. If it
        // does not come, this visit cannot finish: go round again from the welcome rather than sit on
        // the last question forever (what the section used to do).
        let card = null
        for (let i = 0; i < 60 && !card; i++) {
          if (act.signal.aborted) return
          card = readback()
          if (!card) await act.wait(500)
        }
        if (!card) {
          missed('read-back')
          return
        }
        await act.wait(1200)
        // Before saying it is all correct, open her details and let them be read: the card masks the
        // phone, account number, email and address in a public hall, and a visitor should see that
        // the customer can check hers — that is part of what the read-back is for. Then close them
        // again (they are plainly temporary) and confirm.
        if (play.button(/Show my details/)) {
          await press(() => play.button(/Show my details/), 'show-my-details', { wait: 40, settle: 2600 })
          if (play.button(/Hide my details/)) await press(() => play.button(/Hide my details/), 'hide-my-details', { wait: 30, settle: 900 })
        }
        await choose(() => readback(), 'confirm', { settle: 800 })
        act.mark('handoff')
        cue('handoff')
        // The bank's side opens once the checks have run and a refund is waiting: the button is not
        // there yet for the first few seconds, so wait for it rather than pressing at nothing.
        await press(() => play.button(/See wetin the bank dey see|See what the bank sees/), 'to-bank', { wait: 160, settle: 3000 })

        // ── Behind the counter: the bank's side, the ID, the refund ────────
        act.mark('bank')
        await press(() => play.button(/Verified \(example\)/), 'check-id', { settle: 2000 })
        // The page is longer than the tablet: the cursor scrolls down to the decision, as a person does.
        await scrollTo(/^Approve$/, 'approve')
        await press(() => play.button(/^Approve$/), 'approve', { settle: 1000 })
        await press(() => play.button(/^Yes, approve$/), 'approve-yes', { settle: 3000 })
        cue('approve')

        // ── Back to the customer, and the result ──────────────────────────
        act.mark('back')
        await scrollTo(/Back to the customer/, 'back-to-customer')
        await press(() => play.button(/Back to the customer/), 'back-to-customer', { settle: 3400 })
        act.mark('result')
        cue('result')
        // Assisa's word, on the kiosk's own speaker: the result is read too, as at the kiosk with its
        // sound turned up (a visitor reading the page hears nothing until they ask for it themselves).
        kiosk.current?.sound(true)
        // The end bar's own button (it is in the footer, not the thread): the result, the ticket, the
        // reference to take to a person.
        await press(() => play.button(/See your result|See wetin happen/), 'see-result', { wait: 160, settle: 2600 })
        // The result comes after its one quick question; the walkthrough skips to the result, so the
        // ticket and the refund are what the section ends on. If the end screen opened straight on the
        // result (no question in between), there is nothing to skip: carry on to it.
        if (play.button(/Skip to your result/)) await press(() => play.button(/Skip to your result/), 'skip', { wait: 4, settle: 2600 })
        // The result card: open its details and read what Assisa took from the visitor's own words,
        // then close it again and leave the card as the section ends on. A visitor who wants the whole
        // list should have seen it opened, not have to find it.
        await act.wait(900)
        if (play.button(/^Show details/)) {
          // The result card is taller than the frame: the details are below its fold, so the page
          // comes down to the button first — the same read-down as on the form.
          const more = play.button(/^Show details/)
          const card = more?.closest<HTMLElement>('.ge-card')
          if (more && card) {
            card.setAttribute('data-target', 'result-card')
            more.setAttribute('data-target', 'show-details')
            await bump()
            await act.scroll('result-card', 'show-details', { offset: 80, duration: 700 })
            await act.wait(300)
            await bump()
          }
          await press(() => play.button(/^Show details/), 'show-details', { wait: 60, settle: 2400 })
          if (play.button(/^Show less/)) await press(() => play.button(/^Show less/), 'show-less', { wait: 20, settle: 900 })
        }
        await act.wait(800)
        await press(() => play.button(/Get started with Assisa/), 'get-started', { settle: 1600 })
        // The next loop is a silent one, as it starts: back out again before the demo restarts.
        kiosk.current?.sound(false)
        cue('loop')
        act.mark('done')
      }

      try {
        await oneVisit()
      } catch (err) {
        // A beat that could not be played: say which, and let the loop go round again from
        // the welcome, so a visitor watching never sees the demo stop.
        console.info(`[stage] ${(err as Error).message}`)
        if (act.signal.aborted) return
        kiosk.current?.restart()
      }
    },
    [bump, cue],
  )

  const full = useFullScreen(shellRef, bump)
  // The room the visitor's screen leaves for the demo: the stage is drawn to it.
  const room = useScreenRoom(shellRef, full.open)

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
  const [designW, setDesignW] = useState(WIDTH)
  useEffect(() => {
    const measure = () => {
      // How much room the column gives, and how much it is tall: the shape the demo should take.
      const column = shellRef.current?.querySelector<HTMLElement>('.ss-kiosk-stage')?.parentElement
      const width = column?.clientWidth || window.innerWidth
      const height = full.open ? window.innerHeight : room
      const shape = height > 0 ? (width / height) * HEIGHT : WIDTH
      // The design box takes the shape of the column, so the demo's width is the column's width: the
      // conversation gets its share and the form gets its share of everything the page has. Its
      // *height* is untouched — the stage is still drawn to the room the window leaves (see
      // `useScreenRoom`), so it stays exactly as tall as it was; only the scene inside is wider.
      setDesignW(Math.round(Math.max(WIDTH, shape)))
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
      compact={{ below: 700, width: 400, height: 760 }}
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
      // A visitor whose device asks for less motion still gets the walkthrough: the demo playing
      // itself is the whole section, and a still welcome screen with a Start button nobody presses
      // is not the quieter version of it, it is a broken one.
      playWhenReduced
      maxFitHeight={full.open ? undefined : room}
      className="ss-kiosk-stage"
    >
      {() => (
        <>
          {/* Where the cursor waits between loops, clear of every control. */}
          <span className="kiosk-rest" data-target="cursor-rest" aria-hidden="true" />
          <div className="kiosk-frame">
            <KioskReal ref={kiosk} onChange={bump} onDone={bump} />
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
      <div className="kiosk-stage-screen">{stage}</div>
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
