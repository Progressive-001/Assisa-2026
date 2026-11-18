// The real branch, kept inside the film's world: three floating screens of real hands and real
// paper. The light draws the first one; on each beat the next swings into the middle and the others
// angle off to the sides. (footage.ts says which clip each screen plays; a missing clip shows what
// goes there, so the film always renders.)
import { getStaticFiles, OffthreadVideo, Sequence, staticFile } from 'remotion'
import { FOOTAGE, type ShotNo } from '../footage'
import { MONO } from '../theme'
import { FPS, T } from './clock'
import { clamp, E, spring, tw } from './light'
import { useFilm, useT, useTone } from './setup'

/** A hesitant pen · a borrowed biro · "help me fill this one". */
const SHOTS: ShotNo[] = [1, 2, 3]
const WHAT = ['A pen hovers over the boxes, unsure', 'A hand reaches for a borrowed biro', 'A blank form, pushed across for help']

export default function Screens() {
  const { L, cut } = useFilm()
  const t = useT()
  const tn = useTone()
  const [s1, s2, s3] = T.screens
  if (t < s1 - 0.02 || t > T.out + 0.45) return null
  const g = L.screen
  const files = getStaticFiles()
  // Which screen is in the middle: 0, then 1, then 2, swinging over on each beat.
  const middle = tw(t, s2 - 0.28, s2 + 0.04, E.inOut) + tw(t, s3 - 0.28, s3 + 0.04, E.inOut)
  const leave = tw(t, T.out - 0.04, T.out + 0.42, E.in)
  // The clips start when the first screen does (in a teaser, wherever that moment falls).
  const starts = Math.round((cut.place(s1 - 0.1) ?? 0) * FPS)
  return (
    <>
      {SHOTS.map((shot, i) => {
        const k = i - middle
        const side = clamp(Math.abs(k))
        const arrive = i === 0 ? spring(t, s1, 3.6, 0.62) : tw(t, s1 + 0.12 * i, s1 + 0.45 + 0.12 * i, E.out)
        const x = k * g.step * (1 - 0.1 * Math.min(2, Math.abs(k))) * (1 + leave * 1.5)
        const turn = -clamp(k, -1.3, 1.3) * 42
        const scale = (1 - 0.27 * side) * (i === 0 ? 0.9 + 0.1 * arrive : 1) * (1 - 0.2 * leave)
        const clip = FOOTAGE[shot]?.wide
        const here = clip && files.some((f) => f.name === `footage/${clip.file}`)
        return (
          <div
            key={shot}
            style={{
              position: 'absolute',
              left: g.cx - g.w / 2,
              top: g.cy - g.h / 2,
              width: g.w,
              height: g.h,
              zIndex: 10 - Math.round(Math.abs(k) * 3),
              borderRadius: g.r,
              overflow: 'hidden',
              background: '#101113',
              transform: `translateX(${x.toFixed(1)}px) perspective(2000px) rotateY(${turn.toFixed(2)}deg) scale(${scale.toFixed(4)})`,
              opacity: (1 - 0.52 * side) * Math.min(1, arrive * 1.6) * (1 - leave),
              // Glass with a faint lime glow at night; a white-framed print with a real shadow by day.
              boxShadow: tn.bright ? `0 0 0 10px #ffffff, 0 50px 110px ${tn.shadow}` : '0 60px 140px rgba(0,0,0,0.7), 0 0 110px rgba(228,242,34,0.08)',
            }}
          >
            {clip && here ? (
              <Sequence from={starts} layout="none">
                <OffthreadVideo
                  src={staticFile(`footage/${clip.file}`)}
                  startFrom={Math.round(clip.from * FPS)}
                  muted
                  style={{ width: '100%', height: '100%', objectFit: 'cover', objectPosition: clip.at ?? '50% 50%', transform: `scale(${(1.04 + 0.05 * tw(t, s1, T.out, (v) => v)).toFixed(4)})`, filter: 'saturate(0.92) contrast(1.06) brightness(1.04)' }}
                />
              </Sequence>
            ) : (
              <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', textAlign: 'center', padding: 60, background: 'linear-gradient(160deg, #4a3423, #1b130d)', color: 'rgba(255,236,214,0.8)', fontFamily: MONO, fontSize: 30 }}>
                SHOT {shot} · {WHAT[i]}
              </div>
            )}
            {/* A sheen across the top-left, a bright rim, a little darker at the foot. */}
            <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(125deg, rgba(255,255,255,0.16) 0%, rgba(255,255,255,0) 32%), linear-gradient(to top, rgba(0,0,0,0.35), rgba(0,0,0,0) 30%)' }} />
            {!tn.bright && <div style={{ position: 'absolute', inset: 0, borderRadius: g.r, boxShadow: 'inset 0 0 0 1.5px rgba(255,255,255,0.26)' }} />}
          </div>
        )
      })}
    </>
  )
}
