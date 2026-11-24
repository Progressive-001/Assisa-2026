// Everything a people-led film draws over its pictures: the clock in the corner, who each person is
// and what they say, the large headlines, the form filling itself beside Assisa's screen, what
// reaches customer care, the message on the phone, and the close. All words are drawn here, never in
// a picture, so they are sharp and correct. Each scene takes the story it is playing (story.ts).
import { useLayoutEffect, useRef } from 'react'
import { E, spring, tw } from '../film/light'
import { Mark } from '../film/Tablet'
import { drawForm, FORM_H, FORM_W, type FormState } from '../parts/formCanvas'
import { C, MONO, SANS } from '../theme'
import { Screen, SCREEN_H, SCREEN_W } from './Screen'
import { STAGE } from './shots'
import { span, voiceLevel, WORDS, type Shape, type Story } from './story'

type P = { story: Story; shape: Shape; t: number }
const lin = (x: number) => x
const DARK = 'rgba(8, 9, 10, 0.82)'
const SHADOW = '0 14px 40px rgba(0, 0, 0, 0.38)'
/** Type is a little larger in the tall film, which is watched on a phone. */
const unit = (shape: Shape) => (shape === 'tall' ? 1.16 : 1)
const letters = (text: string, p: number) => text.slice(0, Math.round(text.length * p))

// ───────────────────────────────────────── The clock, and the small facts beside it
export function Clock({ story, shape, t }: P) {
  const u = unit(shape)
  if (!story.clock) return null
  const until = story.clockOut ?? story.end
  const on = tw(t, 0.3, 0.8) * (1 - tw(t, until - 0.1, until + 0.3))
  if (on <= 0) return null
  const face = story.clock(t)
  const [x, y] = shape === 'wide' ? [60, 50] : [50, 118]
  return (
    <div style={{ position: 'absolute', left: x, top: y, padding: `${9 * u}px ${22 * u}px`, borderRadius: 40, background: DARK, fontFamily: SANS, fontSize: 36 * u, fontWeight: 650, color: face.amber ? '#f2b54a' : C.white, opacity: on, whiteSpace: 'nowrap' }}>
      <span style={{ fontFamily: MONO, fontSize: 17 * u, fontWeight: 600, letterSpacing: '0.1em', opacity: 0.6, marginRight: 10 * u }}>{face.day}</span>
      {face.text}
    </div>
  )
}

export function Facts({ story, shape, t }: P) {
  const u = unit(shape)
  const f = story.facts.find((x) => t >= x.from - 0.05 && t < x.to + 0.3)
  if (!f) return null
  const on = tw(t, f.from, f.from + 0.35, E.out) * (1 - tw(t, f.to, f.to + 0.25))
  const [right, y] = shape === 'wide' ? [60, 56] : [50, 124]
  return (
    <div style={{ position: 'absolute', right, top: y, padding: `${11 * u}px ${22 * u}px`, borderRadius: 14, background: DARK, fontFamily: MONO, fontSize: shape === 'wide' ? 28 : 22 * u, fontWeight: 600, color: C.mist, opacity: on, transform: `translateY(${((1 - on) * -10).toFixed(1)}px)`, whiteSpace: 'nowrap' }}>
      <b style={{ color: C.lime }}>{f.text[0]}</b> · {f.text[1]}
    </div>
  )
}

