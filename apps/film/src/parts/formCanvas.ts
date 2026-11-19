// The bank form, drawn onto a canvas that becomes the 3D paper's surface (PaperSheet). The same
// layout, colours and ink as the app's paper form (apps/staff-app/src/styles/request/complaint-form.css),
// with made-up details only. Drawn from scratch every frame from FormState, so the film is the same on
// every render.
import { random } from 'remotion'
import { C, MONO, SANS } from '../theme'

export const FORM_W = 1024
export const FORM_H = 1448
/** The canvas holds this many pixels per form unit, so a close-up of the paper stays sharp. */
export const FORM_SHARP = 2

/** What is written on the form at this frame. Text fields hold only the part written so far. */
export type FormState = {
  name: string
  account: string
  amount: string
  story: string
  /** Which "what happened" box is ticked, 0 → 1 as the tick is drawn. */
  transferTick: number
  refundTick: number
  /** The box being written into now: it glows lime. */
  active?: 'name' | 'account' | 'amount' | 'story' | 'complaint' | 'resolution'
  /** 0 → 1: "Confirmed by the customer". */
  confirmed: number
  /** The film's opening: a digit written in the wrong box (`shown` 0 → 1), and the scribble over it (0 → 1). */
  stray?: { box: number; digit: string; shown: number }
  scribble?: number
  /** All of the customer's words, so the lines break in the same places while `story` is being written. */
  storyFull?: string
  /** The declaration as a tick box, its tick drawn 0 → 1 (the film's close). */
  check?: number
}

export const EMPTY_FORM: FormState = { name: '', account: '', amount: '', story: '', transferTick: 0, refundTick: 0, confirmed: 0 }

/** The made-up customer and her answers (never real details). */
export const ANSWERS = {
  name: 'Kehinde Ogundeyi',
  account: '0123456789',
  amount: '₦50,000',
  story: 'I sent fifty thousand naira to my brother yesterday on the mobile app, but he never got it.',
} as const

const M = 72 // the page margin
const RIGHT = FORM_W - M

let base: HTMLCanvasElement | null = null
/** The paper itself (colour, grain, a fold): drawn once, then copied under every frame. */
function paperBase(): HTMLCanvasElement {
  if (base) return base
  base = document.createElement('canvas')
  base.width = FORM_W
  base.height = FORM_H
  const g = base.getContext('2d')!
  g.fillStyle = C.paper
  g.fillRect(0, 0, FORM_W, FORM_H)
  // The tooth of the paper: very faint specks, the same every render (seeded).
  for (let i = 0; i < 9000; i++) {
    const x = random(`gx${i}`) * FORM_W
    const y = random(`gy${i}`) * FORM_H
    const dark = random(`gd${i}`) > 0.5
    g.fillStyle = dark ? 'rgba(90, 78, 52, 0.05)' : 'rgba(255, 255, 255, 0.6)'
    g.fillRect(x, y, 1.4, 1.4)
  }
  // A little darker towards the edges, as paper is under a lamp.
  const v = g.createRadialGradient(FORM_W * 0.42, FORM_H * 0.38, FORM_H * 0.2, FORM_W * 0.5, FORM_H * 0.5, FORM_H * 0.78)
  v.addColorStop(0, 'rgba(0,0,0,0)')
  v.addColorStop(1, 'rgba(70, 55, 25, 0.10)')
  g.fillStyle = v
  g.fillRect(0, 0, FORM_W, FORM_H)
  // The fold, a third of the way down.
  const fold = g.createLinearGradient(0, 0, FORM_W, 0)
  fold.addColorStop(0, 'rgba(120,105,70,0)')
  fold.addColorStop(0.15, 'rgba(120,105,70,0.10)')
  fold.addColorStop(0.85, 'rgba(120,105,70,0.10)')
  fold.addColorStop(1, 'rgba(120,105,70,0)')
  g.fillStyle = fold
  g.fillRect(0, FORM_H / 3, FORM_W, 2)
  return base
}

/** Inter, with a plain sans behind it (a canvas falls back to a serif otherwise). */
const font = (size: number, weight = 400, family = `${SANS}, "Segoe UI", Arial, sans-serif`) => `${weight} ${size}px ${family}`

let ruler: CanvasRenderingContext2D | null = null
/** How wide `text` is in the form's ink, in form units (for the pen that follows the writing). */
export function inkWidth(text: string, size = 30) {
  ruler ??= document.createElement('canvas').getContext('2d')
  if (!ruler) return text.length * size * 0.55
  ruler.font = font(size, 500)
  return ruler.measureText(text).width
}

