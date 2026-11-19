// The film's sound, on the same clock as the picture: a quiet bed of music well under the voices,
// the narrator's and Assisa's recorded lines, and a few soft sounds for the moves that matter. A file
// that isn't on this computer is left out, so the film always renders. (The clips' own sound is not
// used: it was made with the pictures and nobody has listened to it.)
import { Audio, getStaticFiles, interpolate, Sequence, staticFile } from 'remotion'
import { CUES, FPS, LINES, MUSIC, T, VOICE } from './clock'

const hold = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const
/** How loud the music is, against the voices at 1. */
const MUSIC_LEVEL = 0.4
const EFFECTS = 0.45

export default function Mix({ t }: { t: number }) {
  const files = getStaticFiles()
  const here = (name: string) => files.some((f) => f.name === name)
  // The bar where the whole band comes back lands on the moment Mama Kehinde walks up to Assisa.
  const startFrom = Math.max(0, Math.round((MUSIC.liftAt - T.lift) * FPS))
  const level = interpolate(t, [0, 0.6, T.lift - 0.3, T.lift + 0.4], [0, 0.4, 0.44, 0.52], hold)
  const duck = LINES.reduce((low, l) => Math.min(low, interpolate(t, [l.from - 0.18, l.from, l.to, l.to + 0.4], [1, 0.3, 0.3, 1], hold)), 1)
  // A breath before the two big moments: Assisa, and her mark.
  const breath = Math.min(interpolate(t, [T.lift - 0.5, T.lift - 0.36, T.lift - 0.06, T.lift], [1, 0.4, 0.4, 1], hold), interpolate(t, [T.h14.from - 0.5, T.h14.from - 0.36, T.h14.from - 0.05, T.h14.from], [1, 0.45, 0.45, 1], hold))
  const out = interpolate(t, [T.end - 1.4, T.end - 0.1], [1, 0], hold)
  return (
    <>
      {here(MUSIC.file) && <Audio src={staticFile(MUSIC.file)} startFrom={startFrom} volume={MUSIC_LEVEL * level * duck * breath * out} />}
      {LINES.map((l) => {
        const file = `audio/voice-${l.id}.wav`
        if (!here(file)) return null
        return (
          <Sequence key={l.id} from={Math.round(l.from * FPS)} layout="none">
            <Audio src={staticFile(file)} volume={VOICE[l.id]?.gain ?? 1} />
          </Sequence>
        )
      })}
      {CUES.map((c, i) => {
        if (!here(c.file)) return null
        const frames = c.len ? Math.round(c.len * FPS) : FPS * 3
        return (
          <Sequence key={i} from={Math.round(c.at * FPS)} durationInFrames={frames} layout="none">
            <Audio src={staticFile(c.file)} volume={(f) => c.gain * EFFECTS * (c.len ? Math.min(1, Math.max(0, (frames - f) / 5)) : 1)} />
          </Sequence>
        )
      })}
    </>
  )
}
