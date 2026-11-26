// Two things seen at /try in a browser on 26 Nov 2026.
//
// 1. In a made-up situation, a visitor who TYPES their own sentence (instead of tapping the
//    situation's) is then asked how much and when, and there was no made-up answer to tap for those:
//    the "Tap to answer" suggestion was there for the person's details only. The visitor is never
//    left without a suggested answer now. And an answer tapped for an earlier question could be sent
//    a second time, as the answer to a later one, when the conversation came back on the screen.
//
// 2. Where a PIN was taken out of what they typed, their own message read "[removed: secret]". It
//    now reads "[removed for your safety]", in the language of the conversation; what is kept on the
//    record still says which kind of thing was removed.
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import type { AssistedRequest } from '../../src/types'
import { kioskStart, quickReplies, respond } from '../../src/features/assistant/agent'
import { redact } from '../../src/features/assistant/understand'
import { answerFor, askedDetail, madeUpDetails } from '../../src/features/guest/kioskDemo'
import { outboxDue, type Outbox } from '../../src/features/guest/outbox'
import { lineFor, SCENARIOS, storyFor, type Scenario } from '../../src/features/guest/scenarios'
import { speaking } from '../../src/features/language/lines'
import { EN } from '../../src/features/language/lines/en'
import { PCM } from '../../src/features/language/lines/pcm'
import { removedKindly } from '../../src/features/language/removed'
import { applyTurn } from '../../src/features/request/requestOps'

function start(language: 'en' | 'pcm'): AssistedRequest {
  const blank = {
    id: 'AR-NEXT', workflowId: 'txn-complaint', branch: 'Demo', staffName: 'Guest demo', createdAt: Date.now(), status: 'draft', phase: 'greet', asking: null, chat: [],
    notice: null, identity: { state: 'not-checked' }, narrative: '', quarantined: 0, values: {}, version: 0, confirmedVersion: null, handoff: 'print', idempotencyKey: 'next-key', audit: [],
    channel: 'kiosk', ...(language === 'pcm' ? { language } : {}),
  } as AssistedRequest
  return speaking(language, () => applyTurn(blank, kioskStart('text-touch')))
}

/**
 * The whole demo conversation for a situation, the visitor tapping whatever is offered: the made-up
 * answer above the typing box when there is one, else the first answer under her question. At the
 * story they say `story` (the situation's own sentence, or one they typed). Every question on the
 * way must offer something to tap. Returns the questions that had a made-up answer.
 */
function play(s: Scenario, language: 'en' | 'pcm', story: string): { end: AssistedRequest; tapped: string[] } {
  let r = start(language)
  const tapped: string[] = []
  for (let turn = 0; turn < 40 && r.phase !== 'readback'; turn++) {
    const where = `${s.id}/${language}: ${r.phase}${r.asking ? ` ${r.asking.key} (${r.asking.mode})` : ''}`
    const chip = askedDetail(r, s)
    const replies = quickReplies(r)
    const say = r.phase === 'story' ? story : chip ? answerFor(chip) : replies[0]
    expect(say, `nothing to tap at ${where}`).toBeTruthy()
    if (chip && r.phase !== 'story') tapped.push(chip.label)
    r = speaking(language, () => applyTurn(r, respond(r, say)))
  }
  return { end: r, tapped }
}

/** A sentence of the visitor's own for each situation: what happened, but not how much or when. */
const OWN: Record<string, { en: string; pcm: string }> = {
  transfer: { en: 'I sent money to my brother and he never received it', pcm: 'I send money give my brother but e never reach am' },
  twice: { en: 'They debited me twice at the supermarket', pcm: 'Dem debit me two times for supermarket' },
  atm: { en: 'The ATM did not give me cash but my account was debited', pcm: 'The ATM no give me cash but dem debit my account' },
  unknown: { en: 'Money left my account and I did not authorise it', pcm: 'Dem remove money for my account and I no do am' },
}

describe('a made-up situation always has the next answer to tap', () => {
  for (const s of SCENARIOS) {
    for (const language of ['en', 'pcm'] as const) {
      it(`“${s.title}” (${language}): typing their own sentence, every later question still has an answer to tap`, () => {
        const { end, tapped } = play(s, language, OWN[s.id][language])
        expect(end.phase).toBe('readback')
        // They were asked how much and when, and each had its made-up answer.
        expect(tapped).toContain('Amount')
        expect(tapped).toContain('Date')
        // And the made-up answers were understood as the situation's own.
        expect(end.values.amount?.value).toBe(s.amount.replace(/\D/g, ''))
        expect(end.values.txnDate?.value).toMatch(/^\d{4}-\d{2}-\d{2}$/)
      })

      it(`“${s.title}” (${language}): tapping the situation’s sentence works as before`, () => {
        const { end, tapped } = play(s, language, lineFor(s, language))
        expect(end.phase).toBe('readback')
        expect(tapped).toEqual(expect.arrayContaining(['Name', 'Account', 'Phone', 'Email', 'Address']))
        expect(end.values.amount?.value).toBe(s.amount.replace(/\D/g, ''))
      })
    }
  }

  it('the made-up day and amount are the ones in the situation’s story', () => {
    for (const s of SCENARIOS) {
      expect(s.story.toLowerCase()).toContain(s.when.toLowerCase())
      expect(storyFor(s, 'pcm').toLowerCase()).toContain(s.when.toLowerCase())
      expect(madeUpDetails(s).map((d) => d.label)).toEqual(['Name', 'Email', 'Phone', 'Account', 'Address', 'Date', 'Amount'])
      expect(madeUpDetails(s).find((d) => d.label === 'Amount')?.value).toBe(s.amount)
    }
  })

  it('the answer offered is for the question asked', () => {
    const at = (key: string) => ({ ...start('en'), phase: 'ask', asking: { key, mode: 'ask' } }) as AssistedRequest
    const s = SCENARIOS[1]
    expect(askedDetail(at('amount'), s)).toEqual({ label: 'Amount', value: '₦18,500' })
    expect(askedDetail(at('txnDate'), s)).toEqual({ label: 'Date', value: 'Monday' })
    // A question with answers of its own under it has no second suggestion above the box.
    expect(askedDetail(at('complaintType'), s)).toBeUndefined()
    expect(quickReplies(at('complaintType')).length).toBeGreaterThan(1)
  })
})

