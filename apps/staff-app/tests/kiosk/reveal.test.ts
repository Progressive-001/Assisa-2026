// The kiosk is a public screen: wherever it shows the customer's private details, they are masked by
// one rule (the read-back's), until the customer asks to see them ("Show my details"). They hide
// again after a short time, on a second tap, and when the customer leaves. Values, what Assisa
// says, the staff console and the printed form are untouched.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fieldDef, WORKFLOW } from '../../src/data/workflow'
import type { AssistedRequest, FieldDef, FieldValue } from '../../src/types'
import { readback, readbackCard } from '../../src/features/assistant/agent'
import { present } from '../../src/features/assistant/answers'
import { display } from '../../src/features/request/fields'
import { hideDetails, isHidden, onScreen, privateDetails, REVEAL_S, revealedUntil, saidOnScreen, secondsLeft, showDetails, toggleDetails, watchReveal } from '../../src/features/kiosk/reveal'
import { written, writtenOnScreen } from '../../src/features/forms/realPage'
import { inBoxes } from '../../src/features/forms/cells'
import { EN } from '../../src/features/language/lines/en'
import { PCM } from '../../src/features/language/lines/pcm'

const v = (value: string): FieldValue => ({ value, source: 'customer', at: 1 })
const values: AssistedRequest['values'] = {
  customerName: v('Adaeze Okafor'),
  complaintType: v('Transfer not received'),
  amount: v('50000'),
  txnDate: v('2026-10-31'),
  channel: v('Mobile app'),
  txnRef: { value: '', source: 'customer', skipped: true, at: 1 },
  resolution: v('Refund or reverse it'),
  txnType: v('Transfer'),
  phone: v('0803 123 4567'),
  email: v('ada.okafor2231@gmail.com'),
  address: v('12 Allen Avenue, Ikeja, Lagos'),
  accountNumber: v('0123456789'),
}
const PRIVATE = ['phone', 'email', 'address', 'accountNumber']

describe('one masking rule: the form beside the conversation shows what the read-back card shows', () => {
  it('every detail, masked or not, reads the same on the form as on the card', () => {
    const card = readbackCard(values)
    expect(card.length).toBeGreaterThan(8)
    for (const row of card) {
      expect(onScreen(fieldDef(row.key), values[row.key], false), row.key).toBe(row.display)
      expect(onScreen(fieldDef(row.key), values[row.key], true), row.key).toBe(row.full)
    }
  })

  it('private details are masked: the phone, the account number, the email and the house and street', () => {
    expect(onScreen(fieldDef('phone'), values.phone, false)).toBe('••••4567')
    expect(onScreen(fieldDef('accountNumber'), values.accountNumber, false)).toBe('••••••6789')
    expect(onScreen(fieldDef('email'), values.email, false)).toBe('ada.okafor••••@gmail.com')
    expect(onScreen(fieldDef('address'), values.address, false)).toBe('•••, Ikeja, Lagos')
    // It is the read-back's own rule, not a second one.
    for (const key of PRIVATE) expect(onScreen(fieldDef(key), values[key], false)).toBe(present(fieldDef(key), values[key].value).display)
  })

  it('shown in full only once the customer asks; everything else is never changed', () => {
    for (const key of PRIVATE) {
      expect(isHidden(fieldDef(key), values[key]), key).toBe(true)
      expect(onScreen(fieldDef(key), values[key], true)).toBe(display(fieldDef(key), values[key]))
    }
    for (const key of ['customerName', 'amount', 'txnDate', 'channel', 'complaintType']) {
      expect(isHidden(fieldDef(key), values[key]), key).toBe(false)
      expect(onScreen(fieldDef(key), values[key], false)).toBe(display(fieldDef(key), values[key]))
    }
  })

  it('nothing to hide in an empty box or a detail the customer skipped', () => {
    expect(isHidden(fieldDef('phone'), undefined)).toBe(false)
    expect(onScreen(fieldDef('phone'), undefined, false)).toBe('')
    const skipped: FieldValue = { value: '', source: 'customer', skipped: true, at: 1 }
    expect(isHidden(fieldDef('email'), skipped)).toBe(false)
    expect(onScreen(fieldDef('email'), skipped, false)).toBe('Not provided')
  })

  it('the card offers "Show my details" only when it has something hidden', () => {
    const hidden = (rows: ReturnType<typeof readbackCard>) => rows.filter((row) => row.full !== row.display).map((row) => row.key)
    expect(hidden(readbackCard(values)).sort()).toEqual([...PRIVATE].sort())
    const { phone: _phone, email: _email, address: _address, accountNumber: _account, ...plain } = values
    expect(hidden(readbackCard(plain))).toEqual([])
  })

  it('what Assisa says aloud stays masked, whatever the screen shows', () => {
    showDetails('AR-1')
    const said = readback(values).say.join(' ')
    hideDetails()
    for (const whole of ['0123456789', '0803 123 4567', '08031234567', 'ada.okafor2231', '12 Allen Avenue']) expect(said).not.toContain(whole)
    expect(said).toMatch(/ends in 6789/)
  })
})

