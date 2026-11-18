// The light's journey: every job it does, from the first frame to the last, in order.
// It is ink while it is on the paper and light everywhere else, and it is the same line throughout:
// the pen that hesitates, the outline of each screen, the voice, the pen that writes each answer,
// the tick, the route to the counter, and at the end Assisa's own mark.
import { boxCentre, inkWidth, scribblePoint, storyEnd, tickPoint } from '../parts/formCanvas'
import { SANS } from '../theme'
import { T, WORDS, type Answer, type SaidId } from './clock'
import { markOf, type Layout } from './layout'
import { E, makeLight, mix, outline, run, type Light, type Pt, type Seg } from './light'
import { paperFor, SPOT, STRAY_BOX } from './paper'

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
export function chipBox(L: Layout, id: SaidId) {
  const c = L.chip
  const wide = textWidth(`“${WORDS.said[id]}”`, c.size, 500)
  const lines = Math.ceil(wide / c.wrap)
  const text = Math.min(wide, c.wrap)
  const w = c.pad + c.face + c.gap + text + c.pad + 10
  const h = lines > 1 ? 52 + lines * c.size * 1.28 : 92
  return { left: c.left, top: c.bottom - h, w, h, text, lines }
}

/** The close: the mark and the name beside it, centred as one. */
export function lockup(L: Layout) {
  const e = L.end
  const word = textWidth('Assisa', e.wordSize, 700, -0.02)
  const left = L.W / 2 - (e.mark + 36 + word) / 2
  return { markX: left + e.mark / 2, markY: e.markY, wordX: left + e.mark + 36, word, tag2: textWidth(WORDS.tag[1], e.tagSize, 600, -0.028) }
}

/**
 * The handover into the close: the outline round the customer's ticket shrinks and becomes the frame
 * of Assisa's mark. The box at `t`, and how far it has gone (0 = the ticket, 1 = the mark's frame).
 */
export function frameAt(L: Layout, t: number) {
  const e = L.end
  const k = L.ticket
  const l = lockup(L)
  const m = E.inOut(Math.min(1, Math.max(0, (t - T.morph[0]) / (T.morph[1] - T.morph[0]))))
  const side = e.mark - e.border
  return { m, cx: mix(k.cx, l.markX, m), cy: mix(k.cy, l.markY, m), w: mix(k.w + 14, side, m), h: mix(k.h + 14, side, m), r: mix(k.r + 7, e.mark * 0.22 - e.border / 2, m) }
}

/** A line the light leaves behind: drawn as the light passes (`draw`), kept until `until`, then let go. */
export type Trace = { id: string; at: (p: number) => Pt; draw: [number, number]; until: number; ease?: (x: number) => number; width?: number }

const lin = (x: number) => x

