// The product's own screens, as the film shows them: the read-back card the customer confirms, the
// staff member's side (what Assisa checked, the refund to approve, the ticket), and the closing title.
// The same words and colours as the app, with made-up details.
import type { CSSProperties } from 'react'
import { interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion'
import { C, MONO, SANS } from '../theme'

const ease = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const

/** A finger's tap: a lime ring that opens out and fades, at `at` frames. */
function Tap({ at, style }: { at: number; style: CSSProperties }) {
  const frame = useCurrentFrame()
  const p = interpolate(frame, [at, at + 18], [0, 1], ease)
  if (frame < at || p >= 1) return null
  return <span style={{ position: 'absolute', width: 120, height: 120, marginLeft: -60, marginTop: -60, borderRadius: '50%', border: `5px solid ${C.lime}`, transform: `scale(${0.4 + p * 0.9})`, opacity: 1 - p, ...style }} />
}

/** "Please check your complaint": private details masked, as on the kiosk; "Yes" is tapped at `tapAt`. */
export function ReadBack({ tapAt, style }: { tapAt: number; style?: CSSProperties }) {
  const frame = useCurrentFrame()
  const { fps } = useVideoConfig()
  const enter = spring({ frame, fps, config: { damping: 200 } })
  const tapped = frame >= tapAt
  const rows: [string, string][] = [
    ['Customer name', 'Kehinde Ogundeyi'],
    ['What happened', 'Transfer not received'],
    ['Amount', '₦50,000'],
    ['Account number', '••••••6789'],
    ['What you would like', 'Refund or reverse it'],
  ]
  return (
    <div style={{ position: 'absolute', width: 760, fontFamily: SANS, transform: `translateY(${(1 - enter) * 40}px)`, opacity: enter, ...style }}>
      <div style={{ background: '#fff', borderRadius: 30, padding: '40px 44px 36px', boxShadow: '0 40px 100px rgba(0,0,0,0.5), inset 0 0 0 3px #111214' }}>
        <div style={{ fontSize: 40, fontWeight: 700, color: '#111214' }}>Please check your complaint</div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '20px 32px', marginTop: 26 }}>
          {rows.map(([k, v]) => (
            <div key={k}>
              <div style={{ fontSize: 22, color: '#5b6068' }}>{k}</div>
              <div style={{ fontSize: 30, fontWeight: 600, color: '#111214', marginTop: 2 }}>{v}</div>
            </div>
          ))}
        </div>
        <div style={{ marginTop: 26, fontSize: 28, color: '#5b6068' }}>Some details are hidden, because other people may see this screen.</div>
        <div style={{ marginTop: 22, fontSize: 32, fontWeight: 600, color: '#111214' }}>Is this correct?</div>
      </div>
      <div style={{ display: 'flex', gap: 16, marginTop: 20, position: 'relative' }}>
        <div
          style={{
            flex: 1,
            height: 84,
            borderRadius: 22,
            display: 'grid',
            placeItems: 'center',
            fontSize: 30,
            fontWeight: 600,
            background: tapped ? C.lime : '#fff',
            color: '#111214',
            boxShadow: tapped ? '0 0 0 4px #111214' : 'inset 0 0 0 3px #d4d7dc',
            transform: tapped ? 'scale(0.98)' : 'none',
          }}
        >
          {tapped ? '✓  Yes, that’s correct' : 'Yes, that’s correct'}
        </div>
        <div style={{ flex: 1, height: 84, borderRadius: 22, display: 'grid', placeItems: 'center', fontSize: 30, fontWeight: 600, background: '#fff', color: '#111214', boxShadow: 'inset 0 0 0 3px #d4d7dc', opacity: tapped ? 0.5 : 1 }}>
          No, something is wrong
        </div>
        <Tap at={tapAt} style={{ left: '25%', top: '50%' }} />
      </div>
    </div>
  )
}