describe('an uploaded form, written on its own pages (RealForm)', () => {
  const on = (kind: FieldDef['kind'], more: Partial<FieldDef> = {}): FieldDef => ({ key: kind, label: kind, kind, route: 'ai', required: true, critical: false, ...more })
  // As a published form's details are set (features/forms/normalise.ts).
  const account = on('account', { spoken: 'masked', shown: 'masked' })
  const phone = on('phone', { spoken: 'masked', shown: 'masked' })
  const address = on('address', { spoken: 'omit', shown: 'masked' })

  it('a private detail is written masked on the kiosk’s screen, by the same rule', () => {
    expect(writtenOnScreen(account, v('0123456789'), true)).toBe('••••••6789')
    expect(writtenOnScreen(phone, v('0803 123 4567'), true)).toBe('••••4567')
    expect(writtenOnScreen(address, v('12 Allen Avenue, Ikeja, Lagos'), true)).toBe('•••, Ikeja, Lagos')
    for (const [def, value] of [[account, '0123456789'], [phone, '0803 123 4567'], [address, '12 Allen Avenue, Ikeja, Lagos']] as const) {
      expect(writtenOnScreen(def, v(value), true)).toBe(present(def, value).display)
    }
  })

  it('in full once the customer asks, for staff and on paper (never hidden there)', () => {
    expect(writtenOnScreen(account, v('0123456789'), false)).toBe('0123456789')
    expect(writtenOnScreen(phone, v('0803 123 4567'), false)).toBe(written(phone, v('0803 123 4567')))
  })

  it('everything else is written as on paper, hidden or not', () => {
    const date = on('date')
    const name = on('text')
    for (const hide of [true, false]) {
      expect(writtenOnScreen(date, v('1990-03-12'), hide)).toBe('12/03/1990')
      expect(writtenOnScreen(name, v('Adaeze Okafor'), hide)).toBe('Adaeze Okafor')
      expect(writtenOnScreen(account, undefined, hide)).toBe('')
      expect(writtenOnScreen(account, { value: '', source: 'customer', skipped: true, at: 1 }, hide)).toBe('')
    }
  })

  it('one character to a box: the masked number still goes in its boxes', () => {
    const cells = (n: number) => Array.from({ length: n }, (_, i) => ({ x: 0.1 + i * 0.03, y: 0.2, w: 0.03, h: 0.03 }))
    expect(inBoxes(account, writtenOnScreen(account, v('0123456789'), true), cells(10))?.join('')).toBe('••••••6789')
    expect(inBoxes(phone, writtenOnScreen(phone, v('0803 123 4567'), true), cells(11))?.join('')).toBe('••••4567')
  })
})

describe('"Show my details": for a short time, for this conversation only', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-11-13T10:00:00Z'))
    hideDetails()
  })
  afterEach(() => {
    hideDetails()
    vi.useRealTimers()
  })

  it('nothing is shown until the customer asks', () => {
    expect(revealedUntil('AR-1')).toBeUndefined()
    expect(revealedUntil(undefined)).toBeUndefined()
  })

  it('a tap shows them for about 20 seconds, then they hide by themselves', () => {
    expect(REVEAL_S).toBeGreaterThanOrEqual(15)
    expect(REVEAL_S).toBeLessThanOrEqual(30)
    toggleDetails('AR-1')
    expect(revealedUntil('AR-1')).toBe(Date.now() + REVEAL_S * 1000)
    vi.advanceTimersByTime(REVEAL_S * 1000 - 1)
    expect(revealedUntil('AR-1')).toBeDefined()
    vi.advanceTimersByTime(1)
    expect(revealedUntil('AR-1')).toBeUndefined()
  })

  it('a second tap hides them at once', () => {
    toggleDetails('AR-1')
    vi.advanceTimersByTime(4000)
    toggleDetails('AR-1')
    expect(revealedUntil('AR-1')).toBeUndefined()
    // …and the old clock is gone: a new tap gets its whole time.
    vi.advanceTimersByTime(REVEAL_S * 1000 - 5000)
    toggleDetails('AR-1')
    vi.advanceTimersByTime(6000)
    expect(revealedUntil('AR-1')).toBeDefined()
  })

  it('only for the conversation that asked: the next customer starts hidden', () => {
    showDetails('AR-1')
    expect(revealedUntil('AR-2')).toBeUndefined()
    // The customer walked away or finished: the conversation leaves the screen and hides them.
    hideDetails()
    expect(revealedUntil('AR-1')).toBeUndefined()
  })

  it('the screen is told when they are shown and when they hide (also by the clock)', () => {
    const told = vi.fn()
    const stop = watchReveal(told)
    showDetails('AR-1')
    expect(told).toHaveBeenCalledTimes(1)
    vi.advanceTimersByTime(REVEAL_S * 1000)
    expect(told).toHaveBeenCalledTimes(2)
    // Hiding what is already hidden changes nothing.
    hideDetails()
    expect(told).toHaveBeenCalledTimes(2)
    stop()
    showDetails('AR-1')
    expect(told).toHaveBeenCalledTimes(2)
  })

  it('the countdown: whole seconds, never more than the whole time, never below none', () => {
    const until = Date.now() + REVEAL_S * 1000
    expect(secondsLeft(until)).toBe(REVEAL_S)
    expect(secondsLeft(until, Date.now() + 400)).toBe(REVEAL_S)
    expect(secondsLeft(until, Date.now() + 1000)).toBe(REVEAL_S - 1)
    expect(secondsLeft(until, until - 1)).toBe(1)
    expect(secondsLeft(until, until)).toBe(0)
    expect(secondsLeft(until, until + 5000)).toBe(0)
    // A clock that is behind (the control was drawn long before the tap) never says more than the whole time.
    expect(secondsLeft(until, Date.now() - 60_000)).toBe(REVEAL_S)
  })
})

