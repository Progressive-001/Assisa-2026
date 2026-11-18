// Where everything sits, for each shape the film is published in: wide (16:9, the website and
// pitches) and tall (9:16, a phone). The story, the clock and the light's jobs are the same; only
// the places change. In the wide film Assisa's tablet and the paper sit side by side; in the tall
// one the tablet is above and the paper below.

/** How the sheet is held: its size and turn, how much it ripples, how solid it is. */
export type Hold = { scale: number; rotX?: number; rotY?: number; rotZ?: number; wave?: number; opacity?: number }
/** A pose of the paper: how it is held, and which point of the form (u, v) sits at which point of the stage (x, y). */
export type Aim = [Hold, number, number, number, number]
export type PoseName = 'close1' | 'close2' | 'low' | 'fore' | 'under' | 'name' | 'account' | 'story' | 'whole' | 'sign' | 'sent' | 'away'

export type Layout = {
  id: 'wide' | 'tall'
  W: number
  H: number
  /** The glass screen in the middle (the real hands); `step`: how far apart the screens sit. */
  screen: { cx: number; cy: number; w: number; h: number; r: number; step: number }
  label: { y: number; size: number; under: number }
  /** "What if you could / just say it?", and the line under it that becomes a voice. */
  ask: { y1: number; y2: number; size: number; lineY: number; x0: number; x1: number }
  /** The kiosk tablet; `turn`: how far it is turned towards the paper (degrees). */
  tablet: { left: number; top: number; width: number; mark: number; turn: number }
  /** What the customer says. */
  chip: { left: number; bottom: number; size: number; pad: number; face: number; gap: number; wrap: number }
  /** Behind the counter. */
  desk: { left: number; top: number; width: number; height: number; tapX: number; tapY: number }
  ticket: { cx: number; cy: number; w: number; h: number; r: number }
  /** The route from the finished form (a point on the sheet) to the counter (a point on the stage). */
  route: { from: [number, number]; to: [number, number] }
  /** The close. */
  end: { markY: number; mark: number; border: number; wordSize: number; tagY1: number; tagY2: number; tagSize: number; pillY: number; pillW: number; pillH: number }
  /** The soft ring of light behind the paper while it is filled, and behind the close: x, y, size. */
  halo: { fill: [number, number, number]; close: [number, number, number] }
  paper: Record<PoseName, Aim>
}

// How the sheet is held while Assisa and the customer talk: turned a little towards the tablet.
const HELD: Hold = { scale: 1.5, rotX: -0.08, rotY: -0.26, rotZ: 0.018 }

export const WIDE: Layout = {
  id: 'wide',
  W: 1920,
  H: 1080,
  screen: { cx: 960, cy: 440, w: 900, h: 506, r: 30, step: 650 },
  label: { y: 800, size: 46, under: 846 },
  ask: { y1: 372, y2: 492, size: 104, lineY: 652, x0: 610, x1: 1310 },
  tablet: { left: 150, top: 190, width: 620, mark: 64, turn: 9 },
  chip: { left: 170, bottom: 962, size: 32, pad: 28, face: 56, gap: 18, wrap: 560 },
  desk: { left: 880, top: 236, width: 920, height: 430, tapX: 1615, tapY: 542 },
  ticket: { cx: 1400, cy: 806, w: 620, h: 172, r: 30 },
  route: { from: [1016, 724], to: [876, 542] },
  end: { markY: 372, mark: 150, border: 10, wordSize: 128, tagY1: 590, tagY2: 700, tagSize: 96, pillY: 868, pillW: 290, pillH: 78 },
  halo: { fill: [1300, 520, 1050], close: [960, 522, 1150] },
  paper: {
    // The opening: very close on the account-number boxes, the sheet lying away from us.
    close1: [{ scale: 2.45, rotX: -0.52, rotY: 0.2, rotZ: 0.1, wave: 0.1 }, 330, 480, 960, 560],
    close2: [{ scale: 2.62, rotX: -0.5, rotY: 0.14, rotZ: 0.085, wave: 0.1 }, 352, 480, 960, 560],
    // Behind the three screens: lying low and dim, like a sheet left on the counter.
    low: [{ scale: 0.95, rotX: -1.0, rotZ: 0.05, opacity: 0.3, wave: 0.3 }, 512, 40, 960, 930],
    // The turn: forward again, so we see the ink come off.
    fore: [{ scale: 1.55, rotX: -0.36, rotY: -0.05, rotZ: -0.03, wave: 0.12 }, 300, 478, 960, 640],
    // Under the question: flat and faint.
    under: [{ scale: 1.25, rotX: -1.02, rotZ: -0.02, opacity: 0.2, wave: 0.3 }, 512, 724, 960, 900],
    // The conversation: each answer's place on the form comes to the same spot, to the right of the tablet.
    name: [HELD, 380, 362, 1300, 470],
    account: [HELD, 352, 475, 1300, 490],
    story: [{ ...HELD, scale: 1.4 }, 470, 800, 1310, 540],
    whole: [{ scale: 0.99, rotX: -0.04, rotY: -0.15, rotZ: 0.01 }, 512, 724, 1330, 545],
    sign: [{ ...HELD, scale: 1.55 }, 330, 1250, 1290, 560],
    // Behind the counter: the finished form on the left; then away.
    sent: [{ scale: 0.86, rotX: -0.05, rotY: 0.28, rotZ: -0.03 }, 512, 724, 440, 545],
    away: [{ scale: 0.5, rotX: -0.3, rotY: 0.5, rotZ: -0.1, opacity: 0 }, 512, 724, 300, 420],
  },
}

