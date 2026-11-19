// "In the branch too" only: the three things this film draws that the others don't.
// - the bank's own assistant on her phone, doing its job;
// - the languages, on a map of Nigeria made of dots: live today, and coming;
// - "Your app. Your staff. And now, Assisa.": three cards side by side, nothing replaced.
import { Img, staticFile } from 'remotion'
import { E, spring, tw } from '../film/light'
import { Mark } from '../film/Tablet'
import { C, MONO, SANS } from '../theme'
import { CITIES, DOTS, MAP_RATIO, place, type LonLat } from './nigeria'
import { STAGE } from './shots'
import { WORDS, type Shape } from './story'

export type BranchTimes = {
  /** The bank's assistant on her phone: when the scene runs, and when each message arrives. */
  chat: { from: number; until: number; at: [number, number, number] }
  /** The map: when it runs, when the country lights up, and when the three coming languages appear. */
  map: { from: number; until: number; live: number; soon: [number, number, number] }
  /** The three cards: when the scene runs, and when each card lands. */
  trio: { from: number; until: number; at: [number, number, number] }
}
type P = { shape: Shape; t: number; times: BranchTimes }
const SHADOW = '0 30px 90px rgba(0, 0, 0, 0.5)'
const CARD = 'linear-gradient(160deg, #1c1e22, #0c0d0e)'

/** A short chat with the bank's own assistant. It is the bank's, so nothing in it is lime. */
function Chat({ t, at, u }: { t: number; at: [number, number, number]; u: number }) {
  const lines: { mine: boolean; text: string }[] = [
    { mine: true, text: 'What’s my balance?' },
    { mine: false, text: '₦182,400.00 · available now' },
    { mine: true, text: 'Thank you' },
  ]
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 * u, fontFamily: SANS }}>
      <div style={{ fontFamily: MONO, fontSize: 15 * u, fontWeight: 600, letterSpacing: '0.12em', color: C.fog }}>YOUR BANK’S ASSISTANT</div>
      {lines.map((l, i) => {
        const p = spring(t, at[i], 3.6, 0.72)
        return (
          <div key={l.text} style={{ alignSelf: l.mine ? 'flex-end' : 'flex-start', maxWidth: '86%', padding: `${12 * u}px ${18 * u}px`, borderRadius: 20 * u, background: l.mine ? '#3a6ff2' : 'rgba(255, 255, 255, 0.14)', color: C.white, fontSize: 24 * u, fontWeight: 500, lineHeight: 1.25, opacity: Math.min(1, p * 2), transform: `translateY(${((1 - p) * 16).toFixed(1)}px)` }}>{l.text}</div>
        )
      })}
    </div>
  )
}

function PhoneChat({ shape, t, times }: P) {
  const { from, until, at } = times.chat
  if (t < from || t > until + 0.4) return null
  const out = 1 - tw(t, until - 0.1, until + 0.3)
  const land = spring(t, from + 0.3, 3.0, 0.76)
  if (shape === 'tall') {
    return (
      <div style={{ position: 'absolute', left: 44, top: 1252, width: 992, boxSizing: 'border-box', padding: 30, borderRadius: 34, background: CARD, boxShadow: SHADOW, opacity: Math.min(1, land * 2) * out }}>
        <Chat t={t} at={at} u={1.3} />
      </div>
    )
  }
  return (
    <div style={{ position: 'absolute', left: 1240, top: 120, width: 440, height: 820, boxSizing: 'border-box', padding: '80px 26px 0', borderRadius: 58, background: CARD, boxShadow: `inset 0 0 0 4px rgba(255, 255, 255, 0.2), ${SHADOW}`, opacity: Math.min(1, land * 2) * out, transform: `translateY(${((1 - land) * 50).toFixed(1)}px) rotate(2deg)` }}>
      <Chat t={t} at={at} u={1.3} />
    </div>
  )
}

/** The cities each coming language is shown around (soft rings, not borders). */
const COMING: { name: string; at: LonLat; side: 1 | -1 }[] = [
  { name: 'Yorùbá', at: CITIES.ibadan, side: -1 },
  { name: 'Igbo', at: CITIES.enugu, side: 1 },
  { name: 'Hausa', at: CITIES.kano, side: 1 },
]

