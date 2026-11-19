// The things the story is told with, made in code: the branch's clock, the transfer that never
// arrived, her queue number, the board and the row of people ahead of her, and the phone the bank
// reaches her on. Made-up details only (Sandbox Bank is the demo's pretend bank).
import { C, MONO, SANS } from '../theme'
import { clockFace, minutesAt, servingAt, T } from './clock'
import { frameAt, noteBox, placeInQueue, QUEUE } from './journey'
import { clamp, E, mix, spring, tw } from './light'
import { useFilm, useT } from './setup'

const GLASS = 'linear-gradient(160deg, rgba(255,255,255,0.13), rgba(255,255,255,0.05))'
const RIM = 'inset 0 0 0 1.5px rgba(255,255,255,0.2), 0 40px 100px rgba(0,0,0,0.45)'

/** The branch's clock: large as the story opens (Monday, 9:12), then docked at the top, where it keeps the time. */
export function StoryClock() {
  const { L } = useFilm()
  const t = useT()
  if (t > T.clear + 0.3) return null
  const c = L.clock
  const dock = tw(t, T.n2.from - 0.25, T.n2.from + 0.45, E.inOut)
  const size = mix(210, 50, dock)
  const minutes = minutesAt(t)
  // Past ten o'clock the wait has gone on too long: the time warms. At 9:15, with Assisa, it is lime.
  const late = clamp((minutes - 590) / 30)
  const done = t >= T.stamp ? 1 - 0.5 * tw(t, T.stamp + 0.6, T.stamp + 1.6) : 0
  const colour = done > 0 ? C.lime : late > 0.5 ? '#f3c27a' : C.white
  return (
    <div
      style={{
        position: 'absolute',
        left: mix(c.bigX, c.x, dock) - 400,
        top: mix(c.bigY, c.y, dock) - 150,
        width: 800,
        height: 300,
        display: 'grid',
        placeItems: 'center',
        fontFamily: SANS,
        // Out of the way while we are close on the form.
        opacity: tw(t, 0, 0.35) * (1 - tw(t, T.clear, T.clear + 0.3)) * (1 - tw(t, T.n3.from - 0.45, T.n3.from - 0.15) * (1 - tw(t, T.screens[0] - 0.1, T.screens[0] + 0.3))),
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'baseline',
          gap: mix(0, 14, dock),
          flexDirection: dock > 0.5 ? 'row' : 'column',
          padding: `${(10 * dock).toFixed(1)}px ${(30 * dock).toFixed(1)}px`,
          borderRadius: 60,
          background: `rgba(255,255,255,${(0.07 * dock).toFixed(3)})`,
          boxShadow: `inset 0 0 0 1.5px rgba(255,255,255,${(0.16 * dock).toFixed(3)})`,
          textAlign: 'center',
        }}
      >
        <span style={{ width: dock > 0.5 ? 'auto' : '100%', fontFamily: MONO, fontSize: mix(34, 24, dock), letterSpacing: mix(8, 2, dock), color: C.fog }}>{dock > 0.5 ? 'MON' : 'MONDAY'}</span>
        <span style={{ width: dock > 0.5 ? 'auto' : '100%', fontSize: size, fontWeight: 700, lineHeight: 1, letterSpacing: '-0.03em', fontVariantNumeric: 'tabular-nums', color: colour, transform: `translateY(${((1 - tw(t, 0, 0.5, E.out)) * 40).toFixed(1)}px)` }}>{clockFace(minutes)}</span>
      </div>
    </div>
  )
}

/** The problem: money sent that never arrived. */
export function Slip() {
  const { L } = useFilm()
  const t = useT()
  if (t < T.slip[0] || t > T.slip[1] + 0.35) return null
  const g = L.slip
  const land = spring(t, T.slip[0], 3.4, 0.7)
  const gone = tw(t, T.slip[1], T.slip[1] + 0.3, E.in)
  return (
    <div
      style={{
        position: 'absolute',
        left: g.cx - g.w / 2,
        top: g.cy - g.h / 2,
        width: g.w,
        height: g.h,
        boxSizing: 'border-box',
        padding: '38px 46px',
        borderRadius: 34,
        fontFamily: SANS,
        background: GLASS,
        boxShadow: RIM,
        transform: `translateY(${((1 - land) * 50 - gone * 60).toFixed(1)}px) scale(${(0.92 + 0.08 * land - 0.06 * gone).toFixed(4)})`,
        opacity: Math.min(1, land * 2) * (1 - gone),
      }}
    >
      <div style={{ fontFamily: MONO, fontSize: 22, letterSpacing: 3.5, color: C.fog }}>TRANSFER · MOBILE APP · SUNDAY</div>
      <div style={{ marginTop: 10, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <div style={{ fontSize: 104, fontWeight: 700, letterSpacing: '-0.03em', color: C.white, lineHeight: 1.1 }}>₦50,000</div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, height: 64, padding: '0 26px', borderRadius: 32, background: 'rgba(243,194,122,0.13)', boxShadow: 'inset 0 0 0 2px rgba(243,194,122,0.6)', color: '#f3c27a', fontSize: 30, fontWeight: 600, opacity: tw(t, T.slip[0] + 0.5, T.slip[0] + 0.8) }}>
          <span style={{ width: 14, height: 14, borderRadius: '50%', background: '#f3c27a' }} />
          Not received
        </div>
      </div>
      <div style={{ marginTop: 6, fontSize: 32, color: C.mist }}>To her brother, Tunde</div>
    </div>
  )
}