// ───────────────────────────────────────── Who each person is, and what they say
export function People({ story, shape, t }: P) {
  const u = shape === 'wide' ? 1.28 : 1.16
  return (
    <>
      {story.people.map((p) => {
        const [, to] = span(story, p.shot)
        if (t < p.at - 0.05 || t > to + 0.3) return null
        const out = 1 - tw(t, to - 0.15, to + 0.2)
        const tag = spring(t, p.at, 3.4, 0.74)
        const say = spring(t, p.sayAt ?? p.at + 0.45, 3.4, 0.7)
        const long = (p.say ?? '').length > 44
        const spot = p[shape]
        return (
          <div key={`${p.shot}-${p.name}`} style={{ opacity: out }}>
            <div style={{ position: 'absolute', left: spot.tag[0], top: spot.tag[1], padding: `${14 * u}px ${24 * u}px`, borderRadius: 18, background: 'rgba(8, 9, 10, 0.86)', boxShadow: SHADOW, fontFamily: SANS, fontSize: 30 * u, fontWeight: 700, lineHeight: 1.35, color: C.white, whiteSpace: 'nowrap', opacity: Math.min(1, tag * 2), transform: `translateY(${((1 - tag) * 18).toFixed(1)}px)` }}>
              {p.name}
              <div style={{ fontFamily: MONO, fontSize: 16 * u, fontWeight: 600, letterSpacing: '0.1em', color: C.lime }}>{p.role}</div>
            </div>
            {p.say && spot.say && (
              <div style={{ position: 'absolute', left: spot.say[0], top: spot.say[1], padding: `${16 * u}px ${28 * u}px`, borderRadius: p.said ? 44 : 26, background: p.said ? 'rgba(8, 9, 10, 0.88)' : C.white, boxShadow: SHADOW, fontFamily: SANS, fontSize: 30 * u, fontWeight: p.said ? 500 : 600, color: p.said ? C.white : '#15171a', lineHeight: 1.3, whiteSpace: long ? 'normal' : 'nowrap', maxWidth: long ? (shape === 'wide' ? 1040 : 900) : undefined, opacity: Math.min(1, say * 2), transformOrigin: '0 100%', transform: `scale(${(0.86 + 0.14 * say).toFixed(4)})` }}>{p.say}</div>
            )}
          </div>
        )
      })}
    </>
  )
}

// ───────────────────────────────────────── Two lines of large type, over a dimmed picture
export function Headlines({ story, shape, t }: P) {
  const { W, H, win } = STAGE[shape]
  const size = shape === 'wide' ? 124 : 94
  const top = win.y + win.h / 2 - size * 1.25
  return (
    <>
      {story.headlines.map((h) => {
        const dim = tw(t, h.at[0] - 0.25, h.at[0] + 0.35) * (1 - tw(t, h.until - 0.25, h.until + 0.3))
        if (dim <= 0) return null
        return (
          <div key={h.lines[0]} style={{ position: 'absolute', left: 0, top: 0, width: W, height: H, opacity: Math.min(1, dim * 1.2) }}>
            <div style={{ position: 'absolute', inset: 0, background: 'rgba(14, 16, 19, 0.66)' }} />
            {h.lines.map((text, i) => {
              const p = tw(t, h.at[i], h.at[i] + 0.5, E.out)
              return (
                <div key={text} style={{ position: 'absolute', left: 0, width: W, top: top + i * size * 1.16, height: size * 1.3, overflow: 'hidden', textAlign: 'center' }}>
                  <div style={{ fontFamily: SANS, fontSize: size, fontWeight: 700, letterSpacing: '-0.03em', lineHeight: 1.2, color: i ? C.lime : C.white, transform: `translateY(${((1 - p) * 105).toFixed(1)}%)`, opacity: Math.min(1, p * 3) }}>{text}</div>
                </div>
              )
            })}
          </div>
        )
      })}
    </>
  )
}

// ───────────────────────────────────────── She says it, and the form fills itself
function formAt(story: Story, t: number): FormState {
  const { fill: f, details, confirmed } = story.form
  const inside = (s: readonly [number, number]) => t >= s[0] - 0.05 && t < s[1] + 0.05
  return {
    name: letters(details.name, tw(t, f.name[0], f.name[1], lin)),
    account: details.account.slice(0, Math.floor(tw(t, f.account[0], f.account[1], lin) * 10 + 0.5)),
    amount: letters(details.amount, tw(t, f.amount[0], f.amount[1], lin)),
    story: letters(story.form.story, tw(t, f.words[0], f.words[1], lin)),
    storyFull: story.form.story,
    transferTick: tw(t, f.tick[0], f.tick[1], lin),
    refundTick: 0,
    confirmed: 0,
    active: inside(f.name) ? 'name' : inside(f.account) ? 'account' : inside(f.tick) ? 'complaint' : inside(f.amount) ? 'amount' : inside(f.words) ? 'story' : undefined,
    check: tw(t, confirmed - 0.3, confirmed + 0.05, lin),
  }
}