/** The account-number boxes: the middle of box `i`. */
export const boxCentre = (i: number): [number, number] => [M + i * 56 + 25, 475]

/** The scribble that crosses out box `box`: where the pen is at `p` (0 → 1), a hard zigzag. */
export function scribblePoint(box: number, p: number): [number, number] {
  const strokes = 7
  const along = Math.min(1, Math.max(0, p)) * strokes
  const i = Math.min(strokes - 1, Math.floor(along))
  const f = along - i
  const x0 = M + box * 56 - 12
  const x1 = M + box * 56 + 62
  const y = (k: number) => (k % 2 ? 500 : 450) + (k % 3) * 2
  const x = (k: number) => x0 + ((x1 - x0) * k) / strokes
  return [x(i) + (x(i + 1) - x(i)) * f, y(i) + (y(i + 1) - y(i)) * f]
}

/** A tick's pen stroke at `amount` (0 → 1), for a tick box whose corner is at (x, y) and whose side is `side`. */
export function tickPoint(x: number, y: number, amount: number, side = 26): [number, number] {
  const k = side / 26
  const a = Math.min(1, amount * 2)
  const b = Math.max(0, amount * 2 - 1)
  return b > 0 ? [x + (11 + 20 * b) * k, y + (23 - 30 * b) * k] : [x + (4 + 7 * a) * k, y + (13 + 10 * a) * k]
}

/** Where things are on the form (form units), for the camera and the pen. */
export const SPOT = {
  name: [M + 16, 362],
  amount: [M + 16, 776],
  story: [M + 16, 890],
  transfer: [M + 300, 644],
  check: [M, 1258],
} as const

/** The customer's words, broken into the story box's lines. */
export function storyLines(text: string, width = RIGHT - M - 32): string[] {
  const lines: string[] = []
  let line = ''
  for (const w of text.split(' ')) {
    const next = line ? `${line} ${w}` : w
    if (inkWidth(next, 26) > width && line) {
      lines.push(line)
      line = w
    } else line = next
  }
  if (line) lines.push(line)
  return lines
}

/** Where the pen is after writing `count` letters of the customer's words. */
export function storyEnd(full: string, count: number): [number, number] {
  let left = count
  const lines = storyLines(full)
  for (let row = 0; row < lines.length; row++) {
    if (left <= lines[row].length || row === lines.length - 1) return [SPOT.story[0] + inkWidth(lines[row].slice(0, left), 26), SPOT.story[1] + row * 38]
    left -= lines[row].length + 1
  }
  return [SPOT.story[0], SPOT.story[1]]
}

function label(g: CanvasRenderingContext2D, text: string, x: number, y: number) {
  g.font = font(15, 600)
  g.fillStyle = C.paperLabel
  g.letterSpacing = '1.5px'
  g.fillText(text, x, y)
  g.letterSpacing = '0px'
}

function bar(g: CanvasRenderingContext2D, text: string, y: number) {
  g.fillStyle = C.navy
  g.fillRect(M, y, RIGHT - M, 46)
  g.font = font(18, 700)
  g.fillStyle = '#ffffff'
  g.letterSpacing = '2px'
  g.fillText(text, M + 18, y + 30)
  g.letterSpacing = '0px'
}

/** A box on the form; lime when it is being written into now. */
function box(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, active: boolean) {
  if (active) {
    g.fillStyle = 'rgba(228, 242, 34, 0.30)'
    g.fillRect(x - 6, y - 6, w + 12, h + 12)
    g.strokeStyle = '#b9c912'
    g.lineWidth = 3
    g.strokeRect(x - 6, y - 6, w + 12, h + 12)
  }
  g.strokeStyle = '#8f8878'
  g.lineWidth = 1.6
  g.strokeRect(x, y, w, h)
}

function ink(g: CanvasRenderingContext2D, text: string, x: number, y: number, size = 30) {
  g.font = font(size, 500)
  g.fillStyle = C.ink
  g.fillText(text, x, y)
}