describe('the customer’s own words in the conversation', () => {
  const request = (more: Partial<AssistedRequest> = {}) => ({ values, phase: 'readback', asking: null, ...more }) as Pick<AssistedRequest, 'values' | 'pending' | 'asking' | 'phase'>
  const details = privateDetails(request(), WORKFLOW)
  const shown = (text: string) => saidOnScreen(text, details, false)

  it('a private detail they typed is masked the same way as on the card', () => {
    expect(shown('0123456789')).toBe('••••••6789')
    expect(shown('My account number is 0123456789.')).toBe('My account number is ••••••6789.')
    expect(shown('08031234567')).toBe('••••4567')
    expect(shown('ada.okafor2231@gmail.com')).toBe('ada.okafor••••@gmail.com')
    expect(shown('I live at 12 Allen Avenue, Ikeja, Lagos')).toBe('I live at •••, Ikeja, Lagos')
  })

  it('however it was typed: spaces or dashes in a number, +234, capitals', () => {
    expect(shown('0803 123 4567')).toBe('••••4567')
    expect(shown('0803-123-4567')).toBe('••••4567')
    expect(shown('+234 803 123 4567')).toBe('••••4567')
    expect(shown('2348031234567')).toBe('••••4567')
    expect(shown('012 345 6789')).toBe('••••••6789')
    expect(shown('Ada.Okafor2231@Gmail.com')).toBe('ada.okafor••••@gmail.com')
    expect(shown('12 allen avenue,  ikeja, lagos')).toBe('•••, Ikeja, Lagos')
  })

  it('nothing else is touched: other numbers, amounts, a number that only contains it', () => {
    for (const text of ['I sent 50000 naira yesterday', 'Yes, that’s correct', '0123456780', '90123456789', '01234567891', 'The reference is FT2345678', '0803 123 4568']) {
      expect(shown(text), text).toBe(text)
    }
  })

  it('shown again in full, with the card, when the customer asks', () => {
    expect(saidOnScreen('My account number is 0123456789.', details, true)).toBe('My account number is 0123456789.')
  })

  it('the answer Assisa is still reading is masked too (her question names the detail)', () => {
    const empty = { customerName: values.customerName }
    const reading = request({ values: empty, phase: 'ask', asking: { key: 'accountNumber', mode: 'ask' }, pending: 'it is 0123456789' })
    expect(saidOnScreen('it is 0123456789', privateDetails(reading, WORKFLOW), false)).toBe('it is ••••••6789')
    // Not for a question about anything else, or once the question is no longer open.
    const other = request({ values: empty, phase: 'ask', asking: { key: 'amount', mode: 'ask' }, pending: '0123456789' })
    expect(privateDetails(other, WORKFLOW)).toEqual([])
    expect(privateDetails(request({ values: empty, phase: 'story', asking: null, pending: '0123456789' }), WORKFLOW)).toEqual([])
  })

  it('only details the form masks are looked for', () => {
    expect(details.map((d) => d.def.key).sort()).toEqual([...PRIVATE].sort())
    const open: FieldDef = { ...fieldDef('accountNumber'), shown: 'full' }
    expect(saidOnScreen('0123456789', [{ def: open, value: '0123456789' }], false)).toBe('0123456789')
  })
})

describe('the control’s words', () => {
  it('says what it does, in English and Pidgin, and never says "AI"', () => {
    expect(EN.cardShowDetails).toBe('Show my details')
    expect(EN.cardHideDetails).toBe('Hide my details')
    for (const T of [EN, PCM]) {
      for (const line of [T.cardShowDetails, T.cardHideDetails, T.cardDetailsHidden, T.cardDetailsShown]) {
        expect(line.length).toBeGreaterThan(8)
        expect(line.length).toBeLessThanOrEqual(70)
        expect(line).not.toMatch(/\bAI\b|artificial/i)
      }
      expect(T.cardShowDetails).not.toBe(T.cardHideDetails)
    }
  })
})
