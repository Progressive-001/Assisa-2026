// The 60-second explainer, for banks (script version 1 in
// docs/private/plans/Explainer_Film_and_Hero_Plan.md). Two worlds: the real branch (Emmanuel's footage
// of real hands, Footage.tsx), then Assisa's world, made here: the paper lifts off the counter and
// fills itself as she listens.
import { AbsoluteFill, interpolate, Sequence, useCurrentFrame, useVideoConfig } from 'remotion'
import Caption from './parts/Caption'
import Footage from './parts/Footage'
import { ANSWERS, type FormState } from './parts/formCanvas'
import { KioskTablet, SoundWaves } from './parts/Kiosk'
import PaperSheet from './parts/PaperSheet'
import Sound from './parts/Sound'
import { BankSide, Brand, ReadBack, Seal, Ticket } from './parts/Screens'
import { pose, poseAt, shapeOf, span, sway, toPixels, written } from './parts/stage'
import { C } from './theme'
import { EXPLAINER as E } from './timeline'

/** Frames from the start of the film (the beats are in timeline.ts; these are moments inside them). */
const AT = {
  askName: E.name.from + 6,
  sayName: E.name.from + 70,
  nameInk: [E.name.from + 80, E.name.from + 135] as const,
  askAccount: E.name.from + 150,
  sayAccount: E.name.from + 175,
  accountInk: [E.name.from + 185, E.name.from + 255] as const,
  askStory: E.story.from + 2,
  sayStory: E.story.from + 36,
  storyInk: [E.story.from + 46, E.story.from + 150] as const,
  amountInk: [E.story.from + 150, E.story.from + 172] as const,
  tickWhat: [E.story.from + 172, E.story.from + 190] as const,
  tickWant: [E.story.from + 194, E.story.from + 212] as const,
  confirmPidgin: E.story.from + 168,
  tapYes: E.readback.from + 150,
  approve: E.bank.from + 190,
  ticket: E.bank.from + 250,
}

/** Customer's own words, as the form keeps them (she speaks Pidgin here). */
const STORY = 'I send fifty thousand naira to my brother yesterday for the mobile app, e no reach am.'

function formAt(frame: number): FormState {
  const active: FormState['active'] =
    frame >= AT.nameInk[0] - 10 && frame < AT.nameInk[1] ? 'name'
    : frame >= AT.accountInk[0] - 10 && frame < AT.accountInk[1] ? 'account'
    : frame >= AT.storyInk[0] - 10 && frame < AT.storyInk[1] ? 'story'
    : frame >= AT.amountInk[0] && frame < AT.amountInk[1] ? 'amount'
    : frame >= AT.tickWhat[0] && frame < AT.tickWhat[1] ? 'complaint'
    : frame >= AT.tickWant[0] && frame < AT.tickWant[1] ? 'resolution'
    : undefined
  return {
    name: written(ANSWERS.name, span(frame, ...AT.nameInk)),
    account: written(ANSWERS.account, span(frame, ...AT.accountInk)),
    story: written(STORY, span(frame, ...AT.storyInk)),
    amount: written(ANSWERS.amount, span(frame, ...AT.amountInk)),
    transferTick: span(frame, ...AT.tickWhat),
    refundTick: span(frame, ...AT.tickWant),
    active,
    confirmed: span(frame, AT.tapYes + 4, AT.tapYes + 20),
  }
}

