// Amounts and dates as people really say them, read by Assisa's own rules (the understanding
// service off, slow or offline). From the audit of 25 Nov 2026: "one point five million" became
// ₦5,000,000, "1.5m" became ₦1, "twelve five" became ₦17, "31 February" quietly became 3 March, and
// "two days ago" and "last week" were not understood at all.
//
// The rule now: what is plainly said is read as said; a day the calendar doesn't have is turned
// away kindly; and whatever could be read two ways is asked ("Do you mean ₦12,500?"), never guessed.
// English and Pidgin, with the near-misses that must go on working.
import { describe, expect, it } from 'vitest'
import type { AssistedRequest, FieldValue } from '../../src/types'
import { respond } from '../../src/features/assistant/agent'
import type { Interpretation } from '../../src/features/assistant/interpret'
import { amountIn, date, dayWithin, impossibleDate, understand, vagueDay } from '../../src/features/assistant/understand'
import { LOW_CONFIDENCE } from '../../src/data/workflow'
import { applyTurn } from '../../src/features/request/requestOps'
import { formatDate } from '../../src/lib/format'
import { speaking } from '../../src/features/language/lines'
import { EN } from '../../src/features/language/lines/en'
import { PCM } from '../../src/features/language/lines/pcm'

/** Wednesday 25 November 2026, in the afternoon. */
const TODAY = new Date(2026, 10, 25, 14, 0)

const v = (value: string): FieldValue => ({ value, source: 'customer', at: 1 })
const req = (phase: AssistedRequest['phase'], over: Partial<AssistedRequest> = {}) =>
  ({ phase, values: { customerName: v('Ada Eze') }, asking: null, chat: [], audit: [], quarantined: 0, version: 1, confirmedVersion: null, identity: { state: 'verified' }, ...over }) as unknown as AssistedRequest