/** A tick box with its label; the tick is drawn as a pen stroke, 0 → 1. */
function tick(g: CanvasRenderingContext2D, text: string, x: number, y: number, amount: number, active: boolean) {
  if (active) {
    g.fillStyle = 'rgba(228, 242, 34, 0.30)'
    g.fillRect(x - 6, y - 6, 38, 38)
  }
  g.strokeStyle = '#4c473e'
  g.lineWidth = 2
  g.strokeRect(x, y, 26, 26)
  g.font = font(22, amount > 0 ? 600 : 400)
  g.fillStyle = '#1b1a17'
  g.fillText(text, x + 40, y + 21)
  if (amount <= 0) return
  // The tick: a short stroke down, then a long one up, leaning like a hand's.
  const a = Math.min(1, amount * 2)
  const b = Math.max(0, amount * 2 - 1)
  g.strokeStyle = C.ink
  g.lineWidth = 4.5
  g.lineCap = 'round'
  g.beginPath()
  g.moveTo(x + 4, y + 13)
  g.lineTo(x + 4 + 7 * a, y + 13 + 10 * a)
  if (b > 0) g.lineTo(x + 11 + 20 * b, y + 23 - 30 * b)
  g.stroke()
}

/** Wrap the customer's own words onto the lines of the story box. */
function story(g: CanvasRenderingContext2D, text: string, x: number, y: number, width: number, full?: string) {
  g.font = font(26, 500)
  g.fillStyle = C.ink
  if (full) {
    // The whole answer decides where the lines break; only the part written so far is drawn.
    let left = text.length
    storyLines(full, width).forEach((l, row) => {
      if (left > 0) g.fillText(l.slice(0, left), x, y + row * 38)
      left -= l.length + 1
    })
    return
  }
  const words = text.split(' ')
  let line = ''
  let row = 0
  for (const w of words) {
    const next = line ? `${line} ${w}` : w
    if (g.measureText(next).width > width && line) {
      g.fillText(line, x, y + row * 38)
      line = w
      row++
    } else line = next
  }
  if (line) g.fillText(line, x, y + row * 38)
}

