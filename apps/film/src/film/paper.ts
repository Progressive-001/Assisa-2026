// The paper through the film: where the sheet is at every moment (its pose), what is written on it,
// and where any point of the form lands on the stage, so the light can write on a sheet that is
// turning in 3D and stay glued to it.
import * as THREE from 'three'
import { FORM_H, FORM_W, SPOT, type FormState } from '../parts/formCanvas'
import type { PaperPose } from '../parts/PaperSheet'
import { poseAt } from '../parts/stage'
import { H, T, W, WORDS } from './clock'
import { clamp, E, tw, type Pt } from './light'

// The sheet and the camera, as PaperSheet has them.
const SHEET_W = 2.1
const SHEET_H = 2.97
const CAMERA = 6.4
const FOCAL = H / 2 / Math.tan((16 * Math.PI) / 180)

const turned = (p: Pick<PaperPose, 'scale' | 'rotX' | 'rotY' | 'rotZ'>, u: number, v: number) =>
  new THREE.Vector3((u / FORM_W - 0.5) * SHEET_W, (0.5 - v / FORM_H) * SHEET_H, 0).multiplyScalar(p.scale).applyEuler(new THREE.Euler(p.rotX, p.rotY, p.rotZ))

/** Where the form's point (u, v) is on the stage, for a sheet in this pose. */
export function project(p: PaperPose, u: number, v: number): Pt {
  const at = turned(p, u, v)
  const k = FOCAL / (CAMERA - at.z)
  return [W / 2 + (p.x + at.x) * k, H / 2 - (p.y + at.y) * k]
}

type Look = { scale: number; rotX?: number; rotY?: number; rotZ?: number; wave?: number; opacity?: number }

/** A pose that puts the form's point (u, v) at the stage's point (x, y). */
function aim(look: Look, u: number, v: number, x: number, y: number): PaperPose {
  const p = { scale: look.scale, rotX: look.rotX ?? 0, rotY: look.rotY ?? 0, rotZ: look.rotZ ?? 0 }
  const at = turned(p, u, v)
  const d = (CAMERA - at.z) / FOCAL
  return { ...p, x: (x - W / 2) * d - at.x, y: -(y - H / 2) * d - at.y, wave: look.wave ?? 0.18, opacity: look.opacity ?? 1 }
}

// How the sheet is held while Assisa and the customer talk: turned a little towards the tablet.
const HELD: Look = { scale: 1.5, rotX: -0.08, rotY: -0.26, rotZ: 0.018 }

const KEYS: [number, PaperPose][] = (() => {
  // The opening: very close on the account-number boxes, the sheet lying away from us.
  const close1 = aim({ scale: 2.45, rotX: -0.52, rotY: 0.2, rotZ: 0.1, wave: 0.1 }, 330, 480, 960, 560)
  const close2 = aim({ scale: 2.62, rotX: -0.5, rotY: 0.14, rotZ: 0.085, wave: 0.1 }, 352, 480, 960, 560)
  // Behind the three screens: lying low and dim, like a sheet left on the counter.
  const low = aim({ scale: 0.95, rotX: -1.0, rotZ: 0.05, opacity: 0.3, wave: 0.3 }, 512, 40, 960, 930)
  // The turn: forward again, so we see the ink come off.
  const fore = aim({ scale: 1.55, rotX: -0.36, rotY: -0.05, rotZ: -0.03, wave: 0.12 }, 300, 478, 960, 640)
  // Under the question: flat and faint.
  const under = aim({ scale: 1.25, rotX: -1.02, rotZ: -0.02, opacity: 0.2, wave: 0.3 }, 512, 724, 960, 900)
  // The conversation: each answer's place on the form comes to the same spot, to the right of the tablet.
  const name = aim(HELD, 380, 362, 1300, 470)
  const account = aim(HELD, 352, 475, 1300, 490)
  const story = aim({ ...HELD, scale: 1.4 }, 470, 800, 1310, 540)
  const whole = aim({ scale: 0.99, rotX: -0.04, rotY: -0.15, rotZ: 0.01 }, 512, 724, 1330, 545)
  const sign = aim({ ...HELD, scale: 1.55 }, 330, 1250, 1290, 560)
  // Behind the counter: the finished form, small, on the left; then away.
  const sent = aim({ scale: 0.86, rotX: -0.05, rotY: 0.28, rotZ: -0.03 }, 512, 724, 440, 545)
  const away = aim({ scale: 0.5, rotX: -0.3, rotY: 0.5, rotZ: -0.1, opacity: 0 }, 512, 724, 300, 420)
  const [s1] = T.screens
  return [
    [0, close1],
    [T.scribble[1], close2],
    [s1 + 0.25, low],
    [T.out - 0.1, low],
    [T.erase[0] - 0.02, fore],
    [T.wipe[1], fore],
    [T.wipe[1] + 0.5, under],
    [T.lift - 0.3, under],
    [T.lift + 0.5, name],
    [T.sayName.write[1], name],
    [T.askAccount.from + 0.9, account],
    [T.sayAccount.write[1], account],
    [T.askStory.from + 0.8, story],
    [T.sayStory.write[1], story],
    [T.scan[0], whole],
    [T.scan[1], whole],
    [T.correct.from + 0.7, sign],
    [T.checked + 0.3, sign],
    [T.route[0], sent],
    [T.clear - 0.45, sent],
    [T.clear + 0.05, away],
  ]
})()

