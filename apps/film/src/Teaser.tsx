// The 15-second teaser: for social media, and the website's hero. Three quick real-branch shots, the
// calm hand that stops the pen, then the paper fills itself as Assisa asks for the name.
import type { ReactNode } from 'react'
import { AbsoluteFill, interpolate, Sequence, useCurrentFrame, useVideoConfig } from 'remotion'
import Caption from './parts/Caption'
import Footage from './parts/Footage'
import { ANSWERS, EMPTY_FORM, type FormState } from './parts/formCanvas'
import { KioskTablet, SoundWaves } from './parts/Kiosk'
import PaperSheet from './parts/PaperSheet'
import Sound from './parts/Sound'
import { Brand, Seal } from './parts/Screens'
import { pose, poseAt, shapeOf, span, sway, toPixels, written } from './parts/stage'
import { C } from './theme'
import { TEASER as T } from './timeline'

const NAME_INK = [T.fill.from + 40, T.fill.from + 80] as const
const ACCOUNT_INK = [T.fill.from + 82, T.fill.from + 130] as const

function TeaserWorld() {
  const frame = useCurrentFrame()
  const { fps, width, height } = useVideoConfig()
  const t = frame / fps
  const wide = shapeOf(width, height) === 'wide'
  const tall = shapeOf(width, height) === 'tall'
  const px = toPixels(width, height)
  const home = wide ? pose({ x: 1.0, y: 0.16, scale: 0.86, rotY: -0.24 }) : tall ? pose({ x: 0, y: 0.72, scale: 0.6, rotY: -0.1 }) : pose({ x: 0.55, y: 0.05, scale: 0.78, rotY: -0.2 })
  const centre = pose({ x: 0, y: tall ? 0.35 : 0.08, scale: tall ? 0.66 : 0.8, wave: 0.2 })
  const p = sway(
    poseAt(frame, [
      [T.lift.from, pose({ ...home, y: -3.4, rotX: -1.15, wave: 0.2, opacity: 0 })],
      [T.lift.from + 8, pose({ ...home, y: -2.2, rotX: -0.9, wave: 0.4, opacity: 1 })],
      [T.lift.to + 6, home],
      [T.fill.to, home],
      [T.fill.to + 16, centre],
      [T.brand.from + 30, centre],
      [T.brand.from + 44, { ...centre, opacity: 0 }],
    ]),
    t,
  )
  const form: FormState = {
    ...EMPTY_FORM,
    name: written(ANSWERS.name, span(frame, ...NAME_INK)),
    account: written(ANSWERS.account, span(frame, ...ACCOUNT_INK)),
    active: frame >= NAME_INK[0] - 8 && frame < NAME_INK[1] ? 'name' : frame >= ACCOUNT_INK[0] && frame < ACCOUNT_INK[1] ? 'account' : undefined,
    confirmed: span(frame, T.fill.to, T.fill.to + 12),
  }
  const tablet = interpolate(frame, [T.lift.to - 4, T.lift.to + 10, T.fill.to - 6, T.fill.to + 8], [0, 1, 1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' })
  const tabletAt = wide ? { left: 130, top: height / 2 - 250 } : tall ? { left: (width - 520) / 2, top: height - 600 } : { left: 60, top: height / 2 - 230 }
  const talking = frame >= T.fill.from && frame < T.fill.from + 34
  const waves = interpolate(frame, [NAME_INK[0] - 10, NAME_INK[0], ACCOUNT_INK[1] - 4, ACCOUNT_INK[1] + 6], [0, 1, 1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' })
  const from = tall ? { x: width / 2, y: tabletAt.top } : { x: tabletAt.left + 520, y: tabletAt.top + 170 }
  const to = px.at(p.x - (tall ? 0 : 0.75) * p.scale, p.y + (tall ? -1.5 : 0.4) * p.scale)
  return (
    <AbsoluteFill style={{ backgroundColor: C.void }}>
      <AbsoluteFill style={{ background: 'radial-gradient(ellipse at 58% 46%, rgba(228,242,34,0.2) 0%, rgba(228,242,34,0.06) 32%, rgba(8,9,10,0) 62%)' }} />
      <AbsoluteFill>
        <PaperSheet form={form} pose={p} />
      </AbsoluteFill>
      <AbsoluteFill style={{ opacity: tablet, transform: `translateY(${(1 - tablet) * 40}px) scale(${wide || tall ? 1 : 0.8})`, transformOrigin: 'left center' }}>
        <KioskTablet line="May I know your name, please?" talking={talking} style={tabletAt} />
      </AbsoluteFill>
      <SoundWaves x1={from.x} y1={from.y} x2={to.x} y2={to.y} on={waves} />
      <Sequence from={T.fill.to + 4} durationInFrames={T.brand.from + 30 - T.fill.to - 4}>
        <Caption kind="title" text="Say it. Don’t write it." duration={T.brand.from + 30 - T.fill.to - 4} />
      </Sequence>
      <Sequence from={T.fill.to + 20} durationInFrames={T.brand.from + 34 - T.fill.to - 20}>
        <Seal style={{ left: px.at(centre.x + 0.62 * centre.scale, 0).x, top: px.at(0, centre.y - 1.02 * centre.scale).y }} />
      </Sequence>
      <Sequence from={T.brand.from + 34}><Brand /></Sequence>
    </AbsoluteFill>
  )
}

export default function Teaser() {
  return (
    <AbsoluteFill style={{ backgroundColor: C.void }}>
      <Sequence from={T.hover.from} durationInFrames={T.hover.to - T.hover.from}>
        <Footage shot={1} />
        <Caption kind="said" text="Which box?" duration={T.hover.to - T.hover.from} />
      </Sequence>
      <Sequence from={T.borrow.from} durationInFrames={T.borrow.to - T.borrow.from}>
        <Footage shot={2} />
        <Caption kind="said" text="Abeg, borrow me your biro." duration={T.borrow.to - T.borrow.from} />
      </Sequence>
      <Sequence from={T.scratch.from} durationInFrames={T.scratch.to - T.scratch.from}>
        <Footage shot={4} />
      </Sequence>
      <Sequence from={T.spark.from} durationInFrames={T.spark.to - T.spark.from}>
        <Footage shot={6} />
        <Sequence from={10}><Caption kind="title" text="Just say it." duration={T.spark.to - T.spark.from - 10} /></Sequence>
      </Sequence>
      <Sequence from={T.lift.from}>
        <Sequence from={-T.lift.from}>
          <TeaserWorld />
        </Sequence>
      </Sequence>
      <Sequence from={T.lift.from} durationInFrames={16}>
        <Fade>
          <Footage shot={7} />
        </Fade>
      </Sequence>
      <Sound lift={T.lift.from} quiet={[[T.spark.from + 8, T.lift.from]]} voice={[{ file: 'audio/voice-name.wav', at: T.fill.from + 2, frames: 56 }]} />
    </AbsoluteFill>
  )
}

function Fade({ children }: { children: ReactNode }) {
  const frame = useCurrentFrame()
  return <AbsoluteFill style={{ opacity: interpolate(frame, [0, 16], [1, 0], { extrapolateRight: 'clamp' }) }}>{children}</AbsoluteFill>
}