/** Behind the counter: what Assisa checked, the refund she prepared, "Approve" tapped at `approveAt`. */
export function BankSide({ approveAt, style }: { approveAt: number; style?: CSSProperties }) {
  const frame = useCurrentFrame()
  const { fps } = useVideoConfig()
  const enter = spring({ frame, fps, config: { damping: 200 } })
  const checks: [string, string][] = [
    ['Account', 'Account ••••6789 · active'],
    ['Statement', '₦50,000 transfer, yesterday 10:39 am'],
    ['Payment network', 'Not credited to the other bank'],
    ['Complaints system', 'Complaint logged · CMP-SBX-482915'],
  ]
  const approved = frame >= approveAt + 6
  return (
    <div style={{ position: 'absolute', width: 1000, fontFamily: SANS, opacity: enter, transform: `translateY(${(1 - enter) * 40}px)`, ...style }}>
      <div style={{ background: C.carbon, borderRadius: 30, padding: '34px 40px 36px', boxShadow: `0 40px 110px rgba(0,0,0,0.6), inset 0 0 0 2px ${C.graphite}` }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
          <div style={{ fontSize: 22, letterSpacing: 3, color: C.fog, fontFamily: MONO }}>BEHIND THE COUNTER · STAFF</div>
          <div style={{ fontSize: 22, color: C.fog }}>Kehinde O. · Ikoyi Branch</div>
        </div>
        <div style={{ fontSize: 38, fontWeight: 700, color: C.white, marginTop: 14 }}>What Assisa checked</div>
        <div style={{ marginTop: 18, display: 'grid', gap: 14 }}>
          {checks.map(([k, v], i) => {
            const show = interpolate(frame, [10 + i * 14, 22 + i * 14], [0, 1], ease)
            return (
              <div key={k} style={{ display: 'flex', alignItems: 'center', gap: 18, opacity: show, transform: `translateX(${(1 - show) * -16}px)` }}>
                <span style={{ width: 40, height: 40, borderRadius: '50%', background: 'rgba(47,191,113,0.16)', color: C.ok, display: 'grid', placeItems: 'center', fontSize: 24, fontWeight: 700 }}>✓</span>
                <span style={{ fontSize: 28, fontWeight: 600, color: C.bone, width: 260 }}>{k}</span>
                <span style={{ fontSize: 26, color: C.mist }}>{v}</span>
              </div>
            )
          })}
        </div>
        <div style={{ marginTop: 26, borderRadius: 22, padding: '22px 26px', background: approved ? 'rgba(47,191,113,0.12)' : 'rgba(228,242,34,0.07)', boxShadow: `inset 0 0 0 2px ${approved ? 'rgba(47,191,113,0.5)' : 'rgba(228,242,34,0.45)'}`, display: 'flex', alignItems: 'center', justifyContent: 'space-between', position: 'relative' }}>
          <div>
            <div style={{ fontSize: 20, letterSpacing: 2, color: approved ? C.ok : '#f3c27a', fontFamily: MONO }}>{approved ? 'APPROVED' : 'NEEDS YOUR APPROVAL'}</div>
            <div style={{ fontSize: 34, fontWeight: 700, color: C.white, marginTop: 6 }}>Refund ₦50,000 to ••••6789</div>
          </div>
          <div style={{ height: 76, padding: '0 40px', borderRadius: 20, display: 'grid', placeItems: 'center', fontSize: 30, fontWeight: 700, background: approved ? 'transparent' : C.lime, color: approved ? C.ok : '#08090a', boxShadow: approved ? `inset 0 0 0 2px ${C.ok}` : 'none' }}>
            {approved ? '✓ Approved' : 'Approve'}
          </div>
          <Tap at={approveAt} style={{ right: 110, top: '50%' }} />
        </div>
      </div>
    </div>
  )
}

/** The ticket the customer leaves with, as the kiosk shows it. */
export function Ticket({ style }: { style?: CSSProperties }) {
  const frame = useCurrentFrame()
  const { fps } = useVideoConfig()
  const enter = spring({ frame, fps, config: { damping: 14, mass: 0.6 } })
  return (
    <div style={{ position: 'absolute', fontFamily: SANS, textAlign: 'center', transform: `scale(${0.85 + enter * 0.15})`, opacity: Math.min(1, enter * 1.4), ...style }}>
      <div style={{ background: '#fff', borderRadius: 28, padding: '28px 46px', boxShadow: '0 30px 80px rgba(0,0,0,0.5)' }}>
        <div style={{ fontSize: 22, letterSpacing: 3, color: '#5b6068', fontFamily: MONO }}>YOUR TICKET</div>
        <div style={{ fontSize: 56, fontWeight: 700, letterSpacing: 2, color: '#111214', fontFamily: MONO, marginTop: 6 }}>CMP-SBX-482915</div>
        <div style={{ fontSize: 24, color: '#5b6068', marginTop: 4 }}>Your refund is on its way</div>
      </div>
    </div>
  )
}

/** The seal on the finished form: a lime tick that lands on the paper's corner, "Confirmed". */
export function Seal({ style }: { style?: CSSProperties }) {
  const frame = useCurrentFrame()
  const { fps } = useVideoConfig()
  const land = spring({ frame, fps, config: { damping: 11, mass: 0.7 } })
  return (
    <div style={{ position: 'absolute', display: 'flex', alignItems: 'center', gap: 14, fontFamily: SANS, transform: `translate(-50%, -50%) scale(${1.6 - land * 0.6}) rotate(-6deg)`, opacity: Math.min(1, land * 1.6), ...style }}>
      <span style={{ width: 84, height: 84, borderRadius: '50%', background: C.lime, color: C.void, display: 'grid', placeItems: 'center', fontSize: 50, fontWeight: 800, boxShadow: '0 12px 40px rgba(228,242,34,0.45), 0 0 0 5px #08090a' }}>✓</span>
      <span style={{ padding: '10px 20px', borderRadius: 999, background: C.void, color: C.lime, fontSize: 30, fontWeight: 700, boxShadow: '0 0 0 2px rgba(228,242,34,0.6)' }}>Confirmed</span>
    </div>
  )
}

/** The close: Assisa's mark, the line, and where to try her. */
export function Brand() {
  const frame = useCurrentFrame()
  const { fps, width, height } = useVideoConfig()
  const tall = height > width
  const mark = spring({ frame, fps, config: { damping: 16 } })
  const words = interpolate(frame, [8, 24], [0, 1], ease)
  const small = interpolate(frame, [20, 36], [0, 1], ease)
  return (
    <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', fontFamily: SANS }}>
      <div style={{ textAlign: 'center' }}>
        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 22, transform: `scale(${0.8 + mark * 0.2})`, opacity: mark }}>
          <span style={{ width: 104, height: 104, borderRadius: 26, background: C.lime, color: C.void, display: 'grid', placeItems: 'center', fontSize: 62, fontWeight: 800 }}>A</span>
          <span style={{ fontSize: 96, fontWeight: 700, color: C.white, letterSpacing: '-0.02em' }}>Assisa</span>
        </div>
        <div style={{ marginTop: 26, fontSize: tall ? 44 : 46, color: C.mist, opacity: words }}>Forms made easy, by voice or text.</div>
        <div style={{ marginTop: 34, display: 'inline-block', padding: '18px 34px', borderRadius: 999, background: C.lime, color: C.void, fontSize: 34, fontWeight: 700, opacity: small }}>Try the demo</div>
        <div style={{ marginTop: 18, fontSize: 24, color: C.fog, opacity: small }}>Preparing its first pilot</div>
      </div>
    </div>
  )
}