/** Draw the whole form for this frame. */
export function drawForm(canvas: HTMLCanvasElement, s: FormState) {
  canvas.width = FORM_W * FORM_SHARP
  canvas.height = FORM_H * FORM_SHARP
  const g = canvas.getContext('2d')!
  g.setTransform(FORM_SHARP, 0, 0, FORM_SHARP, 0, 0)
  g.drawImage(paperBase(), 0, 0, FORM_W, FORM_H)
  g.textBaseline = 'alphabetic'

  // The bank's letterhead (made up: Sandbox Bank is the demo's pretend bank).
  g.fillStyle = C.navy
  g.fillRect(M, 70, 66, 66)
  g.font = font(40, 700)
  g.fillStyle = '#ffffff'
  g.textAlign = 'center'
  g.fillText('S', M + 33, 117)
  g.textAlign = 'left'
  g.font = font(21, 700)
  g.fillStyle = '#1b1a17'
  g.letterSpacing = '1px'
  g.fillText('SANDBOX BANK PLC', M + 90, 92)
  g.letterSpacing = '0px'
  g.font = font(40, 700)
  g.fillText('Customer complaint form', M + 90, 138)
  g.font = font(19)
  g.fillStyle = C.paperLabel
  g.fillText('Transaction complaint · Ikoyi Branch', M + 90, 170)
  g.font = font(19, 500, MONO)
  g.fillStyle = C.serial
  g.textAlign = 'right'
  g.fillText('Nº AR-27X4Q', RIGHT, 92)
  g.textAlign = 'left'
  g.fillStyle = '#1b1a17'
  g.fillRect(M, 204, RIGHT - M, 3)

  // A. Customer details
  bar(g, 'A. CUSTOMER DETAILS', 234)
  label(g, 'CUSTOMER NAME', M, 316)
  box(g, M, 328, RIGHT - M, 58, s.active === 'name')
  ink(g, s.name, M + 16, 368)

  label(g, 'ACCOUNT NUMBER', M, 432)
  for (let i = 0; i < 10; i++) {
    const x = M + i * 56
    g.strokeStyle = '#8f8878'
    g.lineWidth = 1.6
    if (s.active === 'account' && i === s.account.length) {
      g.fillStyle = 'rgba(228, 242, 34, 0.35)'
      g.fillRect(x, 444, 50, 62)
    }
    g.strokeRect(x, 444, 50, 62)
    const d = s.account[i]
    if (d) {
      g.font = font(32, 500)
      g.fillStyle = C.ink
      g.textAlign = 'center'
      g.fillText(d, x + 25, 487)
      g.textAlign = 'left'
    }
  }
  // The film's opening: a digit in the wrong box, then scratched out, hard.
  if (s.stray && s.stray.shown > 0) {
    g.globalAlpha = s.stray.shown
    g.font = font(32, 500)
    g.fillStyle = C.ink
    g.textAlign = 'center'
    g.fillText(s.stray.digit, M + s.stray.box * 56 + 25, 487)
    g.textAlign = 'left'
    g.globalAlpha = 1
    if (s.scribble && s.scribble > 0) {
      g.strokeStyle = C.ink
      g.lineWidth = 4
      g.lineCap = 'round'
      g.lineJoin = 'round'
      g.beginPath()
      const steps = Math.max(2, Math.ceil(s.scribble * 56))
      for (let i = 0; i <= steps; i++) {
        const [x, y] = scribblePoint(s.stray.box, (s.scribble * i) / steps)
        if (i) g.lineTo(x, y)
        else g.moveTo(x, y)
      }
      g.stroke()
    }
  }
  label(g, 'PHONE NUMBER', 670, 432)
  box(g, 670, 444, RIGHT - 670, 62, false)

  // B. Complaint details
  bar(g, 'B. COMPLAINT DETAILS', 546)
  label(g, 'WHAT HAPPENED', M, 628)
  tick(g, 'Unrecognised debit', M, 644, 0, false)
  tick(g, 'Transfer not received', M + 300, 644, s.transferTick, s.active === 'complaint')
  tick(g, 'Debited twice', M + 640, 644, 0, false)

  label(g, 'AMOUNT', M, 730)
  box(g, M, 742, 400, 58, s.active === 'amount')
  ink(g, s.amount, M + 16, 782)
  label(g, 'TRANSACTION DATE', 532, 730)
  box(g, 532, 742, RIGHT - 532, 58, false)

  label(g, 'WHAT HAPPENED, IN THE CUSTOMER’S WORDS', M, 846)
  box(g, M, 858, RIGHT - M, 132, s.active === 'story')
  story(g, s.story, M + 16, 898, RIGHT - M - 32, s.storyFull)

  // C. What the customer would like
  bar(g, 'C. WHAT THE CUSTOMER WOULD LIKE', 1024)
  tick(g, 'Refund or reverse it', M, 1100, s.refundTick, s.active === 'resolution')
  tick(g, 'Investigate and explain', M + 380, 1100, 0, false)

  // D. Declaration
  bar(g, 'D. DECLARATION', 1166)
  g.font = font(21)
  g.fillStyle = '#1b1a17'
  g.fillText('I confirm that the information above is correct.', M, 1240)
  g.font = font(22, 600)
  if (s.check !== undefined) {
    // The film: a tick box the pen ticks, and the words turn green when it has.
    const [cx, cy] = SPOT.check
    g.strokeStyle = '#4c473e'
    g.lineWidth = 2
    g.strokeRect(cx, cy, 30, 30)
    if (s.check > 0) {
      g.strokeStyle = '#1a7a33'
      g.lineWidth = 5
      g.lineCap = 'round'
      g.lineJoin = 'round'
      g.beginPath()
      g.moveTo(...tickPoint(cx, cy, 0, 30))
      const steps = Math.max(2, Math.ceil(s.check * 20))
      for (let i = 1; i <= steps; i++) g.lineTo(...tickPoint(cx, cy, (s.check * i) / steps, 30))
      g.stroke()
    }
    g.fillStyle = s.check >= 1 ? '#1a7a33' : '#8a5a00'
    g.fillText(s.check >= 1 ? 'Confirmed by the customer' : 'Not yet confirmed by the customer', cx + 46, cy + 23)
  } else if (s.confirmed > 0) {
    g.globalAlpha = s.confirmed
    g.fillStyle = '#1a7a33'
    g.fillText('✓  Confirmed by the customer', M, 1282)
    g.globalAlpha = 1
  } else {
    g.fillStyle = '#8a5a00'
    g.fillText('Not yet confirmed by the customer', M, 1282)
  }

  // The printed footer.
  g.fillStyle = 'rgba(27, 26, 23, 0.14)'
  g.fillRect(M, 1370, RIGHT - M, 1)
  g.font = font(15)
  g.fillStyle = C.paperLabel
  g.fillText('Prepared with Assisa · Draft AR-27X4Q · PROTOTYPE: synthetic data, not a real bank form.', M, 1398)
}
