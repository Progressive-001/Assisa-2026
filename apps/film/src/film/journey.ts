// The light's journey: every job it does, from the first frame to the last, in order.
// It is ink while it is on the paper and light everywhere else, and it is the same line throughout:
// the pen that hesitates, the outline of each screen, the voice, the pen that writes each answer,
// the tick, the route to the counter, and at the end Assisa's own mark.
import { boxCentre, inkWidth, scribblePoint, storyEnd, tickPoint } from '../parts/formCanvas'
import { SANS } from '../theme'
import { T, WORDS, type Answer, type SaidId } from './clock'
import { E, makeLight, mix, outline, run, type Light, type Pt, type Seg } from './light'
import { onPaper, SPOT, STRAY_BOX } from './paper'

/** Where everything sits on the 1920 × 1080 stage. */
export const GEO = {
  /** The glass screen in the middle (the real hands). */
  screen: { cx: 960, cy: 440, w: 900, h: 506, r: 30 },
  label: { y: 800, size: 46, under: 846 },
  /** "What if you could / just say it?", and the line under it that becomes a voice. */
  ask: { y1: 372, y2: 492, size: 104, lineY: 652, x0: 610, x1: 1310 },
  /** The kiosk tablet; its mark's middle is what the light circles while Assisa speaks. */
  tablet: { left: 150, top: 190, width: 620, markX: 234, markY: 274, mark: 64 },
  /** What the customer says. */
  chip: { left: 170, bottom: 962, size: 32, pad: 28, face: 56, gap: 18, wrap: 560 },
  /** Behind the counter. */
  desk: { left: 880, top: 236, width: 920, height: 430, tapX: 1615, tapY: 542 },
  ticket: { cx: 1400, cy: 806, w: 620, h: 172, r: 30 },
  /** The close. */
  end: { markY: 372, mark: 150, border: 10, wordSize: 128, tagY1: 590, tagY2: 700, tagSize: 96, pillY: 868, pillW: 290, pillH: 78 },
} as const

let ruler: HTMLSpanElement | null = null
/** How wide `text` is on the stage, in the film's lettering (measured as the page itself lays it out). */
export function textWidth(text: string, size: number, weight: number, tracking = 0) {
  if (!ruler) {
    ruler = document.createElement('span')
    ruler.style.cssText = 'position:absolute;left:-99999px;top:0;visibility:hidden;white-space:nowrap'
    document.body.appendChild(ruler)
  }
  ruler.style.font = `${weight} ${size}px ${SANS}, "Segoe UI", Arial, sans-serif`
  ruler.style.letterSpacing = `${tracking}em`
  ruler.textContent = text
  return ruler.getBoundingClientRect().width
}

/** The customer's words in their chip: its box on the stage. */
export function chipBox(id: SaidId) {
  const c = GEO.chip
  const wide = textWidth(`“${WORDS.said[id]}”`, c.size, 500)
  const lines = Math.ceil(wide / c.wrap)
  const text = Math.min(wide, c.wrap)
  const w = c.pad + c.face + c.gap + text + c.pad + 10
  const h = lines > 1 ? 52 + lines * c.size * 1.28 : 92
  return { left: c.left, top: c.bottom - h, w, h, text, lines }
}

/** The close: the mark and the name beside it, centred as one. */
export function lockup() {
  const e = GEO.end
  const word = textWidth('Assisa', e.wordSize, 700, -0.02)
  const left = 960 - (e.mark + 36 + word) / 2
  return { markX: left + e.mark / 2, markY: e.markY, wordX: left + e.mark + 36, word, tag2: textWidth(WORDS.tag[1], e.tagSize, 600, -0.028) }
}

/**
 * The handover into the close: the outline round the customer's ticket shrinks and becomes the frame
 * of Assisa's mark. The box at `t`, and how far it has gone (0 = the ticket, 1 = the mark's frame).
 */
export function frameAt(t: number) {
  const e = GEO.end
  const k = GEO.ticket
  const l = lockup()
  const m = E.inOut(Math.min(1, Math.max(0, (t - T.morph[0]) / (T.morph[1] - T.morph[0]))))
  const side = e.mark - e.border
  return { m, cx: mix(k.cx, l.markX, m), cy: mix(k.cy, l.markY, m), w: mix(k.w + 14, side, m), h: mix(k.h + 14, side, m), r: mix(k.r + 7, e.mark * 0.22 - e.border / 2, m) }
}