// On a phone the sheet is held nearly square to us, leaning back a little, below the tablet.
const HELD_TALL: Hold = { scale: 0.84, rotX: -0.16, rotY: -0.07, rotZ: 0.012 }

export const TALL: Layout = {
  id: 'tall',
  W: 1080,
  H: 1920,
  screen: { cx: 540, cy: 740, w: 960, h: 540, r: 30, step: 560 },
  label: { y: 1120, size: 52, under: 1172 },
  ask: { y1: 700, y2: 826, size: 100, lineY: 1010, x0: 170, x1: 910 },
  tablet: { left: 230, top: 130, width: 620, mark: 64, turn: 0 },
  chip: { left: 90, bottom: 800, size: 32, pad: 28, face: 56, gap: 18, wrap: 760 },
  desk: { left: 80, top: 1040, width: 920, height: 430, tapX: 815, tapY: 1346 },
  ticket: { cx: 540, cy: 1650, w: 620, h: 172, r: 30 },
  route: { from: [512, 1440], to: [540, 1036] },
  end: { markY: 720, mark: 150, border: 10, wordSize: 128, tagY1: 950, tagY2: 1062, tagSize: 96, pillY: 1240, pillW: 290, pillH: 78 },
  halo: { fill: [540, 1300, 1150], close: [540, 900, 1150] },
  paper: {
    close1: [{ scale: 1.38, rotX: -0.52, rotY: 0.2, rotZ: 0.1, wave: 0.1 }, 330, 480, 540, 900],
    close2: [{ scale: 1.47, rotX: -0.5, rotY: 0.14, rotZ: 0.085, wave: 0.1 }, 352, 480, 540, 900],
    low: [{ scale: 0.56, rotX: -1.0, rotZ: 0.05, opacity: 0.3, wave: 0.3 }, 512, 40, 540, 1560],
    fore: [{ scale: 0.9, rotX: -0.36, rotY: -0.05, rotZ: -0.03, wave: 0.12 }, 300, 478, 540, 1000],
    under: [{ scale: 0.72, rotX: -1.02, rotZ: -0.02, opacity: 0.2, wave: 0.3 }, 512, 724, 540, 1560],
    name: [HELD_TALL, 512, 362, 540, 1240],
    account: [HELD_TALL, 512, 475, 540, 1260],
    story: [{ ...HELD_TALL, scale: 0.8 }, 512, 760, 540, 1480],
    whole: [{ scale: 0.6, rotX: -0.1, rotY: -0.05, rotZ: 0.008 }, 512, 724, 540, 1340],
    // The declaration is at the foot of the form: held low, so the sheet's head stays clear of the customer's words.
    sign: [{ ...HELD_TALL, scale: 0.7 }, 512, 1250, 540, 1760],
    sent: [{ scale: 0.5, rotX: -0.1, rotY: 0.12, rotZ: -0.03 }, 512, 724, 540, 560],
    away: [{ scale: 0.4, rotX: -0.3, rotY: 0.4, rotZ: -0.1, opacity: 0 }, 512, 724, 540, 300],
  },
}

/** The middle of Assisa's mark on the tablet (what the light circles while she speaks). */
export const markOf = (L: Layout) => ({ x: L.tablet.left + 84, y: L.tablet.top + 84 })
