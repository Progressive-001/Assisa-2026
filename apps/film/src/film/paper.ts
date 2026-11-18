// The paper through the film: where the sheet is at every moment (its pose), what is written on it,
// and where any point of the form lands on the stage, so the light can write on a sheet that is
// turning in 3D and stay glued to it.
import { Easing, interpolate } from 'remotion'
import * as THREE from 'three'
import { FORM_H, FORM_W, SPOT, type FormState } from '../parts/formCanvas'
import type { PaperPose } from '../parts/PaperSheet'
import { T, WORDS } from './clock'
import type { Aim, Layout } from './layout'
import { clamp, E, tw, type Pt } from './light'

// The sheet and the camera, as PaperSheet has them.
const SHEET_W = 2.1
const SHEET_H = 2.97
const CAMERA = 6.4
const focal = (L: Layout) => L.H / 2 / Math.tan((16 * Math.PI) / 180)

const turned = (p: Pick<PaperPose, 'scale' | 'rotX' | 'rotY' | 'rotZ'>, u: number, v: number) =>
  new THREE.Vector3((u / FORM_W - 0.5) * SHEET_W, (0.5 - v / FORM_H) * SHEET_H, 0).multiplyScalar(p.scale).applyEuler(new THREE.Euler(p.rotX, p.rotY, p.rotZ))

/** Where the form's point (u, v) is on the stage, for a sheet in this pose. */
function project(L: Layout, p: PaperPose, u: number, v: number): Pt {
  const at = turned(p, u, v)
  const k = focal(L) / (CAMERA - at.z)
  return [L.W / 2 + (p.x + at.x) * k, L.H / 2 - (p.y + at.y) * k]
}

/** The pose that puts the form's point (u, v) at the stage's point (x, y). */
function pose(L: Layout, [hold, u, v, x, y]: Aim): PaperPose {
  const p = { scale: hold.scale, rotX: hold.rotX ?? 0, rotY: hold.rotY ?? 0, rotZ: hold.rotZ ?? 0 }
  const at = turned(p, u, v)
  const d = (CAMERA - at.z) / focal(L)
  return { ...p, x: (x - L.W / 2) * d - at.x, y: -(y - L.H / 2) * d - at.y, wave: hold.wave ?? 0.18, opacity: hold.opacity ?? 1 }
}

/** The sheet's poses through the film, for this layout: [time, pose], in order. */
function keys(L: Layout): [number, PaperPose][] {
  const at = (name: keyof Layout['paper']) => pose(L, L.paper[name])
  const [s1] = T.screens
  return [
    [0, at('close1')],
    [T.scribble[1], at('close2')],
    [s1 + 0.25, at('low')],
    [T.out - 0.1, at('low')],
    [T.erase[0] - 0.02, at('fore')],
    [T.wipe[1], at('fore')],
    [T.wipe[1] + 0.5, at('under')],
    [T.lift - 0.3, at('under')],
    [T.lift + 0.5, at('name')],
    [T.sayName.write[1], at('name')],
    [T.askAccount.from + 0.9, at('account')],
    [T.sayAccount.write[1], at('account')],
    [T.askStory.from + 0.8, at('story')],
    [T.sayStory.write[1], at('story')],
    [T.scan[0], at('whole')],
    [T.scan[1], at('whole')],
    [T.correct.from + 0.7, at('sign')],
    [T.checked + 0.3, at('sign')],
    [T.route[0], at('sent')],
    [T.clear - 0.45, at('sent')],
    [T.clear + 0.05, at('away')],
  ]
}

const FIELDS = ['x', 'y', 'scale', 'rotX', 'rotY', 'rotZ', 'wave', 'opacity'] as const
const made = new Map<string, { paperAt: (t: number) => PaperPose; onPaper: (t: number, point: readonly [number, number]) => Pt }>()

/** The paper for this layout: its pose at `t`, and where a point of the form is on the stage at `t`. */
export function paperFor(L: Layout) {
  const ready = made.get(L.id)
  if (ready) return ready
  const list = keys(L)
  const times = list.map(([t]) => t)
  const paperAt = (t: number): PaperPose => {
    const p = {} as PaperPose
    for (const f of FIELDS) {
      p[f] = interpolate(
        t,
        times,
        list.map(([, k]) => k[f]),
        { easing: Easing.inOut(Easing.cubic), extrapolateLeft: 'clamp', extrapolateRight: 'clamp' },
      )
    }
    // A little life, so the sheet never hangs still.
    return { ...p, rotY: p.rotY + 0.022 * Math.sin(t * 0.7), rotX: p.rotX + 0.012 * Math.sin(t * 0.9 + 1), y: p.y + 0.012 * Math.sin(t * 1.1) }
  }
  const paper = { paperAt, onPaper: (t: number, [u, v]: readonly [number, number]): Pt => project(L, paperAt(t), u, v) }
  made.set(L.id, paper)
  return paper
}

/** The digit written in the wrong box, at the opening. */
export const STRAY_BOX = 5

const letters = (text: string, p: number) => text.slice(0, Math.round(clamp(p) * text.length))
const lin = (x: number) => x

/** What is written on the form at `t`. */
export function formAt(t: number): FormState {
  const said = WORDS.said
  if (t < T.lift - 0.4) {
    // The opening and the turn: three digits, one in the wrong box, a scribble; then the light takes it all back.
    const wiped = tw(t, T.wipe[0], T.wipe[1], lin)
    return {
      name: '',
      account: '012'.slice(0, 3 - Math.round(wiped * 3)),
      amount: '',
      story: '',
      transferTick: 0,
      refundTick: 0,
      confirmed: 0,
      stray: { box: STRAY_BOX, digit: '4', shown: t < T.erase[1] ? tw(t, T.stray[0], T.stray[1]) : 1 - tw(t, T.erase[1], T.wipe[0] + 0.08) },
      scribble: t < T.erase[0] ? tw(t, T.scribble[0], T.scribble[1], lin) : 1 - tw(t, T.erase[0], T.erase[1], E.io),
    }
  }
  const scan = tw(t, T.scan[0], T.scan[1], lin)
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
    name: letters(said.name, tw(t, T.sayName.write[0], T.sayName.write[1], lin)),
    account: said.account.slice(0, Math.floor(tw(t, T.sayAccount.write[0], T.sayAccount.write[1], lin) * 10 + 0.5)),
    amount: letters(WORDS.amount, tw(t, T.amount[0], T.amount[1], lin)),
    story: letters(said.story, tw(t, T.story[0], T.story[1], lin)),
    storyFull: said.story,
    transferTick: tw(t, T.tick[0], T.tick[1], lin),
    refundTick: 0,
    confirmed: 0,
    active,
    check: tw(t, T.sayYes.write[0], T.sayYes.write[1], lin),
  }
}

export { SPOT }
