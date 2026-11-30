// Talking naturally (src/features/assistant/natural.ts): varied fixed wordings, an occasional filler,
// and none of it ever touching a value, a confirmation or the safety rules.
import { afterEach, describe, expect, it } from 'vitest'
import { lastSaid, natural, naturally, setNaturalRandom, FILLER_RATE } from '../../src/features/assistant/natural'
import { readback, respond } from '../../src/features/assistant/agent'
import { linesFor, speaking } from '../../src/features/language/lines'
import { isApprovedLine } from '../../src/features/privacy/approvedLines'
import type { AssistedRequest, FieldValue } from '../../src/types'

/** A small seeded random source (mulberry32), so a run is the same every time. */
function seeded(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
afterEach(() => setNaturalRandom(() => 0))

const first = (text: string) => (text.match(/[\p{L}'’-]+/u)?.[0] ?? '').toLowerCase()
const ALL_FILLERS = new Set(['Mm-hmm.', 'Hmm…', 'Well…', 'I see.', 'Ehen.'])
const NOTED_FILLERS = linesFor('en').natural.fillers.noted
// (A filler's own word may also open a plain line, "Okay.": only the fillers proper are counted.)
const startsWithFiller = (text: string) => [...ALL_FILLERS].some((f) => text.startsWith(f))

const v = (value: string): FieldValue => ({ value, source: 'customer', at: 1 })
const req = (phase: AssistedRequest['phase'], values: AssistedRequest['values'], asking: AssistedRequest['asking'] = null, chat: AssistedRequest['chat'] = []) =>
  ({ phase, values, asking, chat, audit: [], version: 3, confirmedVersion: 3 }) as unknown as AssistedRequest

describe('her pools of lines', () => {
  it('every situation has several fixed lines, in English and in Pidgin, all approved for her voice', () => {
    for (const language of ['en', 'pcm'] as const) {
      const n = linesFor(language).natural
      for (const situation of ['noted', 'corrected', 'declined', 'empathy', 'understood', 'clarify', 'transition'] as const) {
        expect(n[situation].length, `${language} ${situation}`).toBeGreaterThanOrEqual(3)
        for (const line of n[situation]) {
          expect(isApprovedLine(line), line).toBe(true)
          expect(line).not.toMatch(/\bAI\b/)
        }
      }
      for (const f of Object.values(n.fillers).flat()) expect(isApprovedLine(f), f).toBe(true)
    }
  })

  it('never opens the way her last message did, and never says one line twice in a reply', () => {
    setNaturalRandom(seeded(7))
    let previous = ''
    for (let i = 0; i < 200; i++) {
      const said = naturally(previous, () => [natural('noted'), natural('noted')])
      expect(first(said[0])).not.toBe(first(previous))
      expect(said[0]).not.toBe(said[1])
      previous = said.join(' ')
    }
  })

  it('fillers come about one turn in four where they fit, never twice running, and never on a correction or for someone upset', () => {
    setNaturalRandom(seeded(42))
    let previous = ''
    let filled = 0
    const turns = 2000
    for (let i = 0; i < turns; i++) {
      const line = naturally(previous, () => natural('noted', { filler: true }))
      if (NOTED_FILLERS.includes(line)) {
        filled++
        expect(first(previous) === first(line), `${previous} → ${line}`).toBe(false)
      }
      previous = line
    }
    expect(filled / turns).toBeGreaterThan(FILLER_RATE - 0.08)
    expect(filled / turns).toBeLessThan(FILLER_RATE + 0.08)
    for (let i = 0; i < 300; i++) {
      expect(startsWithFiller(naturally('', () => natural('corrected', { filler: true })))).toBe(false)
      expect(startsWithFiller(naturally('', () => natural('empathy', { filler: true })))).toBe(false)
    }
  })

  it('the same random source gives the same words (deterministic under test)', () => {
    const run = () => {
      setNaturalRandom(seeded(3))
      return Array.from({ length: 30 }, () => naturally('', () => natural('understood', { filler: true })))
    }
    expect(run()).toEqual(run())
  })
})

describe('in the conversation, with fillers as likely as they can be', () => {
  // The highest number: always a filler where one is allowed, so any place that wrongly allows one shows.
  const always = () => setNaturalRandom(() => 0.99)
  const full = {
    customerName: v('Oyerinde Emmanuel'),
    complaintType: v('Transfer not received'),
    amount: v('250000'),
    txnDate: v('2026-10-31'),
    channel: v('Mobile app'),
    txnRef: { value: '', source: 'customer' as const, skipped: true, at: 1 },
    resolution: v('Refund or reverse it'),
    txnType: v('Transfer'),
    phone: v('0902 044 5004'),
    email: v('emmanueltosin@gmail.com'),
    address: v('27 Ojodu Bridge, Abeokuta'),
    accountNumber: v('0100984302'),
  }

  it('no filler on the read-back, a confirmation or a corrected value', () => {
    always()
    expect(startsWithFiller(readback(full).say[0])).toBe(false)
    const corrected = respond(req('readback', full), 'No, the amount is 200,000')
    expect(startsWithFiller(corrected.say.join(' '))).toBe(false)
    expect(corrected.values?.[0]).toMatchObject({ key: 'amount', value: { value: '200000' } })
    const yes = respond(req('readback', full), 'Yes')
    expect(yes.confirm).toBe(true)
    expect(yes.say.join(' ')).not.toMatch(/^(Mm-hmm|Hmm|Well|Right\.|I see)/)
  })

  it('no filler on noting an amount (it must be heard precisely); one may open noting a plain choice', () => {
    always()
    const amount = respond(req('ask', { customerName: v('Ada Eze') }, { key: 'amount', mode: 'ask' }), '50,000 naira')
    expect(startsWithFiller(amount.say[0])).toBe(false)
    expect(amount.say[0]).toMatch(/I’ve noted ₦50,000\.$/)
    const channel = respond(req('ask', { customerName: v('Ada Eze') }, { key: 'channel', mode: 'ask' }), 'Mobile app')
    expect(channel.say[0]).toMatch(/^(Mm-hmm|Right|I see)\. I’ve noted Mobile app\.$/)
  })

  it('a plain yes still confirms, and a PIN is still taken out, whatever she says around it', () => {
    always()
    expect(respond(req('readback', full), 'Yes').confirm).toBe(true)
    expect(respond(req('readback', full), 'Yes, maybe').confirm).not.toBe(true)
    const pin = respond(req('ask', { customerName: v('Ada Eze') }, { key: 'amount', mode: 'ask' }), 'my PIN is 4321, it was 50,000 naira')
    expect(pin.customerText).not.toContain('4321')
    expect(pin.removed?.count).toBeGreaterThan(0)
  })

  it('her varied openers in Pidgin are Pidgin', () => {
    always()
    const t = speaking('pcm', () => respond({ ...req('ask', { customerName: v('Ada Eze') }, { key: 'channel', mode: 'ask' }), language: 'pcm' } as AssistedRequest, 'Mobile app'))
    expect(t.say[0]).toMatch(/^(Mm-hmm|Ehen|I see)\. I don write Mobile app\.$/)
  })

  it('reads her last message from the conversation', () => {
    expect(lastSaid({ chat: [{ id: 1, from: 'assistant', text: 'Okay.', at: 1 }, { id: 2, from: 'customer', text: 'hi', at: 2 }] } as AssistedRequest)).toBe('Okay.')
  })
})