/** The sheet's pose at `t` (seconds), with a little life so it never hangs still. */
export function paperAt(t: number): PaperPose {
  const p = poseAt(t, KEYS)
  return { ...p, rotY: p.rotY + 0.022 * Math.sin(t * 0.7), rotX: p.rotX + 0.012 * Math.sin(t * 0.9 + 1), y: p.y + 0.012 * Math.sin(t * 1.1) }
}

/** A point of the form, on the stage, at `t`. */
export const onPaper = (t: number, [u, v]: readonly [number, number]): Pt => project(paperAt(t), u, v)

/** The digit written in the wrong box, at the opening. */
export const STRAY_BOX = 5

const letters = (text: string, p: number) => text.slice(0, Math.round(clamp(p) * text.length))

/** What is written on the form at `t`. */
export function formAt(t: number): FormState {
  const said = WORDS.said
  if (t < T.lift - 0.4) {
    // The opening and the turn: three digits, one in the wrong box, a scribble; then the light takes it all back.
    const wiped = tw(t, T.wipe[0], T.wipe[1], (x) => x)
    return {
      name: '',
      account: '012'.slice(0, 3 - Math.round(wiped * 3)),
      amount: '',
      story: '',
      transferTick: 0,
      refundTick: 0,
      confirmed: 0,
      stray: { box: STRAY_BOX, digit: '4', shown: t < T.erase[1] ? tw(t, T.stray[0], T.stray[1]) : 1 - tw(t, T.erase[1], T.wipe[0] + 0.08) },
      scribble: t < T.erase[0] ? tw(t, T.scribble[0], T.scribble[1], (x) => x) : 1 - tw(t, T.erase[0], T.erase[1], E.io),
    }
  }
  const scan = tw(t, T.scan[0], T.scan[1], (x) => x)
  const active: FormState['active'] =
    t >= T.scan[0] && t <= T.scan[1]
      ? (['name', 'account', 'complaint', 'amount', 'story'] as const)[Math.min(4, Math.floor(scan * 5))]
      : t > T.askName.from + 0.9 && t < T.sayName.write[1]
        ? 'name'
        : t > T.askAccount.from + 1.9 && t < T.sayAccount.write[1]
          ? 'account'
          : t > T.sayStory.run[0] && t < T.tick[1]
            ? 'complaint'
            : t >= T.tick[1] && t < T.amount[1] + 0.1
              ? 'amount'
              : t >= T.amount[1] + 0.1 && t < T.story[1]
                ? 'story'
                : undefined
  return {
    name: letters(said.name, tw(t, T.sayName.write[0], T.sayName.write[1], (x) => x)),
    account: said.account.slice(0, Math.floor(tw(t, T.sayAccount.write[0], T.sayAccount.write[1], (x) => x) * 10 + 0.5)),
    amount: letters(WORDS.amount, tw(t, T.amount[0], T.amount[1], (x) => x)),
    story: letters(said.story, tw(t, T.story[0], T.story[1], (x) => x)),
    storyFull: said.story,
    transferTick: tw(t, T.tick[0], T.tick[1], (x) => x),
    refundTick: 0,
    confirmed: 0,
    active,
    check: tw(t, T.sayYes.write[0], T.sayYes.write[1], (x) => x),
  }
}

export { SPOT }
