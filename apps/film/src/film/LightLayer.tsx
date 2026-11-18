// Draws the light: its head, the tail it trails, the lines it leaves behind, and the line that
// becomes a voice. On the stage it is lime light with a soft glow; on the paper it is the form's own
// blue-black ink with a lime nib, so it reads on white.
import { useCurrentFrame } from 'remotion'
import { C } from '../theme'
import { FPS, H, T, W } from './clock'
import { GEO, waveY, type Trace } from './journey'
import { clamp, E, mix, tw, type Light, type Pt } from './light'

const HOT = '#f6ffb8'
/** The tail: the last quarter-second of the path. */
const TAIL = 0.27
const STEPS = 60

const line = (pts: Pt[]) => pts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ')

export default function LightLayer({ light, traces }: { light: Light; traces: Trace[] }) {
  const t = useCurrentFrame() / FPS
  // The light comes home at the end and goes out.
  const alive = 1 - tw(t, T.land, T.land + 0.12)
  const tail = Array.from({ length: STEPS + 1 }, (_, i) => light.at(t - (i * TAIL) / STEPS))
  const head = tail[0]
  const stage = 1 - head.paper
  const [hx, hy] = head.pt

  // The lines it has left behind: each grows as the light passes, and is let go a moment later.
  const kept = traces
    .filter((tr) => t >= tr.draw[0] && t < tr.until + 0.2)
    .map((tr) => {
      const p = tw(t, tr.draw[0], tr.draw[1], tr.ease ?? E.io)
      const n = Math.max(2, Math.ceil(p * 56))
      return { id: tr.id, width: tr.width ?? 4, opacity: 1 - tw(t, tr.until, tr.until + 0.2), points: line(Array.from({ length: n + 1 }, (_, i) => tr.at((p * i) / n))) }
    })

  // The line under the question: drawn flat, then alive as a voice, then gathered into the head.
  const g = GEO.ask
  let voice = ''
  if (t >= T.flat[0] && t < T.gather[1]) {
    const drawn = tw(t, T.flat[0], T.flat[1])
    const gather = tw(t, T.gather[0], T.gather[1] - 0.06, E.inOut)
    const x1 = mix(g.x0, g.x1, drawn)
    voice = line(
      Array.from({ length: 121 }, (_, i) => {
        const x = mix(g.x0, x1, i / 120)
        return [mix(x, hx, gather), mix(g.lineY + waveY(x, t), hy, gather)] as const
      }),
    )
  }

  return (
    <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} style={{ position: 'absolute', left: 0, top: 0, overflow: 'visible' }}>
      <defs>
        <filter id="light-glow" x={-200} y={-200} width={W + 400} height={H + 400} filterUnits="userSpaceOnUse">
          <feGaussianBlur stdDeviation="9" />
        </filter>
        <filter id="light-streak" x={-200} y={-200} width={W + 400} height={H + 400} filterUnits="userSpaceOnUse">
          <feGaussianBlur stdDeviation="26 2.2" />
        </filter>
        <radialGradient id="light-bloom">
          <stop offset="0" stopColor={C.lime} stopOpacity="0.38" />
          <stop offset="0.35" stopColor={C.lime} stopOpacity="0.1" />
          <stop offset="1" stopColor={C.lime} stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* What it has drawn: a glow underneath, the line on top. */}
      <g filter="url(#light-glow)" style={{ mixBlendMode: 'screen' }}>
        {kept.map((k) => (
          <polyline key={k.id} points={k.points} fill="none" stroke={C.lime} strokeWidth={k.width * 2.6} strokeLinecap="round" strokeLinejoin="round" opacity={0.55 * k.opacity} />
        ))}
        {voice && <polyline points={voice} fill="none" stroke={C.lime} strokeWidth={12} strokeLinecap="round" strokeLinejoin="round" opacity={0.6} />}
      </g>
      {kept.map((k) => (
        <polyline key={k.id} points={k.points} fill="none" stroke={C.lime} strokeWidth={k.width} strokeLinecap="round" strokeLinejoin="round" opacity={k.opacity} />
      ))}
      {voice && <polyline points={voice} fill="none" stroke={HOT} strokeWidth={4.5} strokeLinecap="round" strokeLinejoin="round" />}

      <g opacity={alive}>
        {/* The tail: light on the stage… */}
        <g filter="url(#light-glow)" style={{ mixBlendMode: 'screen' }}>
          {tail.slice(0, STEPS).map((a, i) => {
            const b = tail[i + 1]
            const k = 1 - i / STEPS
            return <line key={i} x1={a.pt[0]} y1={a.pt[1]} x2={b.pt[0]} y2={b.pt[1]} stroke={C.lime} strokeWidth={26 * k ** 0.7} strokeLinecap="round" opacity={0.55 * k * (1 - a.paper)} />
          })}
        </g>
        {tail.slice(0, STEPS).map((a, i) => {
          const b = tail[i + 1]
          const k = 1 - i / STEPS
          const w = 11 * k ** 0.7
          return (
            <g key={i}>
              {a.paper < 1 && <line x1={a.pt[0]} y1={a.pt[1]} x2={b.pt[0]} y2={b.pt[1]} stroke={HOT} strokeWidth={w} strokeLinecap="round" opacity={clamp(k * 1.3) * (1 - a.paper)} />}
              {/* …and ink on the paper. */}
              {a.paper > 0 && <line x1={a.pt[0]} y1={a.pt[1]} x2={b.pt[0]} y2={b.pt[1]} stroke={C.ink} strokeWidth={w * 0.62} strokeLinecap="round" opacity={clamp(k * 1.1) * a.paper} />}
            </g>
          )
        })}
        {/* The head: a point of light with a soft bloom and a thin streak, or the pen's lime nib on paper. */}
        <circle cx={hx} cy={hy} r={190} fill="url(#light-bloom)" opacity={stage} style={{ mixBlendMode: 'screen' }} />
        <ellipse cx={hx} cy={hy} rx={150} ry={3} fill={HOT} opacity={0.7 * stage} filter="url(#light-streak)" style={{ mixBlendMode: 'screen' }} />
        <circle cx={hx} cy={hy} r={mix(6.5, 9, head.paper)} fill={mix(1, 0, head.paper) > 0.5 ? '#ffffff' : C.lime} stroke={C.void} strokeWidth={3.5 * head.paper} />
      </g>
    </svg>
  )
}