/** The paper form, drawn by the same code as the first film's sheet; redrawn only when what is written changes. */
function Sheet({ form, scale }: { form: FormState; scale: number }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const drawn = useRef('')
  useLayoutEffect(() => {
    const now = JSON.stringify(form)
    if (ref.current && drawn.current !== now) {
      drawn.current = now
      drawForm(ref.current, form)
    }
  }, [form])
  return <canvas ref={ref} style={{ display: 'block', width: FORM_W * scale, height: FORM_H * scale }} />
}

/** Where each answer is on the form (form units, down the page). */
const ROW_AT = { name: 357, account: 475, complaint: 640, amount: 770, story: 900, declaration: 1258 }
const ROW: Partial<Record<NonNullable<FormState['active']>, number>> = ROW_AT

export function FormScene({ story, shape, t }: P) {
  const f = story.form
  const [from, to] = span(story, f.shot)
  if (t < from - 0.05 || t > to + 0.5) return null
  const u = shape === 'wide' ? 1.14 : 1.16
  const on = tw(t, from + 0.1, from + 0.6, E.out) * (1 - tw(t, to - 0.05, to + 0.35))
  // Her screen on one side; beside it the form, close enough to read every answer as it lands.
  const g = shape === 'wide' ? { card: [64, 150, 0.9], chip: [64, 724, 720], sheet: [838, 36, 1.02, 936] } : { card: [56, 214, 0.7], chip: [56, 660, 900], sheet: [50, 846, 0.957, 1050] }
  const form = formAt(story, t)
  // What Assisa is asking now, and what the customer has just answered.
  const asking = [...f.asks].reverse().find((a) => t >= a.at - 0.15) ?? f.asks[0]
  const said = f.says.find((x) => t >= x.at && t < x.until)
  const heard = said ? spring(t, said.at, 3.4, 0.7) : 0
  const sent = t >= f.confirmed + 0.1
  // It pops out of her screen: small and beside it, then full size.
  const pop = spring(t, from + 0.25, 2.8, 0.6)
  // The page travels down the form as it is filled, from the letterhead to the declaration, so the
  // answer being written is always in view (and clear of the caption at the foot of the frame).
  const seen = g.sheet[3] / g.sheet[2] - (shape === 'wide' ? 50 : 160)
  const lowest = FORM_H - g.sheet[3] / g.sheet[2]
  const stops: [number, number][] = [
    [f.fill.account[0], ROW_AT.account],
    [f.fill.tick[0], ROW_AT.complaint],
    [f.fill.amount[0], ROW_AT.amount],
    [f.fill.words[0], ROW_AT.story + 45],
    [f.yes - 0.2, ROW_AT.declaration],
  ]
  let top = 64
  for (const [at, row] of stops) {
    const want = Math.min(lowest, Math.max(64, row - seen * 0.45))
    if (want > top) top += (want - top) * tw(t, at - 0.3, at + 0.35, E.inOut)
  }
  // The line of her voice, from her words to the answer being written.
  const row = (form.active && ROW[form.active]) ?? null
  const chipRight = g.chip[0] + (shape === 'wide' ? 700 : 880)
  const target: [number, number] | null = row === null ? null : [g.sheet[0] + 74 * g.sheet[2], g.sheet[1] + (row - top) * g.sheet[2]]
  const start: [number, number] = [chipRight, g.chip[1] + 60 * u]
  const { W, H } = STAGE[shape]
  return (
    <div style={{ position: 'absolute', left: 0, top: 0, width: W, height: H, opacity: on }}>
      {/* The paper form. */}
      <div style={{ position: 'absolute', left: g.sheet[0], top: g.sheet[1], width: FORM_W * g.sheet[2], height: g.sheet[3], overflow: 'hidden', borderRadius: 16, transformOrigin: shape === 'wide' ? '-12% 34%' : '30% -18%', transform: `scale(${(0.5 + 0.5 * pop).toFixed(4)})`, boxShadow: '0 0 0 3px rgba(228, 242, 34, 0.7), 0 0 80px rgba(228, 242, 34, 0.2), 0 50px 120px rgba(0, 0, 0, 0.6)', opacity: Math.min(1, pop * 2.5) }}>
        <div style={{ transform: `translateY(${(-top * g.sheet[2]).toFixed(1)}px)` }}>
          <Sheet form={form} scale={g.sheet[2]} />
        </div>
      </div>
      {/* Assisa's screen. */}
      <div style={{ position: 'absolute', left: g.card[0], top: g.card[1], width: SCREEN_W * g.card[2], height: SCREEN_H * g.card[2], borderRadius: 30 * g.card[2], overflow: 'hidden', boxShadow: '0 40px 100px rgba(0, 0, 0, 0.5), 0 0 90px rgba(228, 242, 34, 0.16)' }}>
        <div style={{ width: SCREEN_W, height: SCREEN_H, transformOrigin: '0 0', transform: `scale(${g.card[2]})` }}>
          <Screen words={asking.words} sub={asking.sub ?? 'Say it in your own words'} status={sent ? 'Sent to customer care' : 'Listening'} level={voiceLevel(story, t)} t={t} />
        </div>
      </div>
      {/* What she says, answer by answer. */}
      {said && (
        <div key={said.at} style={{ position: 'absolute', left: g.chip[0], top: g.chip[1], maxWidth: g.chip[2], padding: `${20 * u}px ${34 * u}px`, borderRadius: 44, background: 'rgba(8, 9, 10, 0.88)', boxShadow: SHADOW, fontFamily: SANS, fontSize: 32 * u, fontWeight: 500, lineHeight: 1.3, color: C.white, opacity: Math.min(1, heard * 2) * (1 - tw(t, said.until - 0.3, said.until - 0.05)), transformOrigin: '0 50%', transform: `scale(${(0.86 + 0.14 * heard).toFixed(4)})` }}>
          “{said.text}”{said.yes && t >= f.confirmed && <span style={{ color: C.ok, marginLeft: 16 * u, fontWeight: 700, whiteSpace: 'nowrap' }}>✓ Confirmed</span>}
        </div>
      )}
      {/* In the tall film the form is right under her words: the glowing box says enough. */}
      {target && said && !said.yes && shape === 'wide' && (
        <svg viewBox={`0 0 ${W} ${H}`} style={{ position: 'absolute', left: 0, top: 0, width: W, height: H }}>
          {(['#15171a', C.lime] as const).map((stroke, i) => (
            <path key={stroke} d={`M ${start[0]} ${start[1]} C ${(start[0] + target[0]) / 2} ${start[1]}, ${(start[0] + target[0]) / 2} ${target[1]}, ${target[0]} ${target[1]}`} fill="none" stroke={stroke} strokeWidth={i ? 5 : 9} strokeLinecap="round" opacity={i ? 1 : 0.7} />
          ))}
          <circle cx={target[0]} cy={target[1]} r={9} fill={C.lime} />
        </svg>
      )}
    </div>
  )
}

