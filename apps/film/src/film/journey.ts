// The line's journey: every job it does, from the first frame to the last, in order.
// It is ink while it is on the paper and light everywhere else, and it is the same line throughout:
// it underlines the time, counts the queue, is the pen that goes wrong, draws the screens of real
// hands, becomes a voice, writes each answer, ticks the box, runs to customer care, and at the end
// becomes the frame of Assisa's mark.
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

/** The queue: where each of the 24 places is (the last is hers). */
export const QUEUE = 24
export function placeInQueue(L: Layout, i: number): Pt {
  const gap = 27
  return [L.row.cx - ((QUEUE - 1) * gap) / 2 + i * gap, L.row.y]
}

/** The message on the phone: its box on the stage. */
export function noteBox(L: Layout) {
  const p = L.phone
  return { cx: p.cx, cy: p.cy - p.h / 2 + p.note + 100, w: p.w - 44, h: 200, r: 32 }
}

/**
 * One outline, three things: it is drawn round the customer's ticket, grows into the phone the bank
 * reaches her on, and at the close shrinks into the frame of Assisa's mark. The box at `t`; `phone`
 * and `mark`: how far each change has gone (0 → 1).
 */
export function frameAt(L: Layout, t: number) {
  const e = L.end
  const k = L.ticket
  const p = L.phone
  const l = lockup(L)
  const part = (span: readonly [number, number]) => E.inOut(Math.min(1, Math.max(0, (t - span[0]) / (span[1] - span[0]))))
  const phone = part(T.phone)
  const mark = part(T.morph)
  const side = e.mark - e.border
  const both = (a: number, b: number, c: number) => mix(mix(a, b, phone), c, mark)
  return { phone, mark, cx: both(k.cx, p.cx, l.markX), cy: both(k.cy, p.cy, l.markY), w: both(k.w + 14, p.w + 14, side), h: both(k.h + 14, p.h + 14, side), r: both(k.r + 7, 62, e.mark * 0.22 - e.border / 2) }
}

/** A line the light leaves behind: drawn as the light passes (`draw`), kept until `until`, then let go. */
export type Trace = { id: string; at: (p: number) => Pt; draw: [number, number]; until: number; ease?: (x: number) => number; width?: number }

const lin = (x: number) => x