export function buildJourney(L: Layout): { light: Light; traces: Trace[] } {
  const segs: Seg[] = []
  const traces: Trace[] = []
  const { onPaper } = paperFor(L)
  const mid = L.W / 2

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
  const s = L.screen
  const screen = outline(s.cx, s.cy, s.w + 10, s.h + 10, s.r + 5)
  const [s1] = T.screens
  segs.push({ t0: s1 - 0.3, t1: s1, at: (p) => screen(p) })
  traces.push({ id: 'screen', at: screen, draw: [s1 - 0.3, s1], until: s1 + 0.12 })
  // Under each line of the real hands; between them it runs round the screen as the screens swing.
  const round = outline(s.cx, s.cy, s.w + 44, s.h + 44, s.r + 22)
  T.screens.forEach((at, i) => {
    const half = textWidth(WORDS.screens[i], L.label.size, 600, -0.02) / 2
    const under = run([mid - half, L.label.under], [mid + half, L.label.under])
    const next = i < 2 ? T.screens[i + 1] : T.out
    segs.push({ t0: at + 0.26, t1: at + 0.6, at: under })
    traces.push({ id: `label${i}`, at: under, draw: [at + 0.26, at + 0.6], until: next - 0.2 })
    segs.push({ t0: at + 0.68, t1: next + (i < 2 ? 0.16 : 0.06), ease: E.inOut, at: (p) => round(mix(0.47, -0.1, p)) })
  })

  // ── The turn. Back to the paper: the scribble is un-drawn, the digits wiped, right to left.
  segs.push({ t0: T.erase[0], t1: T.erase[1], paper: true, at: (p, t) => onPaper(t, scribblePoint(STRAY_BOX, 1 - p)) })
  segs.push({ t0: T.wipe[0], t1: T.wipe[1], paper: true, ease: lin, at: (p, t) => onPaper(t, [mix(boxCentre(STRAY_BOX)[0] - 30, boxCentre(0)[0], p), 476]) })
  // It lies flat under the question…
  const a = L.ask
  segs.push({ t0: T.flat[0], t1: T.flat[1], at: run([a.x0, a.lineY], [a.x1, a.lineY]) })
  // …rides the line as it becomes a voice (LightLayer draws the line itself)…
  segs.push({
    t0: T.wave[0],
    t1: T.wave[1],
    ease: lin,
    at: (p, t) => {
      const x = mix(a.x1, a.x0, 0.5 - 0.5 * Math.cos(p * Math.PI * 2))
      return [x, a.lineY + waveY(L, x, t)]
    },
  })
  // …and gathers into a point that becomes Assisa.
  const m = markOf(L)
  const mark = outline(m.x, m.y, L.tablet.mark + 30, L.tablet.mark + 30, 26)
  segs.push({ t0: T.gather[0], t1: T.gather[1], ease: E.inOut, at: run([a.x1, a.lineY], mark(0)) })

  // ── The conversation. While she speaks, the light circles her mark; each answer it carries to the paper.
  const circle = (from: number, to: number) => segs.push({ t0: from, t1: to, ease: lin, at: (p) => mark((p * (to - from)) / 1.05) })
  const carry = (id: SaidId, answer: Answer) => {
    const b = chipBox(L, id)
    const under = run([b.left + 30, b.top + b.h + 1], [b.left + b.w - 30, b.top + b.h + 1])
    segs.push({ t0: answer.run[0], t1: answer.run[1], at: under })
    traces.push({ id: `chip-${id}`, at: under, draw: answer.run, until: answer.gone })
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
  const [eu, ev] = L.route.from
  segs.push({ t0: T.checked + 0.02, t1: T.route[0], ease: E.inOut, at: (p, t) => onPaper(t, [mix(ticked[0], eu, p), mix(ticked[1], ev, p)]) })
  const from = onPaper(T.route[0], L.route.from)
  const to: Pt = L.route.to
  // A short arc, bowing up (or to the side, when the counter is below the form).
  const far = Math.hypot(to[0] - from[0], to[1] - from[1])
  const bow = Math.min(120, far * 0.6)
  const side = Math.abs(to[0] - from[0]) > Math.abs(to[1] - from[1])
  const bend: Pt = [(from[0] + to[0]) / 2 + (side ? 0 : bow), (from[1] + to[1]) / 2 - (side ? bow : 0)]
  const route = (p: number): Pt => {
    const q = 1 - p
    return [q * q * from[0] + 2 * q * p * bend[0] + p * p * to[0], q * q * from[1] + 2 * q * p * bend[1] + p * p * to[1]]
  }
  segs.push({ t0: T.route[0], t1: T.route[1], at: route })
  traces.push({ id: 'route', at: route, draw: T.route, until: T.clear - 0.5, width: 5 })
  segs.push({ t0: T.tap - 0.16, t1: T.tap + 0.12, ease: lin, at: () => [L.desk.tapX, L.desk.tapY] })
  const k = L.ticket
  const ticket = outline(k.cx, k.cy, k.w + 14, k.h + 14, k.r + 7)
  segs.push({ t0: T.ticket - 0.26, t1: T.ticket + 0.3, at: (p) => ticket(0.6 + p) })
  traces.push({ id: 'ticket', at: (p) => ticket(0.6 + p), draw: [T.ticket - 0.26, T.ticket + 0.3], until: T.morph[0] - 0.2 })
  segs.push({ t0: T.ticket + 0.3, t1: T.morph[0], ease: lin, at: (p) => ticket(0.6 + p * 0.5) })
  // The ticket's outline shrinks into the frame of Assisa's mark; the light keeps running round it.
  segs.push({
    t0: T.morph[0],
    t1: T.morph[1],
    ease: lin,
    at: (p, t) => {
      const f = frameAt(L, t)
      return outline(f.cx, f.cy, f.w, f.h, f.r)(1.1 + p * 1.4)
    },
  })

  // ── The close: it writes her name, underlines the promise, and comes home.
  const l = lockup(L)
  const e = L.end
  segs.push({ t0: T.word[0], t1: T.word[1], at: run([l.wordX, l.markY + 74], [l.wordX + l.word, l.markY + 74]) })
  const promise = run([mid - l.tag2 / 2, e.tagY2 + 62], [mid + l.tag2 / 2, e.tagY2 + 62])
  segs.push({ t0: T.under[0], t1: T.under[1], at: promise })
  traces.push({ id: 'promise', at: promise, draw: T.under, until: T.end + 1, width: 6 })
  const pill = outline(mid, e.pillY, e.pillW + 12, e.pillH + 12, (e.pillH + 12) / 2)
  segs.push({ t0: T.pill - 0.3, t1: T.pill + 0.02, at: (p) => pill(0.55 + p) })
  traces.push({ id: 'pill', at: (p) => pill(0.55 + p), draw: [T.pill - 0.3, T.pill + 0.02], until: T.pill + 0.1 })
  // The spiral home, into the mark.
  segs.push({
    t0: T.spiral[0],
    t1: T.spiral[1],
    ease: lin,
    at: (p) => {
      const r = mix(250, 0, E.io(p))
      const turn = 0.9 + p * Math.PI * 2 * 1.15
      return [l.markX + Math.cos(turn) * r * 1.25, l.markY + Math.sin(turn) * r]
    },
  })

  return { light: makeLight(segs), traces }
}

/** The voice line's shape: how far the line is lifted at x, at time t (nothing before "just say it?"). */
export function waveY(L: Layout, x: number, t: number): number {
  const g = L.ask
  const on = Math.min(1, Math.max(0, (t - T.wave[0]) / 0.3)) * (1 - Math.min(1, Math.max(0, (t - T.gather[0]) / (T.gather[1] - T.gather[0] - 0.08))))
  if (on <= 0) return 0
  const k = (x - g.x0) / (g.x1 - g.x0)
  const env = Math.sin(Math.PI * Math.min(1, Math.max(0, k)))
  // Three syllables, as "just say it" is said.
  const said = 0.45 + 0.55 * Math.abs(Math.sin((t - T.wave[0]) * 8.2))
  return on * env * said * (34 * Math.sin(x * 0.043 - t * 15) + 16 * Math.sin(x * 0.097 + t * 9) + 9 * Math.sin(x * 0.21 - t * 22))
}
