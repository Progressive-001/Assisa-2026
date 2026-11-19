// Where her complaint goes: straight to the customer care team, complete and ready to review. She is
// not called back to any queue: she takes her ticket and leaves, and the bank gets back to her.
// The same words as the app, made-up details. (The ticket's outline then grows into her phone.)
import { C, MONO, SANS } from '../theme'
import { T } from './clock'
import { frameAt } from './journey'
import { E, spring, tw } from './light'
import { useFilm, useT, useTone } from './setup'

export default function Desk() {
  const { L } = useFilm()
  const t = useT()
  const tn = useTone()
  if (t < T.card - 0.02 || t > T.phone[1]) return null
  const d = L.desk
  const land = spring(t, T.card, 3.2, 0.72)
  const gone = tw(t, T.clear - 0.45, T.clear, E.in)
  const ticket = spring(t, T.ticket, 3.6, 0.66)
  // The ticket follows its outline as it starts to grow into the phone, and is gone before it gets there.
  const f = frameAt(L, t)
  // It comes in from the side in the wide film, from below on a phone.
  const slide = (1 - land) * 90 + gone * 140
  const facts: [string, string][] = [
    ['Customer', 'Kehinde Ogundeyi'],
    ['Amount', '₦50,000'],
    ['Account', '••••6789'],
  ]
  return (
    <>
      <div
        style={{
          position: 'absolute',
          left: d.left,
          top: d.top,
          width: d.width,
          height: d.height,
          boxSizing: 'border-box',
          padding: '40px 44px',
          borderRadius: 38,
          fontFamily: SANS,
          // A solid dark card, like a screen on the care team's desk, so every word on it reads.
          background: 'linear-gradient(160deg, #1c1e22, #0c0d0e)',
          boxShadow: tn.bright ? `0 50px 110px ${tn.shadow}, 0 10px 26px ${tn.shadow}` : 'inset 0 0 0 1.5px rgba(255,255,255,0.14), 0 50px 120px rgba(0,0,0,0.5)',
          transform: `translate(${L.id === 'wide' ? `${slide.toFixed(1)}px, 0` : `0, ${slide.toFixed(1)}px`}) scale(${(0.94 + 0.06 * land).toFixed(4)})`,
          opacity: Math.min(1, land * 2) * (1 - gone),
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
          <span style={{ fontFamily: MONO, fontSize: 22, letterSpacing: 3.5, color: C.fog }}>CUSTOMER CARE · NEW COMPLAINT</span>
          <span style={{ fontFamily: MONO, fontSize: 22, color: C.lime }}>9:15</span>
        </div>
        <div style={{ marginTop: 14, fontSize: 54, fontWeight: 700, letterSpacing: '-0.025em', color: C.white }}>Transfer not received</div>
        <div style={{ marginTop: 18, display: 'flex', gap: 44 }}>
          {facts.map(([k, v], i) => {
            const show = tw(t, T.card + 0.25 + i * 0.12, T.card + 0.55 + i * 0.12, E.out)
            return (
              <div key={k} style={{ opacity: show, transform: `translateY(${((1 - show) * 12).toFixed(1)}px)` }}>
                <div style={{ fontSize: 22, color: C.fog }}>{k}</div>
                <div style={{ marginTop: 2, fontSize: 32, fontWeight: 600, color: C.white, whiteSpace: 'nowrap' }}>{v}</div>
              </div>
            )
          })}
        </div>
        {/* What the care team has in front of them: everything, already. */}
        <div style={{ position: 'absolute', left: 44, right: 44, bottom: 40, display: 'flex', gap: 14 }}>
          {['✓  Complete', '✓  Confirmed by the customer', 'Ready to review'].map((label, i) => {
            const show = spring(t, T.card + 0.7 + i * 0.22, 3.8, 0.7)
            const last = i === 2
            return (
              <span key={label} style={{ height: 62, padding: '0 22px', borderRadius: 31, display: 'grid', placeItems: 'center', fontSize: 24, fontWeight: 600, whiteSpace: 'nowrap', background: last ? C.lime : 'rgba(47,191,113,0.14)', color: last ? C.void : C.ok, boxShadow: last ? '0 0 50px rgba(228,242,34,0.25)' : 'inset 0 0 0 2px rgba(47,191,113,0.5)', transform: `scale(${(0.8 + 0.2 * show).toFixed(4)})`, opacity: Math.min(1, show * 2) }}>
                {label}
              </span>
            )
          })}
        </div>
      </div>
      {/* The ticket she leaves with. */}
      {t >= T.ticket && f.phone < 0.5 && (
        <div
          style={{
            position: 'absolute',
            left: f.cx - (f.w - 14) / 2,
            top: f.cy - (f.h - 14) / 2,
            width: f.w - 14,
            height: f.h - 14,
            boxSizing: 'border-box',
            borderRadius: Math.max(8, f.r - 7),
            overflow: 'hidden',
            background: tn.bright ? '#ffffff' : C.paper,
            textAlign: 'center',
            fontFamily: SANS,
            paddingTop: 22,
            boxShadow: tn.bright ? `0 40px 90px ${tn.shadow}` : '0 40px 90px rgba(0,0,0,0.45)',
            transform: `translateY(${((1 - ticket) * 40).toFixed(1)}px) scale(${(0.86 + 0.14 * ticket).toFixed(4)})`,
            opacity: Math.min(1, ticket * 2) * (1 - tw(f.phone, 0.03, 0.4, (x) => x)),
          }}
        >
          <div style={{ opacity: 1 - tw(f.phone, 0, 0.15, (x) => x), whiteSpace: 'nowrap' }}>
            <div style={{ fontFamily: MONO, fontSize: 20, letterSpacing: 3.5, color: '#5b6068' }}>YOUR TICKET</div>
            <div style={{ fontFamily: MONO, fontSize: 52, fontWeight: 700, letterSpacing: 1.5, color: '#111214', lineHeight: 1.25 }}>CMP-SBX-482915</div>
            <div style={{ fontSize: 24, color: '#5b6068' }}>We will get back to you</div>
          </div>
        </div>
      )}
    </>
  )
}