export function buildJourney(L: Layout): { light: Light; traces: Trace[] } {
  const segs: Seg[] = []
  const traces: Trace[] = []
  const { onPaper } = paperFor(L)
  const mid = L.W / 2

  // ── 9:12. It underlines the time, then draws the transfer that never arrived.
  const c = L.clock
  const under912 = run([c.bigX - 230, c.bigY + 122], [c.bigX + 230, c.bigY + 122])
  segs.push({ t0: 0, t1: 0.55, at: under912 })
  traces.push({ id: 'time', at: under912, draw: [0, 0.55], until: T.n2.from - 0.3 })
  const sl = L.slip
  const slip = outline(sl.cx, sl.cy, sl.w + 10, sl.h + 10, 38)
  segs.push({ t0: T.slip[0] - 0.32, t1: T.slip[0], at: (p) => slip(p) })
  traces.push({ id: 'slip', at: slip, draw: [T.slip[0] - 0.32, T.slip[0]], until: T.slip[0] + 0.12 })
  segs.push({ t0: T.slip[0] + 0.25, t1: T.slip[1] - 0.05, ease: lin, at: (p) => slip(p * 0.6) })

  // ── The bank. It draws her number, then counts the people ahead of her, one by one, to her.
  const nb = L.number
  const number = outline(nb.cx, nb.cy, nb.w + 12, nb.h + 12, 24)
  segs.push({ t0: T.queue + 0.05, t1: T.queue + 0.42, at: (p) => number(0.1 + p) })
  traces.push({ id: 'number', at: (p) => number(0.1 + p), draw: [T.queue + 0.05, T.queue + 0.42], until: T.queue + 0.55 })
  segs.push({ t0: T.count[0], t1: T.count[1], ease: lin, at: run(placeInQueue(L, 0), placeInQueue(L, QUEUE - 1)) })

  // ── The form, on the paper (ink). The pen is unsure, writes in the wrong box, scratches it out.
  segs.push({
    t0: T.hover[0],
    t1: T.hover[1],
    paper: true,
    at: (p, t) => onPaper(t, [mix(250, boxCentre(STRAY_BOX)[0], p) + 30 * Math.sin(p * 10) * (1 - p), 474 + 8 * Math.sin(p * 17) * (1 - p)]),
  })
  segs.push({ t0: T.stray[0], t1: T.stray[1], paper: true, ease: lin, at: (p, t) => onPaper(t, [boxCentre(STRAY_BOX)[0] + 9 * Math.sin(p * 7), 460 + 28 * p]) })
  segs.push({ t0: T.scribble[0], t1: T.scribble[1], paper: true, ease: lin, at: (p, t) => onPaper(t, scribblePoint(STRAY_BOX, p)) })

  // ── It lifts off and draws the first screen of real hands.
  const s = L.screen
  const screen = outline(s.cx, s.cy, s.w + 10, s.h + 10, s.r + 5)
  const [s1] = T.screens
  segs.push({ t0: s1 - 0.3, t1: s1, at: (p) => screen(p) })
  traces.push({ id: 'screen', at: screen, draw: [s1 - 0.3, s1], until: s1 + 0.12 })
  // Under each thing that is said; between them it runs round the screen as the screens swing.
  const round = outline(s.cx, s.cy, s.w + 44, s.h + 44, s.r + 22)
  T.screens.forEach((at, i) => {
    const half = textWidth(WORDS.screens[i], L.label.size, 600, -0.02) / 2
    const under = run([mid - half, L.label.under], [mid + half, L.label.under])
    const next = i < 2 ? T.screens[i + 1] : T.out
    segs.push({ t0: at + 0.26, t1: at + 0.6, at: under })
    traces.push({ id: `label${i}`, at: under, draw: [at + 0.26, at + 0.6], until: next - 0.2 })
    segs.push({ t0: at + 0.68, t1: next + (i < 2 ? 0.16 : 0.06), ease: E.inOut, at: (p) => round(mix(0.47, -0.1, p)) })
  })

  // ── 10:40. Still waiting: it goes round and round the clock.
  const dock = outline(c.x, c.y, 250, 78, 39)
  segs.push({ t0: T.roll[0] + 0.25, t1: T.roll[1] + 0.2, ease: lin, at: (p) => dock(p * 2.2) })

  // ── The question. It lies flat under it…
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

  // ── With Assisa. While she speaks, the line circles her mark; what the customer says, it carries to the paper.
  const circle = (from: number, to: number) => segs.push({ t0: from, t1: to, ease: lin, at: (p) => mark((p * (to - from)) / 1.05) })
  const carry = (id: SaidId, answer: Answer) => {
    const b = chipBox(L, id)
    const under = run([b.left + 30, b.top + b.h + 1], [b.left + b.w - 30, b.top + b.h + 1])
    segs.push({ t0: answer.run[0], t1: answer.run[1], at: under })
    traces.push({ id: `chip-${id}`, at: under, draw: answer.run, until: answer.gone })
  }
  circle(T.lift, T.wetin.to)
  carry('story', T.sayStory)
  // The form fills itself: her name, her account number box by box, the tick, the amount, her own words.
  const f = WORDS.form
  segs.push({ t0: T.name[0], t1: T.name[1], paper: true, ease: lin, at: (p, t) => onPaper(t, [SPOT.name[0] + inkWidth(f.name.slice(0, Math.round(p * f.name.length))), SPOT.name[1]]) })
  segs.push({
    t0: T.account[0],
    t1: T.account[1],
    paper: true,
    ease: lin,
    at: (p, t) => {
      const along = Math.min(9.999, p * 10)
      const i = Math.floor(along)
      const part = along - i
      return onPaper(t, [boxCentre(i)[0] + (part - 0.5) * 20, 482 - 18 * Math.sin(Math.PI * part)])
    },
  })
  segs.push({ t0: T.tick[0], t1: T.tick[1], paper: true, ease: lin, at: (p, t) => onPaper(t, tickPoint(SPOT.transfer[0], SPOT.transfer[1], p)) })
  segs.push({ t0: T.amount[0], t1: T.amount[1], paper: true, ease: lin, at: (p, t) => onPaper(t, [SPOT.amount[0] + inkWidth(f.amount.slice(0, Math.round(p * f.amount.length))), SPOT.amount[1]]) })
  segs.push({ t0: T.story[0], t1: T.story[1], paper: true, ease: lin, at: (p, t) => onPaper(t, storyEnd(WORDS.said.story, Math.round(p * WORDS.said.story.length))) })
  circle(T.correct.from + 0.3, T.correct.to)
  carry('yes', T.sayYes)
  segs.push({ t0: T.sayYes.write[0], t1: T.sayYes.write[1], paper: true, ease: lin, at: (p, t) => onPaper(t, tickPoint(SPOT.check[0], SPOT.check[1], p, 30)) })

  // ── To customer care. The line rides the finished form across, then sets off for the care team.
  const ticked = tickPoint(SPOT.check[0], SPOT.check[1], 1, 30)
  const [eu, ev] = L.route.from
  segs.push({ t0: T.checked + 0.02, t1: T.route[0], ease: E.inOut, at: (p, t) => onPaper(t, [mix(ticked[0], eu, p), mix(ticked[1], ev, p)]) })
  const from = onPaper(T.route[0], L.route.from)
  const to: Pt = L.route.to
  // A short arc, bowing up (or to the side, when the care team is below the form).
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
  // Round the care team's card as it is read; then it draws her ticket.
  const d = L.desk
  const care = outline(d.left + d.width / 2, d.top + d.height / 2, d.width + 14, d.height + 14, 44)
  segs.push({ t0: T.card + 0.1, t1: T.ticket - 0.45, ease: lin, at: (p) => care(L.id === 'wide' ? 0.93 + p * 0.55 : 0.1 + p * 0.55) })
  const k = L.ticket
  const ticket = outline(k.cx, k.cy, k.w + 14, k.h + 14, k.r + 7)
  segs.push({ t0: T.ticket - 0.26, t1: T.ticket + 0.3, at: (p) => ticket(0.6 + p) })
  traces.push({ id: 'ticket', at: (p) => ticket(0.6 + p), draw: [T.ticket - 0.26, T.ticket + 0.3], until: T.phone[0] - 0.2 })
  segs.push({ t0: T.ticket + 0.3, t1: T.phone[0], ease: lin, at: (p) => ticket(0.6 + p * 0.5) })

  // ── Later. The ticket's outline grows into her phone; the line draws the bank's message on it.
  const framed = (p: number, t: number) => {
    const fr = frameAt(L, t)
    return outline(fr.cx, fr.cy, fr.w, fr.h, fr.r)(p)
  }
  segs.push({ t0: T.phone[0], t1: T.phone[1], ease: lin, at: (p, t) => framed(1.1 + p * 0.9, t) })
  const n = noteBox(L)
  const note = outline(n.cx, n.cy, n.w + 10, n.h + 10, n.r + 5)
  segs.push({ t0: T.notify - 0.32, t1: T.notify, at: (p) => note(p) })
  traces.push({ id: 'note', at: note, draw: [T.notify - 0.32, T.notify], until: T.notify + 0.14 })
  segs.push({ t0: T.notify + 0.3, t1: T.morph[0], ease: lin, at: (p) => note(p * 0.8) })
  // ── The close. The phone's outline shrinks into the frame of Assisa's mark; the line keeps running round it.
  segs.push({ t0: T.morph[0], t1: T.morph[1], ease: lin, at: (p, t) => framed(0.3 + p * 1.2, t) })
  // It writes her name, underlines the promise, and comes home.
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