/** Assisa's world: the stage, the paper, the kiosk, the waves, and the screens on top. */
function AssisaWorld() {
  const frame = useCurrentFrame()
  const { fps, width, height } = useVideoConfig()
  const t = frame / fps
  const shape = shapeOf(width, height)
  const wide = shape === 'wide'
  const px = toPixels(width, height)

  // Where the paper rests while she fills it, and where it steps aside for the screens.
  const home = wide ? pose({ x: 1.05, y: 0.16, scale: 0.86, rotY: -0.26 }) : pose({ x: 0, y: 0.72, scale: 0.6, rotY: -0.12 })
  const aside = wide ? pose({ x: -1.55, y: 0.05, scale: 0.7, rotY: 0.38, wave: 0.8 }) : pose({ x: 0, y: 1.05, scale: 0.42, rotY: 0.2, wave: 0.8 })
  const back = { ...aside, opacity: 0.22, wave: 0.6 }
  const centre = pose({ x: 0, y: wide ? 0.2 : 0.35, scale: wide ? 0.84 : 0.66, wave: 0.18 })
  const p = poseAt(frame, [
    [E.lift.from, pose({ ...home, y: -3.4, rotX: -1.15, wave: 0.2, opacity: 0 })],
    [E.lift.from + 12, pose({ ...home, y: -2.2, rotX: -0.9, wave: 0.4, opacity: 1 })],
    [E.lift.to, home],
    [E.readback.from, home],
    [E.readback.from + 24, aside],
    [E.bank.from, aside],
    [E.bank.from + 20, back],
    [E.settle.from, back],
    [E.settle.from + 30, centre],
    [E.brand.from, centre],
    [E.brand.from + 14, { ...centre, scale: centre.scale * 0.9, opacity: 0 }],
  ])
  const paper = sway(p, t, frame < E.settle.from ? 1 : 0.35)
  // The seal lands on the finished form's bottom-right corner (clear of its title).
  const sealAt = px.at(centre.x + 0.62 * centre.scale, centre.y - 1.02 * centre.scale)

  // The kiosk: in while she asks and listens; gone for the screens.
  const tablet = interpolate(frame, [E.lift.to - 6, E.lift.to + 14, E.readback.from, E.readback.from + 14], [0, 1, 1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' })
  const tabletAt = wide ? { left: 130, top: height / 2 - 250 } : { left: (width - 520) / 2, top: height - 600 }
  const line =
    frame < AT.askAccount ? 'May I know your name, please?'
    : frame < AT.askStory ? 'Thank you, Kehinde. And your account number?'
    : frame < AT.confirmPidgin ? 'Wetin happen?'
    : 'No wahala. Make I confirm…'
  const talking = (frame >= AT.askName && frame < AT.askName + 50) || (frame >= AT.askAccount && frame < AT.askAccount + 40) || (frame >= AT.askStory && frame < AT.askStory + 25) || (frame >= AT.confirmPidgin && frame < AT.confirmPidgin + 55)

  // The customer speaking: lime waves from the kiosk to the paper.
  const listening = (a: number, b: number) => interpolate(frame, [a - 6, a + 4, b - 4, b + 6], [0, 1, 1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' })
  const waves = Math.max(listening(AT.sayName, AT.nameInk[1]), listening(AT.sayAccount, AT.accountInk[1]), listening(AT.sayStory, AT.storyInk[1]))
  const from = wide ? { x: tabletAt.left + 520, y: tabletAt.top + 170 } : { x: width / 2, y: tabletAt.top }
  const to = px.at(paper.x - (wide ? 0.75 : 0) * paper.scale, paper.y + (wide ? 0.4 : -1.5) * paper.scale)

  return (
    <AbsoluteFill style={{ backgroundColor: C.void }}>
      {/* The soft lime glow of Assisa's world, and the paper's shadow on the floor below it. */}
      <AbsoluteFill style={{ background: `radial-gradient(ellipse at ${wide ? '62%' : '50%'} ${wide ? '48%' : '34%'}, rgba(228,242,34,0.2) 0%, rgba(228,242,34,0.06) 32%, rgba(8,9,10,0) 62%)` }} />
      <AbsoluteFill style={{ background: `radial-gradient(ellipse 22% 3% at ${px.at(paper.x, 0).x}px ${px.at(0, paper.y - 1.62 * paper.scale).y + 40}px, rgba(0,0,0,${0.55 * paper.opacity}) 0%, rgba(0,0,0,0) 100%)` }} />
      <AbsoluteFill>
        <PaperSheet form={formAt(frame)} pose={paper} />
      </AbsoluteFill>
      <AbsoluteFill style={{ opacity: tablet, transform: `translateY(${(1 - tablet) * 40}px)` }}>
        <KioskTablet line={line} talking={talking} style={tabletAt} />
      </AbsoluteFill>
      <SoundWaves x1={from.x} y1={from.y} x2={to.x} y2={to.y} on={waves} />

      {/* What the customer says, as captions (no actors' voices). */}
      <Sequence from={AT.sayName} durationInFrames={70}><Caption kind="said" text="Kehinde Ogundeyi." duration={70} /></Sequence>
      <Sequence from={AT.sayAccount} durationInFrames={80}><Caption kind="said" text="Zero one two three, four five six, seven eight nine." duration={80} /></Sequence>
      <Sequence from={AT.sayStory} durationInFrames={120}><Caption kind="said" text="I send fifty thousand naira, e no reach my brother." duration={120} /></Sequence>
      <Sequence from={AT.sayStory + 124} durationInFrames={E.story.to - AT.sayStory - 124}><Caption text="English or Pidgin. She listens, and fills the bank’s own form." duration={E.story.to - AT.sayStory - 124} /></Sequence>

      {/* The read-back: the customer confirms first. */}
      <Sequence from={E.readback.from + 10} durationInFrames={E.readback.to - E.readback.from - 10}>
        <ReadBack tapAt={AT.tapYes - E.readback.from - 10} style={wide ? { right: 150, top: height / 2 - 330 } : { left: (width - 760) / 2, top: height / 2 - 160 }} />
      </Sequence>
      <Sequence from={AT.tapYes + 6} durationInFrames={E.readback.to - AT.tapYes - 6}><Caption text="The customer confirms first. She never asks for a PIN." duration={E.readback.to - AT.tapYes - 6} /></Sequence>

      {/* Behind the counter. */}
      <Sequence from={E.bank.from + 10} durationInFrames={AT.ticket - E.bank.from - 4}>
        <BankSide approveAt={AT.approve - E.bank.from - 10} style={{ left: (width - 1000) / 2, top: wide ? 150 : height / 2 - 420 }} />
      </Sequence>
      <Sequence from={AT.ticket} durationInFrames={E.bank.to - AT.ticket}>
        <Ticket style={{ left: width / 2 - 300, top: wide ? height / 2 - 120 : height / 2 - 140 }} />
      </Sequence>
      <Sequence from={E.bank.from + 30} durationInFrames={E.bank.to - E.bank.from - 30}><Caption text="Your staff get it checked and ready. They decide." duration={E.bank.to - E.bank.from - 30} /></Sequence>

      {/* The close. */}
      <Sequence from={E.settle.from + 30} durationInFrames={E.settle.to - E.settle.from - 30}>
        <Caption kind="title" at={wide ? 'bottom' : 'bottom'} text="Say it. Don’t write it." duration={E.settle.to - E.settle.from - 30} />
      </Sequence>
      <Sequence from={E.settle.from + 44} durationInFrames={E.brand.from + 8 - E.settle.from - 44}>
        <Seal style={{ left: sealAt.x, top: sealAt.y }} />
      </Sequence>
      <Sequence from={E.brand.from + 6}><Brand /></Sequence>
    </AbsoluteFill>
  )
}

export default function Explainer() {
  return (
    <AbsoluteFill style={{ backgroundColor: C.void }}>
      {/* The real branch: the everyday struggle, one quick shot after another. */}
      <Sequence from={E.hover.from} durationInFrames={E.hover.to - E.hover.from}>
        <Footage shot={1} />
        <Caption kind="said" text="Which box?" duration={E.hover.to - E.hover.from} />
      </Sequence>
      <Sequence from={E.borrow.from} durationInFrames={E.borrow.to - E.borrow.from}>
        <Footage shot={2} />
        <Caption kind="said" text="Abeg, borrow me your biro." duration={E.borrow.to - E.borrow.from} />
      </Sequence>
      <Sequence from={E.help.from} durationInFrames={E.help.to - E.help.from}>
        <Footage shot={3} />
        <Caption kind="said" text="Please, help me fill this one." duration={E.help.to - E.help.from} />
      </Sequence>
      <Sequence from={E.scratch.from} durationInFrames={E.scratch.to - E.scratch.from}>
        <Footage shot={4} />
      </Sequence>
      <Sequence from={E.queue.from} durationInFrames={E.queue.to - E.queue.from}>
        <Footage shot={5} />
        <Caption text="Every day. In every branch." duration={E.queue.to - E.queue.from} />
      </Sequence>
      <Sequence from={E.spark.from} durationInFrames={E.spark.to - E.spark.from}>
        <Footage shot={6} />
        <Sequence from={20}><Caption kind="title" text="What if they could just say it?" duration={E.spark.to - E.spark.from - 20} /></Sequence>
      </Sequence>

      {/* The turning point and Assisa's world (the form lifts off the real counter). */}
      <Sequence from={E.lift.from}>
        <AssisaWorldFrom offset={E.lift.from} />
      </Sequence>
      <Sequence from={E.lift.from} durationInFrames={24}>
        <LiftOff />
      </Sequence>

      {/* The music, and Assisa's own voice on her lines. */}
      <Sound
        lift={E.lift.from}
        quiet={[[E.spark.from + 12, E.lift.from]]}
        voice={[
          { file: 'audio/voice-name.wav', at: AT.askName, frames: 56 },
          { file: 'audio/voice-account.wav', at: AT.askAccount, frames: 78 },
          { file: 'audio/voice-wetin.wav', at: AT.askStory, frames: 30 },
          { file: 'audio/voice-confirm.wav', at: AT.confirmPidgin, frames: 60 },
          { file: 'audio/voice-correct.wav', at: E.readback.from + 70, frames: 40 },
        ]}
      />
    </AbsoluteFill>
  )
}

/** Assisa's world reads the film's own frame numbers (its moments are written that way). */
function AssisaWorldFrom({ offset }: { offset: number }) {
  return (
    <Sequence from={-offset}>
      <AssisaWorld />
    </Sequence>
  )
}

/** Shot 7 (the form lifted off the counter), fading into Assisa's world. */
function LiftOff() {
  const frame = useCurrentFrame()
  return (
    <AbsoluteFill style={{ opacity: interpolate(frame, [0, 24], [1, 0], { extrapolateRight: 'clamp' }) }}>
      <Footage shot={7} />
    </AbsoluteFill>
  )
}