/** A line the light leaves behind: drawn as the light passes (`draw`), kept until `until`, then let go. */
export type Trace = { id: string; at: (p: number) => Pt; draw: [number, number]; until: number; ease?: (x: number) => number; width?: number }

const lin = (x: number) => x

export function buildJourney(): { light: Light; traces: Trace[] } {
  const segs: Seg[] = []
  const traces: Trace[] = []
  const g = GEO

  // ── The opening, on the paper (ink). The pen is unsure, writes in the wrong box, scratches it out.
  segs.push({
    t0: T.hover[0],
    t1: T.hover[1],
    paper: true,
    at: (p, t) => onPaper(t, [mix(250, boxCentre(STRAY_BOX)[0], p) + 30 * Math.sin(p * 10) * (1 - p), 474 + 8 * Math.sin(p * 17) * (1 - p)]),
  })
  segs.push({ t0: T.stray[0], t1: T.stray[1], paper: true, ease: lin, at: (p, t) => onPaper(t, [boxCentre(STRAY_BOX)[0] + 9 * Math.sin(p * 7), 460 + 28 * p]) })
  segs.push({ t0: T.scribble[0], t1: T.scribble[1], paper: true, ease: lin, at: (p, t) => onPaper(t, scribblePoint(STRAY_BOX, p)) })

  // ── It lifts off, turns to light, and draws the first screen.
  const screen = outline(g.screen.cx, g.screen.cy, g.screen.w + 10, g.screen.h + 10, g.screen.r + 5)
  const [s1, s2, s3] = T.screens
  segs.push({ t0: s1 - 0.3, t1: s1, at: (p) => screen(p) })
  traces.push({ id: 'screen', at: screen, draw: [s1 - 0.3, s1], until: s1 + 0.12 })
  // Under each line of the real hands; between them it runs round the screen as the screens swing.
  const round = outline(g.screen.cx, g.screen.cy, g.screen.w + 44, g.screen.h + 44, g.screen.r + 22)
  ;[s1, s2, s3].forEach((s, i) => {
    const half = textWidth(WORDS.screens[i], g.label.size, 600, -0.02) / 2
    const under = run([960 - half, g.label.under], [960 + half, g.label.under])
    const next = i < 2 ? T.screens[i + 1] : T.out
    segs.push({ t0: s + 0.26, t1: s + 0.6, at: under })
    traces.push({ id: `label${i}`, at: under, draw: [s + 0.26, s + 0.6], until: next - 0.2 })
    segs.push({ t0: s + 0.68, t1: next + (i < 2 ? 0.16 : 0.06), ease: E.inOut, at: (p) => round(mix(0.47, -0.1, p)) })
  })

  // ── The turn. Back to the paper: the scribble is un-drawn, the digits wiped, right to left.
  segs.push({ t0: T.erase[0], t1: T.erase[1], paper: true, at: (p, t) => onPaper(t, scribblePoint(STRAY_BOX, 1 - p)) })
  segs.push({ t0: T.wipe[0], t1: T.wipe[1], paper: true, ease: lin, at: (p, t) => onPaper(t, [mix(boxCentre(STRAY_BOX)[0] - 30, boxCentre(0)[0], p), 476]) })
  // It lies flat under the question…
  const flat = run([g.ask.x0, g.ask.lineY], [g.ask.x1, g.ask.lineY])
  segs.push({ t0: T.flat[0], t1: T.flat[1], at: flat })
  // …rides the line as it becomes a voice (VoiceLine draws the line itself)…
  segs.push({ t0: T.wave[0], t1: T.wave[1], ease: lin, at: (p, t) => [mix(g.ask.x1, g.ask.x0, 0.5 - 0.5 * Math.cos(p * Math.PI * 2)) , g.ask.lineY + waveY(mix(g.ask.x1, g.ask.x0, 0.5 - 0.5 * Math.cos(p * Math.PI * 2)), t)] })
  // …and gathers into a point that becomes Assisa.
  const mark = outline(g.tablet.markX, g.tablet.markY, g.tablet.mark + 30, g.tablet.mark + 30, 26)
  segs.push({ t0: T.gather[0], t1: T.gather[1], ease: E.inOut, at: (p) => run([g.ask.x1, g.ask.lineY], mark(0))(p) })

  // ── The conversation. While she speaks, the light circles her mark; each answer it carries to the paper.
  const circle = (from: number, to: number) => segs.push({ t0: from, t1: to, ease: lin, at: (p) => mark((p * (to - from)) / 1.05) })
  const carry = (id: SaidId, a: Answer) => {
    const b = chipBox(id)
    const under = run([b.left + 30, b.top + b.h + 1], [b.left + b.w - 30, b.top + b.h + 1])
    segs.push({ t0: a.run[0], t1: a.run[1], at: under })
    traces.push({ id: `chip-${id}`, at: under, draw: a.run, until: a.gone })
  }
  circle(T.lift, T.askName.to)
  carry('name', T.sayName)
  segs.push({
    t0: T.sayName.write[0],
    t1: T.sayName.write[1],
    paper: true,
    ease: lin,
    at: (p, t) => onPaper(t, [SPOT.name[0] + inkWidth(WORDS.said.name.slice(0, Math.round(p * WORDS.said.name.length))), SPOT.name[1]]),
  })
  circle(T.askAccount.from + 0.32, T.askAccount.to)
  carry('account', T.sayAccount)
  segs.push({
    t0: T.sayAccount.write[0],
    t1: T.sayAccount.write[1],
    paper: true,
    ease: lin,
    // Box to box, with a little hop between them.
    at: (p, t) => {
      const along = Math.min(9.999, p * 10)
      const i = Math.floor(along)
      const f = along - i
      return onPaper(t, [boxCentre(i)[0] + (f - 0.5) * 20, 482 - 18 * Math.sin(Math.PI * f)])
    },
  })
  circle(T.askStory.from + 0.3, T.askStory.to)
  carry('story', T.sayStory)
  segs.push({ t0: T.tick[0], t1: T.tick[1], paper: true, ease: lin, at: (p, t) => onPaper(t, tickPoint(SPOT.transfer[0], SPOT.transfer[1], p)) })
  segs.push({ t0: T.amount[0], t1: T.amount[1], paper: true, ease: lin, at: (p, t) => onPaper(t, [SPOT.amount[0] + inkWidth(WORDS.amount.slice(0, Math.round(p * WORDS.amount.length))), SPOT.amount[1]]) })
  segs.push({ t0: T.story[0], t1: T.story[1], paper: true, ease: lin, at: (p, t) => onPaper(t, storyEnd(WORDS.said.story, Math.round(p * WORDS.said.story.length))) })
  // "Make I confirm": she reads it back, and the light runs down the answers.
  const stops = [362, 476, 658, 776, 915]
  segs.push({
    t0: T.scan[0],
    t1: T.scan[1],
    paper: true,
    ease: lin,
    at: (p, t) => {
      const along = Math.min(3.999, p * 4)
      const i = Math.floor(along)
      return onPaper(t, [48, mix(stops[i], stops[i + 1], E.io(along - i))])
    },
  })
  circle(T.correct.from + 0.36, T.correct.to)
  carry('yes', T.sayYes)
  segs.push({ t0: T.sayYes.write[0], t1: T.sayYes.write[1], paper: true, ease: lin, at: (p, t) => onPaper(t, tickPoint(SPOT.check[0], SPOT.check[1], p, 30)) })

  // ── Behind the counter: the route to staff, the tap that approves, the customer's ticket.
  // The light rides the finished form across, from the tick to the sheet's edge, then sets off for the counter.
  const ticked = tickPoint(SPOT.check[0], SPOT.check[1], 1, 30)
  segs.push({ t0: T.checked + 0.02, t1: T.route[0], ease: E.inOut, at: (p, t) => onPaper(t, [mix(ticked[0], 1016, p), mix(ticked[1], 724, p)]) })
  const edge = onPaper(T.route[0], [1016, 724])
  const route = (p: number): Pt => {
    const a: Pt = edge
    const b: Pt = [g.desk.left - 4, g.desk.tapY]
    const q = 1 - p
    return [q * q * a[0] + 2 * q * p * ((a[0] + b[0]) / 2) + p * p * b[0], q * q * a[1] + 2 * q * p * (Math.min(a[1], b[1]) - 120) + p * p * b[1]]
  }
  segs.push({ t0: T.route[0], t1: T.route[1], at: route })
  traces.push({ id: 'route', at: route, draw: T.route, until: T.clear - 0.5, width: 5 })
  segs.push({ t0: T.tap - 0.16, t1: T.tap + 0.12, ease: lin, at: () => [g.desk.tapX, g.desk.tapY] })
  const ticket = outline(g.ticket.cx, g.ticket.cy, g.ticket.w + 14, g.ticket.h + 14, g.ticket.r + 7)
  segs.push({ t0: T.ticket - 0.26, t1: T.ticket + 0.3, at: (p) => ticket(0.6 + p) })
  traces.push({ id: 'ticket', at: (p) => ticket(0.6 + p), draw: [T.ticket - 0.26, T.ticket + 0.3], until: T.morph[0] - 0.2 })
  segs.push({ t0: T.ticket + 0.3, t1: T.morph[0], ease: lin, at: (p) => ticket(0.6 + p * 0.5) })
  // The ticket's outline shrinks into the frame of Assisa's mark; the light keeps running round it.
  segs.push({
    t0: T.morph[0],
    t1: T.morph[1],
    ease: lin,
    at: (p, t) => {
      const f = frameAt(t)
      return outline(f.cx, f.cy, f.w, f.h, f.r)(1.1 + p * 1.4)
    },
  })

  // ── The close: it draws Assisa's mark, writes her name, underlines the promise, and comes home.
  const l = lockup()
  const e = g.end
  segs.push({ t0: T.word[0], t1: T.word[1], at: run([l.wordX, l.markY + 74], [l.wordX + l.word, l.markY + 74]) })
  const promise = run([960 - l.tag2 / 2, e.tagY2 + 62], [960 + l.tag2 / 2, e.tagY2 + 62])
  segs.push({ t0: T.under[0], t1: T.under[1], at: promise })
  traces.push({ id: 'promise', at: promise, draw: T.under, until: T.end + 1, width: 6 })
  const pill = outline(960, e.pillY, e.pillW + 12, e.pillH + 12, (e.pillH + 12) / 2)
  segs.push({ t0: T.pill - 0.3, t1: T.pill + 0.02, at: (p) => pill(0.55 + p) })
  traces.push({ id: 'pill', at: (p) => pill(0.55 + p), draw: [T.pill - 0.3, T.pill + 0.02], until: T.pill + 0.1 })
  // The spiral home, into the mark.
  segs.push({
    t0: T.spiral[0],
    t1: T.spiral[1],
    ease: lin,
    at: (p) => {
      const r = mix(250, 0, E.io(p))
      const a = 0.9 + p * Math.PI * 2 * 1.15
      return [l.markX + Math.cos(a) * r * 1.25, l.markY + Math.sin(a) * r]
    },
  })

  return { light: makeLight(segs), traces }
}

/** The voice line's shape: how far the line is lifted at x, at time t (nothing before "just say it?"). */
export function waveY(x: number, t: number): number {
  const g = GEO.ask
  const on = Math.min(1, Math.max(0, (t - T.wave[0]) / 0.3)) * (1 - Math.min(1, Math.max(0, (t - T.gather[0]) / (T.gather[1] - T.gather[0] - 0.08))))
  if (on <= 0) return 0
  const k = (x - g.x0) / (g.x1 - g.x0)
  const env = Math.sin(Math.PI * Math.min(1, Math.max(0, k)))
  // Three syllables, as "just say it" is said.
  const said = 0.45 + 0.55 * Math.abs(Math.sin((t - T.wave[0]) * 8.2))
  return on * env * said * (34 * Math.sin(x * 0.043 - t * 15) + 16 * Math.sin(x * 0.097 + t * 9) + 9 * Math.sin(x * 0.21 - t * 22))
}
