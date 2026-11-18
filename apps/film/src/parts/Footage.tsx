// The real branch: footage of real hands and real paper (footage.ts says which clip each shot uses).
// A shot whose clip isn't in public/footage shows a card saying what goes there, so the cut can
// always be timed, reviewed and rendered.
import { AbsoluteFill, getStaticFiles, interpolate, OffthreadVideo, staticFile, useCurrentFrame, useVideoConfig } from 'remotion'
import { FOOTAGE, type ShotNo } from '../footage'
import { C, MONO, SANS } from '../theme'

/** What each shot is, for the placeholder (the shot list). */
const SHOTS: Record<ShotNo, string> = {
  1: 'A pen hovers over the account-number boxes, unsure',
  2: 'A hand reaches over and borrows a pen',
  3: 'A hand slides the blank form across to staff',
  4: 'A pen crosses out a box, hard',
  5: 'Hands in a queue, each holding a form',
  6: 'A calm hand rests on the writing hand; the pen lifts away',
  7: 'The form is lifted straight up off the counter',
  8: 'Hands tapping a tablet on the counter',
}

/** Is this file in the public folder? */
const here = (name: string) => getStaticFiles().some((f) => f.name === name)

export default function Footage({ shot }: { shot: ShotNo }) {
  const frame = useCurrentFrame()
  const { fps, width, height } = useVideoConfig()
  const entry = FOOTAGE[shot]
  const clip = entry && (height > width && entry.tall ? entry.tall : entry.wide)
  // A slow push-in on every shot: the montage never sits still.
  const zoom = interpolate(frame, [0, 60], [1.03, 1.09], { extrapolateRight: 'clamp' })
  if (clip && here(`footage/${clip.file}`)) {
    return (
      <AbsoluteFill style={{ backgroundColor: C.void, overflow: 'hidden' }}>
        <OffthreadVideo
          src={staticFile(`footage/${clip.file}`)}
          startFrom={Math.round(clip.from * fps)}
          muted
          style={{ width: '100%', height: '100%', objectFit: 'cover', objectPosition: clip.at ?? '50% 50%', transform: `scale(${zoom})`, filter: 'saturate(0.9) contrast(1.08) brightness(1.06)' }}
        />
        {/* The real world is a little heavy: a soft vignette, and room at the bottom for the caption. */}
        <AbsoluteFill style={{ background: 'radial-gradient(ellipse at center, rgba(0,0,0,0) 50%, rgba(0,0,0,0.5) 100%)' }} />
        <AbsoluteFill style={{ background: 'linear-gradient(to top, rgba(0,0,0,0.55) 0%, rgba(0,0,0,0) 34%)' }} />
      </AbsoluteFill>
    )
  }
  return (
    <AbsoluteFill
      style={{
        background: 'linear-gradient(160deg, #4a3423 0%, #2e2118 55%, #1b130d 100%)',
        alignItems: 'center',
        justifyContent: 'center',
        fontFamily: SANS,
      }}
    >
      {/* The grain of a wooden counter, so the placeholder sits in the cut's colour. */}
      <AbsoluteFill style={{ opacity: 0.18, background: 'repeating-linear-gradient(8deg, rgba(255,220,180,0.08) 0 2px, transparent 2px 9px)' }} />
      <div style={{ textAlign: 'center', transform: `scale(${zoom})`, maxWidth: '78%' }}>
        <div style={{ fontFamily: MONO, fontSize: 30, letterSpacing: 4, color: 'rgba(255, 236, 214, 0.55)' }}>SHOT {shot} · FOOTAGE GOES HERE</div>
        <div style={{ marginTop: 18, fontSize: 44, fontWeight: 600, color: 'rgba(255, 236, 214, 0.85)', lineHeight: 1.2 }}>{SHOTS[shot]}</div>
      </div>
    </AbsoluteFill>
  )
}
