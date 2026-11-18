// The film's sound: the music, and Assisa's own voice on her lines.
//
// - The music (public/audio, a licensed track: see public/audio/LICENCES.txt) comes in softly, drops
//   away for the turning point, lifts when the paper rises, sits under her voice whenever she
//   speaks, and fades out at the end.
// - Her lines are recorded once from the app's own voice service (scripts/record-voice.mjs) and
//   played at their moments. A line that isn't recorded yet is simply silent, so the film renders
//   either way.
import { Audio, getStaticFiles, interpolate, Sequence, staticFile, useCurrentFrame, useVideoConfig } from 'remotion'

/** The track in use. To try another, put it in public/audio and change this name. */
export const MUSIC = 'audio/mixkit-music-1084.mp3'

export type VoiceLine = { file: string; at: number; frames: number }

const here = (name: string) => getStaticFiles().some((f) => f.name === name)

/**
 * `voice`: her lines and when they start (frames). `quiet`: [from, to] windows where the music all
 * but stops (the turning point). `lift`: the frame the music comes up to full (the paper rises).
 */
export default function Sound({ voice, quiet, lift }: { voice: VoiceLine[]; quiet: [number, number][]; lift: number }) {
  const frame = useCurrentFrame()
  const { durationInFrames, fps } = useVideoConfig()
  const lines = voice.filter((v) => here(v.file))
  // The music's level: in over a second; softer in the real branch than in Assisa's world.
  const base = interpolate(frame, [0, fps, lift - 10, lift + 20], [0, 0.42, 0.42, 0.62], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' })
  // Down for the turning point…
  const hush = quiet.reduce((level, [from, to]) => Math.min(level, interpolate(frame, [from - 8, from, to, to + 12], [1, 0.12, 0.12, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' })), 1)
  // …under her voice whenever she speaks…
  const duck = lines.reduce((level, v) => Math.min(level, interpolate(frame, [v.at - 6, v.at, v.at + v.frames, v.at + v.frames + 10], [1, 0.38, 0.38, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' })), 1)
  // …and out at the end.
  const out = interpolate(frame, [durationInFrames - 2 * fps, durationInFrames - 4], [1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' })
  return (
    <>
      {here(MUSIC) && <Audio src={staticFile(MUSIC)} volume={base * hush * duck * out} />}
      {lines.map((v) => (
        <Sequence key={v.file} from={v.at} durationInFrames={v.frames + 30}>
          <Audio src={staticFile(v.file)} volume={1} />
        </Sequence>
      ))}
    </>
  )
}
