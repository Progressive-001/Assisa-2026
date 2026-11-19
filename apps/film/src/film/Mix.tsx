// The film's sound, on the same clock as the picture: the music (well under her voice, a breath
// before each big hit), her recorded lines, and a sound for every visible move (clock.ts lists
// them). A cut that leaves a moment out leaves its sound out too. A file that isn't on this
// computer is simply left out, so the film always renders.
import { Audio, getStaticFiles, interpolate, Sequence, staticFile, useCurrentFrame } from 'remotion'
import { CUES, FPS, LINES, MUSIC, T, VOICE } from './clock'
import { tw } from './light'
import { useFilm, useT } from './setup'

const hold = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const
/** How loud the music is, against the voices at 1: a quiet bed under the story. */
const MUSIC_LEVEL = 0.4
/** The effects sit well under the voices: texture, not noise. */
const EFFECTS = 0.45

export default function Mix() {
  const { cut } = useFilm()
  const t = useT()
  const now = useCurrentFrame() / FPS
  const files = getStaticFiles()
  const here = (name: string) => files.some((f) => f.name === name)

  // The track is placed so that the bar where the band comes back lands on the moment Assisa arrives.
  const startFrom = Math.max(0, Math.round((MUSIC.liftAt - (cut.place(T.lift) ?? T.lift)) * FPS))
  const level = interpolate(t, [0, 0.5, T.lift - 0.3, T.lift + 0.4], [0, 0.42, 0.46, 0.52], hold)
  // Lower still under her voice, so every word is clear.
  const duck = LINES.reduce((low, l) => Math.min(low, interpolate(t, [l.from - 0.18, l.from, l.to, l.to + 0.4], [1, 0.3, 0.3, 1], hold)), 1)
  // A breath before the two big hits: Assisa's arrival, and her mark.
  const breath = Math.min(interpolate(t, [T.gather[0] - 0.1, T.gather[0] + 0.08, T.lift - 0.06, T.lift], [1, 0.35, 0.35, 1], hold), interpolate(t, [T.logo - 0.5, T.logo - 0.36, T.logo - 0.05, T.logo], [1, 0.45, 0.45, 1], hold))
  // Out with the film's end, and with the end of a shorter cut.
  const out = (1 - tw(t, T.land + 0.25, T.end - 0.05, (x) => x)) * (1 - tw(now, cut.length - 0.6, cut.length - 0.05, (x) => x))

  return (
    <>
      {here(MUSIC.file) && <Audio src={staticFile(MUSIC.file)} startFrom={startFrom} volume={MUSIC_LEVEL * level * duck * breath * out} />}
      {LINES.map((l) => {
        // Her line plays only if the cut keeps all of it.
        const at = cut.place(l.from)
        if (at === null || cut.place(l.to) === null || !here(`audio/voice-${l.id}.wav`)) return null
        return (
          <Sequence key={l.id} from={Math.round(at * FPS)} layout="none">
            {/* Each line at the same level as the others (measured by voice-levels.mjs). */}
            <Audio src={staticFile(`audio/voice-${l.id}.wav`)} volume={VOICE[l.id]?.gain ?? 1} />
          </Sequence>
        )
      })}
      {CUES.map((c, i) => {
        const at = cut.place(c.at)
        // A real recording where there is one; the made sound otherwise.
        const sound = c.real && here(c.real.file) ? c.real : here(c.file) ? c : null
        if (at === null || !sound) return null
        const frames = c.len ? Math.round(c.len * FPS) : FPS * 3
        return (
          <Sequence key={i} from={Math.round(at * FPS)} durationInFrames={frames} layout="none">
            {/* Cut short, it is faded over its last few frames so it never clicks. */}
            <Audio src={staticFile(sound.file)} volume={(f) => sound.gain * EFFECTS * (c.len ? Math.min(1, Math.max(0, (frames - f) / 5)) : 1)} />
          </Sequence>
        )
      })}
    </>
  )
}