/** The queue: her number, the board, and the row of people ahead of her. Twice: as she arrives, and still there at 10:40. */
export function Queue() {
  const { L } = useFilm()
  const t = useT()
  // In as she takes her number; out for the form; back for the wait; gone at the question.
  const first = tw(t, T.queue, T.queue + 0.45, E.out) * (1 - tw(t, T.n3.from - 0.45, T.n3.from - 0.15))
  const again = tw(t, T.roll[0] - 0.25, T.roll[0] + 0.2, E.out) * (1 - tw(t, T.n5.from - 0.35, T.n5.from - 0.05))
  const on = Math.max(first, again)
  if (on <= 0.001) return null
  const n = L.number
  const b = L.board
  const serving = servingAt(t)
  const ahead = 47 - serving
  const counted = tw(t, T.count[0], T.count[1], (x) => x)
  const waiting = again > first
  return (
    <>
      {/* Her number: a paper slip, torn at the top. */}
      <div
        style={{
          position: 'absolute',
          left: n.cx - n.w / 2,
          top: n.cy - n.h / 2,
          width: n.w,
          height: n.h,
          boxSizing: 'border-box',
          paddingTop: 44,
          background: C.paper,
          textAlign: 'center',
          fontFamily: SANS,
          color: '#111214',
          clipPath: 'polygon(0 14px, 5% 0, 10% 14px, 15% 0, 20% 14px, 25% 0, 30% 14px, 35% 0, 40% 14px, 45% 0, 50% 14px, 55% 0, 60% 14px, 65% 0, 70% 14px, 75% 0, 80% 14px, 85% 0, 90% 14px, 95% 0, 100% 14px, 100% 100%, 0 100%)',
          transform: `translateY(${((1 - on) * 60).toFixed(1)}px) rotate(-4deg)`,
          opacity: on,
        }}
      >
        <div style={{ fontFamily: MONO, fontSize: 17, letterSpacing: 3, color: '#5b6068' }}>SANDBOX BANK · IKOYI</div>
        <div style={{ marginTop: 22, fontSize: 22, color: '#5b6068' }}>Your number</div>
        <div style={{ fontFamily: MONO, fontSize: 118, fontWeight: 700, lineHeight: 1.1, letterSpacing: -2 }}>A047</div>
        <div style={{ margin: '14px 28px 0', paddingTop: 16, borderTop: '2px dashed #c9c3b4', fontSize: 24, fontWeight: 600, whiteSpace: 'nowrap' }}>{ahead} people ahead of you</div>
      </div>
      {/* The board. */}
      <div
        style={{
          position: 'absolute',
          left: b.cx - b.w / 2,
          top: b.cy - b.h / 2,
          width: b.w,
          height: b.h,
          boxSizing: 'border-box',
          padding: '34px 44px',
          borderRadius: 30,
          background: 'linear-gradient(160deg, #17191c, #0b0c0d)',
          boxShadow: 'inset 0 0 0 2px rgba(255,255,255,0.1), 0 40px 100px rgba(0,0,0,0.45)',
          fontFamily: SANS,
          transform: `translateY(${((1 - on) * -40).toFixed(1)}px)`,
          opacity: on,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between' }}>
          <span style={{ fontFamily: MONO, fontSize: 24, letterSpacing: 5, color: C.fog }}>NOW SERVING</span>
          <span style={{ fontSize: 24, color: C.fog }}>2 of 5 counters open</span>
        </div>
        <div style={{ fontFamily: MONO, fontSize: 150, fontWeight: 700, lineHeight: 1.16, letterSpacing: 4, color: C.lime, textShadow: '0 0 40px rgba(228,242,34,0.35)' }}>A0{serving}</div>
        <div style={{ display: 'flex', gap: 12 }}>
          {[1, 1, 0, 0, 0].map((open, i) => (
            <span key={i} style={{ flex: 1, height: 40, borderRadius: 20, display: 'grid', placeItems: 'center', fontFamily: MONO, fontSize: 16, letterSpacing: 2, background: open ? C.lime : 'transparent', color: open ? C.void : '#5b6068', boxShadow: open ? 'none' : 'inset 0 0 0 1.5px #3a3d43' }}>
              {open ? 'OPEN' : 'CLOSED'}
            </span>
          ))}
        </div>
      </div>
      {/* The people ahead of her, and her (the last, in lime). The line counts them; by 10:40 only seven have gone. */}
      {Array.from({ length: QUEUE }, (_, i) => {
        const [x, y] = placeInQueue(L, i)
        const hers = i === QUEUE - 1
        const served = waiting && i < serving - 24
        const lit = !waiting && counted * (QUEUE - 1) >= i
        return <span key={i} style={{ position: 'absolute', left: x - 9, top: y - 9, width: 18, height: 18, borderRadius: '50%', background: hers ? C.lime : lit ? C.white : '#8a8f98', opacity: on * (served ? 0.15 : hers || lit ? 1 : 0.6), boxShadow: hers ? '0 0 22px rgba(228,242,34,0.7)' : 'none' }} />
      })}
    </>
  )
}

/** Later: the bank reaches her, on her phone. It grows out of the outline that was round her ticket. */
export function Phone() {
  const { L } = useFilm()
  const t = useT()
  if (t < T.phone[0] + 0.1 || t >= T.logo) return null
  const f = frameAt(L, t)
  const shown = tw(f.phone, 0.5, 1, (x) => x) * (1 - tw(f.mark, 0, 0.45, (x) => x))
  if (shown <= 0.001) return null
  const n = noteBox(L)
  const pop = spring(t, T.notify, 3.6, 0.66)
  // The phone's body follows the outline; what is on its screen holds its own size and fades with it.
  return (
    <div style={{ position: 'absolute', left: f.cx - (f.w - 14) / 2, top: f.cy - (f.h - 14) / 2, width: f.w - 14, height: f.h - 14, borderRadius: Math.max(10, f.r - 7), overflow: 'hidden', background: 'linear-gradient(170deg, #1d2026 0%, #0c0d0f 55%, #14171c 100%)', boxShadow: 'inset 0 0 0 3px rgba(255,255,255,0.12), 0 50px 120px rgba(0,0,0,0.5)', opacity: shown, fontFamily: SANS }}>
      <div style={{ position: 'absolute', left: '50%', top: 0, width: L.phone.w, height: L.phone.h, marginLeft: -L.phone.w / 2, opacity: tw(f.phone, 0.8, 1, (x) => x) * (1 - tw(f.mark, 0, 0.2, (x) => x)) }}>
        <div style={{ margin: '22px auto 0', width: 120, height: 30, borderRadius: 15, background: '#000' }} />
        <div style={{ marginTop: 44, textAlign: 'center', fontSize: 30, color: C.mist }}>Wednesday</div>
        <div style={{ textAlign: 'center', fontSize: 118, fontWeight: 300, lineHeight: 1.05, letterSpacing: '-0.03em', color: C.white }}>2:30</div>
        {/* The bank's message. */}
        {t >= T.notify && (
          <div style={{ position: 'absolute', left: n.cx - n.w / 2 - (L.phone.cx - L.phone.w / 2), top: n.cy - n.h / 2 - (L.phone.cy - L.phone.h / 2), width: n.w, height: n.h, boxSizing: 'border-box', padding: '20px 22px', borderRadius: n.r, background: 'rgba(255,255,255,0.14)', boxShadow: 'inset 0 0 0 1.5px rgba(255,255,255,0.18)', transform: `translateY(${((1 - pop) * 26).toFixed(1)}px) scale(${(0.9 + 0.1 * pop).toFixed(4)})`, opacity: Math.min(1, pop * 2.2) }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <span style={{ width: 38, height: 38, borderRadius: 10, background: C.navy, color: C.white, display: 'grid', placeItems: 'center', fontSize: 22, fontWeight: 700 }}>S</span>
              <span style={{ fontFamily: MONO, fontSize: 17, letterSpacing: 2, color: C.mist }}>SANDBOX BANK</span>
              <span style={{ marginLeft: 'auto', fontSize: 18, color: C.fog }}>now</span>
            </div>
            <div style={{ marginTop: 12, fontSize: 30, fontWeight: 700, lineHeight: 1.18, color: C.white }}>We have reviewed your complaint</div>
            <div style={{ marginTop: 4, fontFamily: MONO, fontSize: 22, color: C.mist }}>CMP-SBX-482915</div>
          </div>
        )}
      </div>
    </div>
  )
}
