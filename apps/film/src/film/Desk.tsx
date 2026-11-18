// Behind the counter: the finished complaint reaches the staff member, one tap approves the refund
// Assisa prepared, and the customer leaves with a ticket. The same words as the app, made-up details.
// At the end the ticket's outline shrinks into the frame of Assisa's mark (EndCard takes over).
import { C, MONO, SANS } from '../theme'
import { T } from './clock'
import { frameAt } from './journey'
import { E, spring, tw } from './light'
import { useFilm, useT, useTone } from './setup'

export default function Desk() {
  const { L } = useFilm()
  const t = useT()
  const tn = useTone()
  if (t < T.card - 0.02 || t > T.morph[1]) return null
  const d = L.desk
  const land = spring(t, T.card, 3.2, 0.72)
  const gone = tw(t, T.clear - 0.45, T.clear, E.in)
  const approved = t >= T.approved
  const press = t >= T.tap - 0.02 && t < T.tap + 0.14 ? 0.96 : 1
  const ring = tw(t, T.tap, T.tap + 0.5, E.out)
  const ticket = spring(t, T.ticket, 3.6, 0.66)
  // The ticket follows its outline as it shrinks towards the mark, and is gone before it gets there.
  const f = frameAt(L, t)
  // It comes in from the side in the wide film, from below on a phone.
  const slide = (1 - land) * 90 + gone * 140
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
          // Glass on a dark stage; a solid dark card (so it reads) on a bright one.
          background: tn.bright ? 'linear-gradient(160deg, #1c1e22, #0c0d0e)' : 'linear-gradient(160deg, rgba(255,255,255,0.12), rgba(255,255,255,0.04))',
          boxShadow: tn.bright ? `0 50px 110px ${tn.shadow}, 0 10px 26px ${tn.shadow}` : 'inset 0 0 0 1.5px rgba(255,255,255,0.2), 0 50px 120px rgba(0,0,0,0.6)',
          transform: `translate(${L.id === 'wide' ? `${slide.toFixed(1)}px, 0` : `0, ${slide.toFixed(1)}px`}) scale(${(0.94 + 0.06 * land).toFixed(4)})`,
          opacity: Math.min(1, land * 2) * (1 - gone),
        }}
      >
        <div style={{ fontFamily: MONO, fontSize: 22, letterSpacing: 3.5, color: C.fog }}>BEHIND THE COUNTER · STAFF</div>
        <div style={{ marginTop: 14, fontSize: 50, fontWeight: 700, letterSpacing: '-0.025em', color: C.white }}>Transfer not received</div>
        <div style={{ marginTop: 10, display: 'flex', alignItems: 'center', gap: 14, fontSize: 30, color: C.mist }}>
          <span style={{ width: 36, height: 36, borderRadius: '50%', background: 'rgba(47,191,113,0.2)', color: C.ok, display: 'grid', placeItems: 'center', fontSize: 22, fontWeight: 700 }}>✓</span>
          Checked by Assisa · Kehinde Ogundeyi
        </div>
        {/* The one decision that is the staff member's. */}
        <div
          style={{
            position: 'absolute',
            left: 30,
            right: 30,
            top: d.tapY - d.top - 80,
            height: 160,
            boxSizing: 'border-box',
            padding: '0 30px',
            borderRadius: 28,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            background: approved ? 'rgba(47,191,113,0.13)' : 'rgba(228,242,34,0.08)',
            boxShadow: `inset 0 0 0 2px ${approved ? 'rgba(47,191,113,0.55)' : 'rgba(228,242,34,0.5)'}`,
          }}
        >
          <div>
            <div style={{ fontFamily: MONO, fontSize: 21, letterSpacing: 2.5, color: approved ? C.ok : C.lime }}>{approved ? 'APPROVED' : 'NEEDS YOUR APPROVAL'}</div>
            <div style={{ marginTop: 8, fontSize: 37, fontWeight: 700, letterSpacing: '-0.02em', color: C.white, whiteSpace: 'nowrap' }}>Refund ₦50,000 to ••••6789</div>
          </div>
          <div style={{ flex: 'none', width: 250, height: 92, borderRadius: 26, display: 'grid', placeItems: 'center', fontSize: 34, fontWeight: 700, background: approved ? 'transparent' : C.lime, color: approved ? C.ok : C.void, boxShadow: approved ? `inset 0 0 0 2.5px ${C.ok}` : '0 0 60px rgba(228,242,34,0.3)', transform: `scale(${press})` }}>
            {approved ? '✓ Approved' : 'Approve'}
          </div>
        </div>
        {/* The tap. */}
        {t >= T.tap && ring < 1 && (
          <span style={{ position: 'absolute', left: d.tapX - d.left - 80, top: d.tapY - d.top - 80, width: 160, height: 160, borderRadius: '50%', border: `5px solid ${C.lime}`, transform: `scale(${(0.35 + ring * 0.9).toFixed(3)})`, opacity: 1 - ring }} />
        )}
      </div>
      {/* The ticket the customer leaves with. */}
      {t >= T.ticket && f.m < 0.6 && (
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
            boxShadow: tn.bright ? `0 40px 90px ${tn.shadow}` : '0 40px 90px rgba(0,0,0,0.55)',
            transform: `translateY(${((1 - ticket) * 40).toFixed(1)}px) scale(${(0.86 + 0.14 * ticket).toFixed(4)})`,
            opacity: Math.min(1, ticket * 2) * (1 - tw(f.m, 0.05, 0.55, (x) => x)),
          }}
        >
          <div style={{ opacity: 1 - tw(f.m, 0, 0.2, (x) => x), whiteSpace: 'nowrap' }}>
            <div style={{ fontFamily: MONO, fontSize: 20, letterSpacing: 3.5, color: '#5b6068' }}>YOUR TICKET</div>
            <div style={{ fontFamily: MONO, fontSize: 52, fontWeight: 700, letterSpacing: 1.5, color: '#111214', lineHeight: 1.25 }}>CMP-SBX-482915</div>
            <div style={{ fontSize: 24, color: '#5b6068' }}>Your refund is on its way</div>
          </div>
        </div>
      )}
    </>
  )
}