function LanguageMap({ shape, t, times }: P) {
  const { from, until, live, soon } = times.map
  if (t < from || t > until + 0.4) return null
  const on = tw(t, from, from + 0.5, E.out) * (1 - tw(t, until - 0.1, until + 0.3))
  const g = shape === 'wide' ? { x: 170, y: 170, w: 900, list: [1160, 250], u: 1 } : { x: 110, y: 350, w: 860, list: [70, 1270], u: 1.05 }
  const h = g.w * MAP_RATIO
  const u = g.u
  const row = (name: string, tag: string, at: number, isLive: boolean) => {
    const p = spring(t, at, 3.4, 0.74)
    return (
      <div key={name} style={{ display: 'flex', alignItems: 'baseline', gap: 20 * u, opacity: Math.min(1, p * 2), transform: `translateX(${((1 - p) * 30).toFixed(1)}px)` }}>
        <span style={{ fontSize: (isLive ? 84 : 58) * u, fontWeight: 700, letterSpacing: '-0.025em', lineHeight: 1.16, color: isLive ? C.white : C.mist }}>{name}</span>
        <span style={{ fontFamily: MONO, fontSize: 23 * u, fontWeight: 700, letterSpacing: '0.1em', padding: `${6 * u}px ${14 * u}px`, borderRadius: 8, whiteSpace: 'nowrap', background: isLive ? C.lime : 'transparent', color: isLive ? C.void : C.mist, boxShadow: isLive ? 'none' : `inset 0 0 0 2px ${C.fog}` }}>{tag}</span>
      </div>
    )
  }
  return (
    <div style={{ position: 'absolute', left: 0, top: 0, width: STAGE[shape].W, height: STAGE[shape].H, opacity: on, fontFamily: SANS }}>
      <svg width={g.w} height={h} viewBox={`0 0 ${g.w} ${h}`} style={{ position: 'absolute', left: g.x, top: g.y, overflow: 'visible' }}>
        {/* The country lights up from the coast to the north: English and Pidgin are spoken everywhere. */}
        {DOTS.map((d, i) => {
          const lit = tw(t, live + d.north * 0.9, live + d.north * 0.9 + 0.25)
          return <circle key={i} cx={d.x * g.w} cy={d.y * g.w} r={g.w * 0.0074} fill={lit > 0.5 ? C.lime : '#5b6068'} opacity={0.45 + 0.55 * lit} />
        })}
        {COMING.map((c, i) => {
          const [x, y] = place(c.at)
          const p = spring(t, soon[i], 3.2, 0.7)
          const pulse = 1 + 0.06 * Math.sin((t - soon[i]) * 3)
          const r = g.w * 0.085 * p * pulse
          return (
            <g key={c.name} opacity={Math.min(1, p * 2)}>
              <circle cx={x * g.w} cy={y * g.w} r={r} fill="rgba(12, 13, 15, 0.55)" stroke={C.white} strokeWidth={3} strokeDasharray="10 8" />
              <text x={x * g.w} y={y * g.w + g.w * 0.012} textAnchor="middle" fontFamily={SANS} fontSize={g.w * 0.036} fontWeight={700} fill={C.white}>
                {c.name}
              </text>
            </g>
          )
        })}
      </svg>
      <div style={{ position: 'absolute', left: g.list[0], top: g.list[1], display: 'flex', flexDirection: 'column', gap: 6 * u }}>
        {row('English', 'LIVE TODAY', live + 0.1, true)}
        {row('Pidgin', 'LIVE TODAY', live + 0.4, true)}
        <div style={{ height: 22 * u }} />
        {row('Yorùbá', 'COMING SOON', soon[0], false)}
        {row('Igbo', 'COMING SOON', soon[1], false)}
        {row('Hausa', 'COMING SOON', soon[2], false)}
      </div>
    </div>
  )
}

function Trio({ shape, t, times }: P) {
  const { from, until, at } = times.trio
  if (t < from || t > until + 0.4) return null
  const out = 1 - tw(t, until - 0.15, until + 0.25)
  const wide = shape === 'wide'
  const box = wide ? { w: 548, h: 580, at: [[98, 210], [686, 210], [1274, 210]], u: 1.06 } : { w: 960, h: 300, at: [[60, 380], [60, 700], [60, 1020]], u: 1.1 }
  const u = box.u
  const cards = [
    { title: 'Your app', body: <Chat t={at[0] + 9} at={[0, 0, 0]} u={wide ? 1.16 : 0.8} /> },
    { title: 'Your staff', body: <Img src={staticFile('pictures/p8-amaka-desk.png')} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', objectPosition: wide ? '22% 30%' : '20% 22%' }} /> },
    {
      title: 'And now, Assisa',
      body: (
        <div style={{ display: 'flex', flexDirection: wide ? 'column' : 'row', alignItems: wide ? 'flex-start' : 'center', gap: 22 * u }}>
          <Mark size={(wide ? 96 : 84) * u} glow={Math.max(0, 1 - (t - at[2]) / 1.2)} />
          <div style={{ fontFamily: SANS, fontSize: (wide ? 58 : 50) * u, fontWeight: 700, letterSpacing: '-0.03em', color: C.white }}>{WORDS.wetin}</div>
        </div>
      ),
    },
  ]
  return (
    <div style={{ position: 'absolute', left: 0, top: 0, width: STAGE[shape].W, height: STAGE[shape].H, opacity: out }}>
      {cards.map((c, i) => {
        const p = spring(t, at[i], 3.2, 0.7)
        const mine = i === 2
        return (
          <div key={c.title} style={{ position: 'absolute', left: box.at[i][0], top: box.at[i][1], width: box.w, height: box.h, borderRadius: 34, overflow: 'hidden', background: CARD, boxShadow: `${mine ? `inset 0 0 0 4px ${C.lime}, 0 0 90px rgba(228, 242, 34, 0.22), ` : 'inset 0 0 0 2px rgba(255, 255, 255, 0.16), '}${SHADOW}`, opacity: Math.min(1, p * 2), transform: `translateY(${((1 - p) * 44).toFixed(1)}px) scale(${(0.94 + 0.06 * p).toFixed(4)})` }}>
            <div style={{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 92 * u, padding: i === 1 ? 0 : `${30 * u}px ${32 * u}px`, boxSizing: 'border-box', overflow: 'hidden', display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>{c.body}</div>
            <div style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 92 * u, display: 'flex', alignItems: 'center', padding: `0 ${32 * u}px`, background: mine ? C.lime : 'rgba(8, 9, 10, 0.9)', color: mine ? C.void : C.white, fontFamily: SANS, fontSize: 40 * u, fontWeight: 700, letterSpacing: '-0.02em' }}>{c.title}</div>
          </div>
        )
      })}
    </div>
  )
}

export default function BranchScenes(p: P) {
  return (
    <>
      <PhoneChat {...p} />
      <LanguageMap {...p} />
      <Trio {...p} />
    </>
  )
}