const asked = (key: string, language?: 'pcm') => req('ask', { asking: { key, mode: 'ask' }, ...(language ? { language } : {}) })
const valueOf = (t: ReturnType<typeof respond>, key: string) => t.values?.find((u) => u.key === key)?.value
const ai = (over: Partial<Interpretation>): Interpretation => ({ intent: 'answer', details: [], ask_for: [], declined: [], story: null, other_service: null, ...over })
/** `n` days before today, as the form keeps a date. */
const daysAgo = (n: number) => {
  const d = new Date()
  d.setDate(d.getDate() - n)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

describe('amounts are read as they are said', () => {
  /** What was said → the naira it means, without a doubt. */
  const PLAIN: [string, string][] = [
    // The audit's two
    ['one point five million', '1500000'],
    ['1.5m', '1500000'],
    // Written, with a size
    ['1.5 m', '1500000'],
    ['1.5M', '1500000'],
    ['1.5 million', '1500000'],
    ['N1.5m', '1500000'],
    ['₦1.5m', '1500000'],
    ['₦1.5 million', '1500000'],
    ['1.5 million naira', '1500000'],
    ['2m', '2000000'],
    ['2.5k', '2500'],
    ['50 k', '50000'],
    ['2 million', '2000000'],
    // Said, with a point or a half
    ['one point five million naira', '1500000'],
    ['two point two five million', '2250000'],
    ['one and a half million', '1500000'],
    ['half a million', '500000'],
    ['two and a half thousand', '2500'],
    // Digits said one by one
    ['five zero zero zero zero', '50000'],
    // Pidgin
    ['na one point five million naira', '1500000'],
    ['na 1.5m dem comot', '1500000'],
    ['na fifty k', '50000'],
    ['na twenty thousand naira dem comot for my account', '20000'],
  ]
  it.each(PLAIN)('“%s” is ₦%s', (said, naira) => {
    const got = amountIn(said, true)
    expect(got?.value).toBe(naira)
    expect(got?.confidence).toBeGreaterThanOrEqual(LOW_CONFIDENCE)
  })

  /** Near-misses: these were right before, and still are. */
  const STILL: [string, string][] = [
    ['₦50,000', '50000'],
    ['50,000 naira', '50000'],
    ['50k', '50000'],
    ['N5000', '5000'],
    ['50000', '50000'],
    ['3,500.50', '3500.5'],
    ['fifty thousand', '50000'],
    ['fifty two thousand', '52000'],
    ['twenty five thousand', '25000'],
    ['two fifty thousand', '250000'],
    ['one twenty-five thousand', '125000'],
    ['two hundred and fifty thousand', '250000'],
    ['two thousand five hundred', '2500'],
    ['twelve thousand five hundred', '12500'],
    ['one million two hundred thousand', '1200000'],
    ['two million naira', '2000000'],
    ['fifteen hundred', '1500'],
    ['a hundred thousand', '100000'],
    ['five million', '5000000'],
    ['ten thousand and five', '10005'],
    ['one hundred and five', '105'],
    ['twenty five', '25'],
  ]
  it.each(STILL)('still: “%s” is ₦%s', (said, naira) => {
    const got = amountIn(said, true)
    expect(got?.value).toBe(naira)
    expect(got?.confidence).toBeGreaterThanOrEqual(LOW_CONFIDENCE)
  })

  it('a count of days or times is not an amount, and does not get into one', () => {
    expect(amountIn('two times', true)).toBeUndefined()
    expect(amountIn('I waited two hours', true)).toBeUndefined()
    expect(amountIn('two days ago', true)).toBeUndefined()
    // "fifty thousand two days ago" used to be ₦50,002.
    expect(amountIn('I sent fifty thousand two days ago')?.value).toBe('50000')
    expect(amountIn('They took one million two days ago')?.value).toBe('1000000')
  })

  it('in a story, the amount and the day are each read from their own words', () => {
    const got = understand('They debited one point five million naira from my account two days ago', TODAY)
    expect(got.amount?.value).toBe('1500000')
    expect(got.txnDate?.value).toBe('2026-11-23')
    const pidgin = understand('Dem comot 1.5m for my account yesterday', TODAY)
    expect(pidgin.amount?.value).toBe('1500000')
    expect(pidgin.txnDate?.value).toBe('2026-11-24')
  })
})

describe('an amount that could be read two ways is asked, not guessed', () => {
  /** What was said → the reading Assisa offers. */
  const TWO_WAYS: [string, string][] = [
    ['twelve five', '12500'], // the audit's: it was ₦17
    ['two five', '2500'],
    ['twenty two five', '22500'],
    ['twelve fifty', '1250'],
    ['two thousand five', '2500'],
    ['ten thousand five', '10500'],
    ['one million two', '1200000'],
    ['one million two hundred', '1200000'],
    ['two five million', '2500000'],
    ['one point five', '1500000'],
  ]
  it.each(TWO_WAYS)('“%s”: her reading (₦%s) is unsure', (said, naira) => {
    const got = amountIn(said, true)
    expect(got?.value).toBe(naira)
    expect(got?.confidence).toBeLessThan(LOW_CONFIDENCE)
    expect(got?.heard).toBe(said)
  })

  it('“twelve five”: she asks “Do you mean ₦12,500?” before it counts', () => {
    const before = asked('amount')
    const turn = respond(before, 'twelve five')
    expect(turn.say.join(' ')).toBe(EN.amountHeardCheck({ heard: 'twelve five', amount: '₦12,500' }))
    expect(turn.say.join(' ')).toContain('Do you mean ₦12,500?')
    expect(turn.asking).toMatchObject({ key: 'amount', mode: 'check' })
    // Kept only as her unsure reading, never as what the customer said.
    expect(valueOf(turn, 'amount')).toMatchObject({ value: '12500', source: 'ai-inferred' })
    expect(valueOf(turn, 'amount')?.confidence).toBeLessThan(LOW_CONFIDENCE)

    const yes = respond(applyTurn(before, turn), 'Yes')
    expect(valueOf(yes, 'amount')).toMatchObject({ value: '12500', checked: true })
    expect(yes.asking?.key).not.toBe('amount')
  })

  it('“No”: she asks for the right amount, and takes it', () => {
    const before = asked('amount')
    const checking = applyTurn(before, respond(before, 'twelve five'))
    const no = respond(checking, 'No')
    expect(no.asking).toMatchObject({ key: 'amount', mode: 'ask' })
    expect(no.say.join(' ')).toContain(EN.whatsTheRight({ label: 'amount' }))
    const right = respond(applyTurn(checking, no), 'one thousand two hundred and five naira')
    expect(valueOf(right, 'amount')).toMatchObject({ value: '1205', source: 'customer' })
  })

  it('the right amount said instead of yes or no is taken straight away', () => {
    const before = asked('amount')
    const checking = applyTurn(before, respond(before, 'twelve five'))
    const turn = respond(checking, 'No, 12,000 naira')
    expect(valueOf(turn, 'amount')).toMatchObject({ value: '12000', source: 'customer' })
  })

  it('in Pidgin she asks in Pidgin', () => {
    const before = asked('amount', 'pcm')
    const turn = speaking('pcm', () => respond(before, 'na twelve five'))
    expect(turn.say.join(' ')).toBe(PCM.amountHeardCheck({ heard: 'twelve five', amount: '₦12,500' }))
    expect(turn.say.join(' ')).toContain('Na ₦12,500 you mean?')
    const yes = speaking('pcm', () => respond(applyTurn(before, turn), 'Na so'))
    expect(valueOf(yes, 'amount')).toMatchObject({ value: '12500', checked: true })
  })

  it('a plain amount is not asked about again', () => {
    for (const said of ['one point five million', '1.5m', 'fifty thousand naira', '50k', 'two fifty thousand']) {
      const turn = respond(asked('amount'), said)
      expect(valueOf(turn, 'amount'), said).toMatchObject({ source: 'customer' })
      expect(turn.asking?.mode === 'check' && turn.asking.key === 'amount', said).toBe(false)
    }
  })

  it('with the understanding service on, the same words are still asked about', () => {
    const turn = respond(asked('amount'), 'twelve five', ai({ details: [{ field: 'amount', value: '12500', is_correction: false }] }))
    expect(turn.asking).toMatchObject({ key: 'amount', mode: 'check' })
    expect(turn.say.join(' ')).toContain('Do you mean ₦12,500?')
    expect(turn.say.join(' ')).toContain('twelve five')
  })

  it('from the story too: an unsure amount is checked before the read-back', () => {
    const turn = respond(req('story'), 'I sent one million two to my brother by transfer yesterday and it never arrived')
    expect(valueOf(turn, 'amount')).toMatchObject({ value: '1200000', source: 'ai-inferred' })
    expect(valueOf(turn, 'amount')?.confidence).toBeLessThan(LOW_CONFIDENCE)
  })
})

describe('days counted back from today', () => {
  /** What was said → the day, on Wednesday 25 November 2026. */
  const DAYS: [string, string][] = [
    ['two days ago', '2026-11-23'],
    ['2 days ago', '2026-11-23'],
    ['It happened two days ago', '2026-11-23'],
    ['three days back', '2026-11-22'],
    ['a day ago', '2026-11-24'],
    ['five days ago', '2026-11-20'],
    ['twenty one days ago', '2026-11-04'],
    ['a week ago', '2026-11-18'],
    ['two weeks ago', '2026-11-11'],
    ['a month ago', '2026-10-25'],
    ['a couple of days ago', '2026-11-23'],
    ['it has been two days', '2026-11-23'],
    ['an hour ago', '2026-11-25'],
    // Pidgin
    ['na two days ago e happen', '2026-11-23'],
    ['two days wey pass', '2026-11-23'],
    ['e don reach three days', '2026-11-22'],
    ['e don reach two weeks now', '2026-11-11'],
    // Near-misses: as before
    ['yesterday', '2026-11-24'],
    ['today', '2026-11-25'],
    ['day before yesterday', '2026-11-23'],
    ['last night', '2026-11-24'],
    ['last week Wednesday', '2026-11-18'],
    ['Monday', '2026-11-23'],
    ['3 October', '2026-10-03'],
    ['October 16', '2026-10-16'],
    ['6th of September 2025', '2025-09-06'],
    ['12/11/2026', '2026-11-12'],
    ['20 December 2025', '2025-12-20'],
  ]
  it.each(DAYS)('“%s” is %s', (said, day) => {
    expect(date(said, TODAY)?.value).toBe(day)
  })

  it('a day or two back is as plain as “yesterday”; a sum further back is checked with the customer', () => {
    expect(date('two days ago', TODAY)?.confidence).toBeGreaterThanOrEqual(LOW_CONFIDENCE)
    expect(date('na two days ago e happen', TODAY)?.confidence).toBeGreaterThanOrEqual(LOW_CONFIDENCE)
    for (const said of ['five days ago', 'two weeks ago', 'a month ago', 'about three days ago', 'a couple of days ago', 'e don reach three days']) {
      const got = date(said, TODAY)
      expect(got?.confidence, said).toBeLessThan(LOW_CONFIDENCE)
      expect(got?.confidence, said).toBeGreaterThanOrEqual(0.5)
    }
  })

  it('what she heard is the count itself, to say back', () => {
    expect(date('It happened two days ago at the ATM', TODAY)?.heard).toBe('two days ago')
    expect(date('I think about three days ago', TODAY)?.heard).toBe('about three days ago')
  })

  it('two different days in one message: the one that is not today, and it is checked', () => {
    const got = date('I saw it today but it happened two days ago', TODAY)
    expect(got?.value).toBe('2026-11-23')
    expect(got?.confidence).toBeLessThan(LOW_CONFIDENCE)
    // A day they rule out is still ruled out.
    expect(date('two days ago, not yesterday', TODAY)).toMatchObject({ value: '2026-11-23', confidence: 0.86 })
  })

  it('“two days ago” as the answer goes on the form', () => {
    const turn = respond(asked('txnDate'), 'two days ago')
    expect(valueOf(turn, 'txnDate')).toMatchObject({ value: daysAgo(2), source: 'customer' })
  })

  it('“five days ago” is said back as a date first', () => {
    const turn = respond(asked('txnDate'), 'five days ago')
    expect(turn.asking).toMatchObject({ key: 'txnDate', mode: 'check' })
    expect(turn.say.join(' ')).toBe(EN.dateHeardCheck({ heard: 'five days ago', date: formatDate(daysAgo(5)) }))
  })

  it('a day and month nearly a year back is checked; a month or two back is not', () => {
    // Said on 25 November: the only 30 November that has happened is last year's.
    expect(date('30 November', TODAY)).toMatchObject({ value: '2025-11-30' })
    expect(date('30 November', TODAY)?.confidence).toBeLessThan(LOW_CONFIDENCE)
    expect(date('20 December', new Date(2027, 0, 5))).toMatchObject({ value: '2026-12-20', confidence: 0.95 })
  })
})

describe('a day the calendar does not have is turned away, kindly', () => {
  const NO_SUCH_DAY: [string, string][] = [
    ['31 February', '31 February'], // the audit's: it became 3 March
    ['30th of February', '30 February'],
    ['February 30', '30 February'],
    ['29 February', '29 February'], // 2026 and 2025 have 28 days
    ['29 February 2026', '29 February 2026'],
    ['31 April', '31 April'],
    ['31/04', '31 April'],
    ['31/02/2026', '31 February 2026'],
    ['31st of September', '31 September'],
    ['32 March', '32 March'],
    ['na 31 February e happen', '31 February'],
  ]
  it.each(NO_SUCH_DAY)('“%s”', (said, named) => {
    expect(date(said, TODAY)).toBeUndefined()
    expect(impossibleDate(said, TODAY)).toBe(named)
  })

  it('real days are left alone', () => {
    for (const said of ['28 February', '29 February 2024', '31 March', '30 April', '31/10', '1 November', 'yesterday', 'Monday']) {
      expect(impossibleDate(said, TODAY), said).toBeUndefined()
      expect(date(said, TODAY), said).toBeDefined()
    }
  })

  it('she says so and asks again; nothing goes on the form', () => {
    const turn = respond(asked('txnDate'), '31 February')
    expect(valueOf(turn, 'txnDate')).toBeUndefined()
    expect(turn.say.join(' ')).toContain(EN.dateNotReal({ heard: '31 February' }))
    expect(turn.say.join(' ')).toMatch(/\?/)
    expect(turn.asking).toMatchObject({ key: 'txnDate', mode: 'ask' })
    // And a real day after that is taken.
    const next = respond(applyTurn(asked('txnDate'), turn), '28 February 2026')
    expect(valueOf(next, 'txnDate')).toMatchObject({ value: '2026-02-28' })
  })

  it('in Pidgin, in Pidgin', () => {
    const turn = speaking('pcm', () => respond(asked('txnDate', 'pcm'), 'na 31 February'))
    expect(valueOf(turn, 'txnDate')).toBeUndefined()
    expect(turn.say.join(' ')).toContain(PCM.dateNotReal({ heard: '31 February' }))
    expect(turn.say.join(' ')).not.toContain(EN.dateNotReal({ heard: '31 February' }))
  })

  it('it is not a dead end: after asking twice more, the question goes to the staff and the form moves on', () => {
    let r = asked('txnDate')
    for (let i = 0; i < 3; i++) r = applyTurn(r, respond(r, '31 February'))
    expect(r.asking?.key).not.toBe('txnDate')
    expect(r.values.txnDate).toMatchObject({ skipped: true })
  })

  it('from a story, no date is made up: she asks when it happened', () => {
    expect(understand('They debited 5,000 naira on 31 February', TODAY).txnDate).toBeUndefined()
  })
})

describe('“last week” names a week, not a day: she asks which day', () => {
  it('a week or a month without a day', () => {
    expect(date('last week', TODAY)).toBeUndefined()
    expect(vagueDay('last week')).toBe('last-week')
    expect(vagueDay('It was last week')).toBe('last-week')
    expect(vagueDay('for last week')).toBe('last-week')
    expect(vagueDay('the week wey pass')).toBe('last-week')
    expect(vagueDay('last month')).toBe('last-month')
    expect(vagueDay('a few days ago')).toBe('some-day')
    expect(vagueDay('some time ago')).toBe('some-day')
    expect(vagueDay('e don tey')).toBe('some-day')
    expect(vagueDay('Tuesday')).toBeUndefined()
  })

  it('“Tuesday” after “Which day last week?” is last week’s Tuesday, not yesterday', () => {
    // On Wednesday 25 November, the latest Tuesday is the 24th; last week's is the 17th.
    expect(date('Tuesday', TODAY)?.value).toBe('2026-11-24')
    expect(dayWithin('last-week', 'Tuesday', TODAY)).toMatchObject({ value: '2026-11-17', heard: 'last week Tuesday' })
    expect(dayWithin('last-week', 'na Friday', TODAY)?.value).toBe('2026-11-20')
    // An answer with its own date is read the usual way.
    expect(dayWithin('last-week', '12 November', TODAY)).toBeUndefined()
    expect(dayWithin('last-week', 'yesterday', TODAY)).toBeUndefined()
    expect(dayWithin('last-month', 'the 5th', TODAY)).toMatchObject({ value: '2026-10-05', heard: '5 October' })
    expect(dayWithin('last-month', '31st', new Date(2026, 11, 10))).toBeUndefined() // no 31 November
  })

  it('the whole exchange: “last week” → which day → “Tuesday” → the date said back → yes', () => {
    let r = asked('txnDate')
    let turn = respond(r, 'last week')
    expect(valueOf(turn, 'txnDate')).toBeUndefined()
    expect(turn.say).toEqual([EN.dateWhichDayLastWeek])
    r = applyTurn(r, turn)

    turn = respond(r, 'Tuesday')
    const lastWeekTuesday = date('last week Tuesday')!.value
    expect(valueOf(turn, 'txnDate')).toMatchObject({ value: lastWeekTuesday })
    expect(turn.say.join(' ')).toBe(EN.dateHeardCheck({ heard: 'last week Tuesday', date: formatDate(lastWeekTuesday) }))
    r = applyTurn(r, turn)

    turn = respond(r, 'Yes')
    expect(valueOf(turn, 'txnDate')).toMatchObject({ value: lastWeekTuesday, checked: true })
    expect(turn.asking?.key).not.toBe('txnDate')
  })

  it('the same with the understanding service on: its reading of the bare weekday is not used', () => {
    let r = asked('txnDate')
    r = applyTurn(r, respond(r, 'last week', ai({ details: [{ field: 'txnDate', value: 'last week', is_correction: false }] })))
    expect(r.chat.at(-1)?.text).toBe(EN.dateWhichDayLastWeek)
    const turn = respond(r, 'Tuesday', ai({ details: [{ field: 'txnDate', value: 'Tuesday', is_correction: false }] }))
    expect(valueOf(turn, 'txnDate')).toMatchObject({ value: date('last week Tuesday')!.value })
  })

  it('in Pidgin: “last week” → “Which day for last week e happen?” → “na Friday”', () => {
    let r = asked('txnDate', 'pcm')
    let turn = speaking('pcm', () => respond(r, 'na last week e happen'))
    expect(turn.say).toEqual([PCM.dateWhichDayLastWeek])
    r = applyTurn(r, turn)
    turn = speaking('pcm', () => respond(r, 'na Friday'))
    expect(valueOf(turn, 'txnDate')).toMatchObject({ value: date('last week Friday')!.value })
  })

  it('“last month” and “a few days ago” get their own question', () => {
    expect(respond(asked('txnDate'), 'last month').say).toEqual([EN.dateWhichDayLastMonth])
    expect(respond(asked('txnDate'), 'a few days ago').say).toEqual([EN.dateWhichDay])
    expect(respond(asked('txnDate'), 'I am not sure, some time last week').say).toEqual([EN.dateWhichDayLastWeek])
  })

  it('“last week Wednesday” needs no second question', () => {
    const turn = respond(asked('txnDate'), 'last week Wednesday')
    expect(valueOf(turn, 'txnDate')?.value).toBe(date('last week Wednesday')!.value)
  })
})