describe('an answer tapped earlier is never sent again', () => {
  const tap = (id: number, at: number, text = '0803 123 4567'): Outbox => ({ text, id, at })

  it('it is sent once, for the question it was tapped for', () => {
    expect(outboxDue(tap(1, 10), 0, 10, true)).toBe(true)
    // Sent: not again.
    expect(outboxDue(tap(1, 10), 1, 10, true)).toBe(false)
  })

  it('tapped while Assisa is still talking: it waits for her to finish, then goes', () => {
    expect(outboxDue(tap(2, 14), 1, 14, false)).toBe(false)
    expect(outboxDue(tap(2, 14), 1, 14, true)).toBe(true)
  })

  it('the conversation comes back on the screen after “Are you still there?”: the old tap stays where it was', () => {
    // The phone number was tapped at message 10 and sent. The conversation has moved on to message
    // 16 (she is asking for the email). The screen is drawn afresh, remembering nothing it sent.
    expect(outboxDue(tap(3, 10), 0, 16, true)).toBe(false)
  })

  it('nothing tapped: nothing sent', () => {
    expect(outboxDue(undefined, 0, 16, true)).toBe(false)
  })

  it('the conversation asks before it sends, and the kiosk says which question each tap answers', () => {
    const chat = readFileSync(new URL('../../src/ui/organisms/ChatPanel.tsx', import.meta.url), 'utf8')
    expect(chat).toMatch(/outboxDue\(outbox, sentOutbox\.current, latest\.current\.chat\.at\(-1\)\?\.id \?\? 0, waiting\)/)
    const kiosk = readFileSync(new URL('../../src/ui/screens/KioskB.tsx', import.meta.url), 'utf8')
    expect(kiosk).toMatch(/setOutbox\(\(o\) => \(\{ text, id: \(o\?\.id \?\? 0\) \+ 1, at: lastMessage\.current \}\)\)/)
  })
})

describe('where a PIN was taken out, the customer reads plain, kind words', () => {
  it('“[removed for your safety]”, in English and in Pidgin', () => {
    const kept = redact('my pin na 1234').text
    expect(kept).toBe('my [removed: secret]')
    expect(removedKindly(kept, EN)).toBe('my [removed for your safety]')
    expect(removedKindly(kept, PCM)).toBe('my [I comot am make you dey safe]')
    expect(PCM.removedForSafety).not.toBe(EN.removedForSafety)
  })

  it('whatever was removed: a PIN or code, a card number, a BVN or NIN', () => {
    const kept = redact('My card is 5399 8312 3456 7890, my BVN is 22123456789 and the otp they sent me is 456789').text
    expect(kept.match(/\[removed: [^\]]+\]/g)).toHaveLength(3)
    const shown = removedKindly(kept, EN)
    expect(shown.match(/\[removed for your safety\]/g)).toHaveLength(3)
    expect(shown).not.toMatch(/removed:|secret|possible/)
    // Nothing else in the message is touched.
    expect(shown.replace(/\[removed for your safety\]/g, '•')).toBe(kept.replace(/\[removed: [^\]]+\]/g, '•'))
    expect(removedKindly('I sent 5,000 naira yesterday', EN)).toBe('I sent 5,000 naira yesterday')
  })

  it('the record still says which kind of thing was removed (for the staff)', () => {
    const before = start('en')
    const after = applyTurn(before, respond(before, 'They took my money. My pin number is 1234'))
    const mine = after.chat.find((m) => m.from === 'customer')!.text
    expect(mine).toContain('[removed: secret]')
    expect(mine).not.toContain('1234')
  })

  it('she says it back in the same plain words, never the record’s marker', () => {
    const turn = respond(start('en'), 'They took my money. My pin number is 1234')
    const hers = turn.say.join(' ')
    expect(hers).toContain('[removed for your safety]')
    expect(hers).not.toContain('[removed: secret]')
    const pidgin = speaking('pcm', () => respond(start('pcm'), 'Dem comot my money. My pin na 1234'))
    expect(pidgin.say.join(' ')).toContain(`[${PCM.removedForSafety}]`)
    expect(pidgin.say.join(' ')).not.toContain('[removed:')
  })

  it('the customer’s own message on the screen goes through those words', () => {
    const chat = readFileSync(new URL('../../src/ui/organisms/ChatPanel.tsx', import.meta.url), 'utf8')
    expect(chat).toMatch(/const ownWords = \(words: string\) => removedKindly\(/)
  })

  it('the words are plain and warm, and never say “AI”', () => {
    for (const lines of [EN, PCM]) {
      expect(lines.removedForSafety).not.toMatch(/\bAI\b|secret|redact|error/i)
      expect(lines.removedForSafety.length).toBeLessThanOrEqual(40)
    }
  })
})