// ───────────────────────────────────────── What reaches customer care
export function CareCard({ story, shape, t }: P) {
  const care = story.care
  if (!care) return null
  const [from, to] = span(story, care.shot)
  if (t < from || t > to + 0.4) return null
  const u = shape === 'wide' ? 1.12 : 1.16
  const land = spring(t, care.land, 3.2, 0.74)
  const out = 1 - tw(t, to - 0.1, to + 0.3)
  const g = shape === 'wide' ? { x: 960, y: 130, w: 880, row: 196 } : { x: 44, y: 1248, w: 992, row: 132 }
  return (
    <div style={{ position: 'absolute', left: g.x, top: g.y, width: g.w, boxSizing: 'border-box', padding: `${26 * u}px ${30 * u}px ${12 * u}px`, borderRadius: 30, background: 'linear-gradient(160deg, #1c1e22, #0c0d0e)', boxShadow: 'inset 0 0 0 1.5px rgba(255, 255, 255, 0.14), 0 40px 110px rgba(0, 0, 0, 0.5)', fontFamily: SANS, opacity: Math.min(1, land * 2) * out, transform: `translateY(${((1 - land) * 40).toFixed(1)}px)` }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', fontFamily: MONO, fontSize: 19 * u, letterSpacing: '0.14em', color: C.fog }}>
        <span>CUSTOMER CARE · NEW COMPLAINTS</span>
        <span style={{ color: C.lime }}>9:15</span>
      </div>
      {care.complaints.map((c, i) => {
        const p = spring(t, care.rows[i], 3.6, 0.72)
        return (
          <div key={c.title} style={{ height: g.row, display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderTop: i ? '1px solid rgba(255, 255, 255, 0.1)' : 'none', opacity: Math.min(1, p * 2), transform: `translateX(${((1 - p) * -50).toFixed(1)}px)` }}>
            <div>
              <div style={{ fontSize: 36 * u, fontWeight: 700, letterSpacing: '-0.02em', color: C.white }}>{c.title}</div>
              <div style={{ marginTop: 2, fontSize: 23 * u, color: C.mist }}>
                {c.who} · {c.amount}
              </div>
              <div style={{ marginTop: 4, fontSize: 20 * u, fontWeight: 600, color: C.ok }}>✓ Complete · ✓ Confirmed by the customer</div>
            </div>
            <span style={{ flex: 'none', padding: `${10 * u}px ${20 * u}px`, borderRadius: 30, background: C.lime, color: C.void, fontSize: 21 * u, fontWeight: 700, whiteSpace: 'nowrap' }}>Ready to review</span>
          </div>
        )
      })}
    </div>
  )
}

// ───────────────────────────────────────── Later: the bank reaches her
export function PhoneNote({ story, shape, t }: P) {
  if (!story.phone) return null
  const [from, to] = span(story, story.phone.shot)
  if (t < from || t > to + 0.4) return null
  const u = unit(shape)
  const out = 1 - tw(t, to - 0.1, to + 0.3)
  const note = spring(t, story.phone.notify, 3.4, 0.7)
  const message = (
    <div style={{ padding: `${18 * u}px ${22 * u}px`, borderRadius: 22, background: 'rgba(255, 255, 255, 0.14)', opacity: Math.min(1, note * 2), transform: `translateY(${((1 - note) * -26).toFixed(1)}px)` }}>
      <div style={{ fontFamily: MONO, fontSize: 16 * u, letterSpacing: '0.12em', color: C.mist }}>SANDBOX BANK · now</div>
      <div style={{ marginTop: 6, fontSize: 29 * u, fontWeight: 650, lineHeight: 1.22, color: C.white }}>We have reviewed your complaint</div>
      <div style={{ marginTop: 6, fontFamily: MONO, fontSize: 17 * u, color: C.fog }}>CMP-SBX-482915</div>
    </div>
  )
  if (shape === 'tall') {
    const land = spring(t, from + 0.3, 3.2, 0.74)
    return (
      <div style={{ position: 'absolute', left: 44, top: 1252, width: 992, boxSizing: 'border-box', padding: 26, borderRadius: 34, background: 'linear-gradient(160deg, #1c1e22, #0c0d0e)', boxShadow: `inset 0 0 0 3px ${C.lime}, 0 40px 100px rgba(0, 0, 0, 0.5)`, fontFamily: SANS, opacity: Math.min(1, land * 2) * out }}>
        <div style={{ marginBottom: 16, fontSize: 30, color: C.fog }}>
          Wednesday <b style={{ color: C.white, fontWeight: 600 }}>2:30</b>
        </div>
        {message}
      </div>
    )
  }
  const land = spring(t, from + 0.3, 3.0, 0.76)
  return (
    <div style={{ position: 'absolute', left: 150, top: 130, width: 420, height: 800, boxSizing: 'border-box', padding: '70px 24px 0', borderRadius: 58, background: 'linear-gradient(160deg, #1c1e22, #0c0d0e)', boxShadow: `inset 0 0 0 4px ${C.lime}, 0 40px 110px rgba(0, 0, 0, 0.55)`, fontFamily: SANS, textAlign: 'center', opacity: Math.min(1, land * 2) * out, transform: `translateY(${((1 - land) * 50).toFixed(1)}px) rotate(-2deg)` }}>
      <div style={{ fontSize: 28, color: C.fog }}>Wednesday</div>
      <div style={{ fontSize: 118, fontWeight: 500, lineHeight: 1.1, color: C.white }}>2:30</div>
      <div style={{ marginTop: 60, textAlign: 'left' }}>{message}</div>
    </div>
  )
}

// ───────────────────────────────────────── The close
export function Close({ story, shape, t }: P) {
  const c = story.close
  if (t < c.at) return null
  const { W, H } = STAGE[shape]
  const g = shape === 'wide' ? { mark: 150, word: 150, top: 250, tag: 92, tagTop: 500, pill: 800 } : { mark: 150, word: 150, top: 560, tag: 96, tagTop: 860, pill: 1220 }
  const dim = tw(t, c.at, c.at + 0.5)
  const settle = spring(t, c.mark, 3.4, 0.58)
  const word = tw(t, c.mark + 0.12, c.mark + 0.55, E.out)
  const pill = spring(t, c.pill, 3.8, 0.62)
  return (
    <div style={{ position: 'absolute', left: 0, top: 0, width: W, height: H }}>
      <div style={{ position: 'absolute', inset: 0, background: 'rgba(12, 13, 15, 0.5)', opacity: dim }} />
      <div style={{ position: 'absolute', left: 0, width: W, top: g.top, display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 36 }}>
        <div style={{ transform: `scale(${(1.14 - 0.14 * settle).toFixed(4)})`, opacity: Math.min(1, settle * 3) }}>
          <Mark size={g.mark} glow={Math.max(0, 1 - (t - c.mark) / 0.9)} />
        </div>
        <div style={{ fontFamily: SANS, fontSize: g.word, fontWeight: 700, letterSpacing: '-0.02em', lineHeight: 1.2, color: C.white, clipPath: `inset(0 ${((1 - word) * 100).toFixed(1)}% 0 0)` }}>Assisa</div>
      </div>
      {WORDS.tag.map((text, i) => {
        const p = tw(t, c.tags[i], c.tags[i] + 0.5, E.out)
        return (
          <div key={text} style={{ position: 'absolute', left: 0, width: W, top: g.tagTop + i * g.tag * 1.18, height: g.tag * 1.3, overflow: 'hidden', textAlign: 'center' }}>
            <div style={{ fontFamily: SANS, fontSize: g.tag, fontWeight: i ? 700 : 600, letterSpacing: '-0.02em', lineHeight: 1.2, color: i ? C.lime : C.white, transform: `translateY(${((1 - p) * 105).toFixed(1)}%)` }}>{text}</div>
          </div>
        )
      })}
      {t >= c.pill && (
        <>
          <div style={{ position: 'absolute', left: W / 2 - 170, top: g.pill, width: 340, height: 84, borderRadius: 42, display: 'grid', placeItems: 'center', background: C.lime, color: C.void, fontFamily: SANS, fontSize: 32, fontWeight: 700, transform: `scale(${(0.8 + 0.2 * pill).toFixed(4)})`, opacity: Math.min(1, pill * 2.5), boxShadow: '0 0 70px rgba(228, 242, 34, 0.28)' }}>Try the demo</div>
          <div style={{ position: 'absolute', left: 0, width: W, top: g.pill + 108, textAlign: 'center', fontFamily: SANS, fontSize: 25, color: C.mist, opacity: tw(t, c.pill + 0.25, c.pill + 0.7) }}>Preparing its first pilot</div>
        </>
      )}
    </div>
  )
}

// ───────────────────────────────────────── The narrator's words
export function Captions({ story, shape, t }: P) {
  const { W } = STAGE[shape]
  const line = story.narration.find((l) => t >= l.from - 0.08 && t < l.to + 0.3)
  // Lines that are on screen in large type need no caption.
  if (!line || story.big.includes(line.id)) return null
  const size = shape === 'wide' ? 38 : 42
  const y = shape === 'wide' ? 1000 : 1826
  const on = tw(t, line.from - 0.08, line.from + 0.1) * (1 - tw(t, line.to + 0.12, line.to + 0.3))
  return (
    <div style={{ position: 'absolute', left: 0, width: W, top: y - size * 2, height: size * 4, display: 'grid', placeItems: 'center', opacity: on }}>
      <span style={{ maxWidth: W - (shape === 'wide' ? 240 : 110), padding: `${Math.round(size * 0.3)}px ${Math.round(size * 0.7)}px`, borderRadius: size * 0.5, background: 'rgba(8, 9, 10, 0.72)', fontFamily: SANS, fontSize: size, fontWeight: 500, lineHeight: 1.25, letterSpacing: '-0.01em', color: C.white, textAlign: 'center' }}>{story.script[line.id]}</span>
    </div>
  )
}
