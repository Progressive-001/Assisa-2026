// On a phone the screen turns to the paper when an answer lands, and shows the box that was just
// written, not the next question's. These are the decisions behind it.
import { describe, expect, it } from 'vitest'
import { centreScroll, firstWritten, HOLD_MAX_MS, HOLD_MS, nearCentre, paperHoldMs, snapshotOf, writtenKeys } from '../../src/features/kiosk/follow'
import type { FieldValue } from '../../src/types'

const v = (value: string, more: Partial<FieldValue> = {}): FieldValue => ({ value, source: 'customer', ...more }) as FieldValue
const ORDER = ['customerName', 'accountNumber', 'phone', 'email', 'address', 'complaintType', 'amount', 'description']

describe('snapshotOf', () => {
  it('keeps what each box holds, and leaves out empty boxes', () => {
    expect(snapshotOf({ customerName: v('Kehinde Ogundeyi'), phone: v(''), email: undefined })).toEqual({ customerName: 'Kehinde Ogundeyi' })
  })
  it('counts a detail the customer chose to leave out (the box says so)', () => {
    const snap = snapshotOf({ email: v('', { skipped: true }) })
    expect(Object.keys(snap)).toEqual(['email'])
  })
})

describe('writtenKeys', () => {
  it('finds the box an answer just landed in, even when the question has already moved on', () => {
    const before = snapshotOf({})
    const now = snapshotOf({ customerName: v('Kehinde Ogundeyi') })
    expect(writtenKeys(before, now, ORDER)).toEqual(['customerName'])
  })
  it('lists several boxes from one message in the form’s own order', () => {
    const before = snapshotOf({ customerName: v('Kehinde') })
    const now = snapshotOf({ customerName: v('Kehinde'), description: v('It never arrived'), amount: v('50000'), complaintType: v('Transfer not received') })
    expect(writtenKeys(before, now, ORDER)).toEqual(['complaintType', 'amount', 'description'])
  })
  it('counts a correction to an earlier box', () => {
    const before = snapshotOf({ customerName: v('Kehinde'), phone: v('08031234567') })
    const now = snapshotOf({ customerName: v('Kehinde Ogundeyi'), phone: v('08031234567') })
    expect(writtenKeys(before, now, ORDER)).toEqual(['customerName'])
  })
  it('counts a box left out, and ignores one that was emptied or did not change', () => {
    const before = snapshotOf({ phone: v('0803'), address: v('12 Allen Avenue') })
    const now = snapshotOf({ phone: v(''), address: v('12 Allen Avenue'), email: v('', { skipped: true }) })
    expect(writtenKeys(before, now, ORDER)).toEqual(['email'])
  })
  it('puts a key the order does not know after the rest', () => {
    expect(writtenKeys({}, { extra: 'x', phone: '0803' }, ORDER)).toEqual(['phone', 'extra'])
  })
})

describe('firstWritten', () => {
  it('is the first written box down the page', () => {
    expect(firstWritten(['description', 'complaintType'], ORDER)).toBe('complaintType')
  })
  it('falls back to the first written when none is on the page', () => {
    expect(firstWritten(['other'], ORDER)).toBe('other')
  })
})

describe('paperHoldMs', () => {
  it('stays about 2.6 s for a short answer', () => {
    expect(paperHoldMs(['Kehinde Ogundeyi'])).toBe(HOLD_MS)
  })
  it('stays a little longer for a long answer, never past the cap', () => {
    const story = paperHoldMs(['I sent fifty thousand naira to my brother yesterday'])
    expect(story).toBeGreaterThan(HOLD_MS)
    expect(story).toBeLessThanOrEqual(HOLD_MAX_MS)
    expect(paperHoldMs(['x'.repeat(2000)])).toBe(HOLD_MAX_MS)
  })
})

describe('centreScroll', () => {
  const view = { scrollTop: 100, height: 600, scrollHeight: 3000 }
  it('puts the box in the middle of the window', () => {
    // A 60px box 900px below the window's top: its middle goes to the window's middle.
    const top = centreScroll({ top: 900, height: 60 }, view)
    expect(top + 300).toBe(100 + 900 + 30)
  })
  it('scrolls back up to a box above the window (a correction)', () => {
    expect(centreScroll({ top: -400, height: 60 }, view)).toBe(0)
    expect(centreScroll({ top: -50, height: 60 }, { ...view, scrollTop: 1000 })).toBe(1000 - 50 - 270)
  })
  it('starts a box taller than the window near its top', () => {
    expect(centreScroll({ top: 200, height: 900 }, view)).toBe(100 + 200 - 16)
  })
  it('never scrolls past the end', () => {
    expect(centreScroll({ top: 2800, height: 60 }, view)).toBe(2400)
  })
})

describe('nearCentre', () => {
  it('leaves a box alone when it is already about in the middle', () => {
    expect(nearCentre({ top: 280, height: 60 }, { height: 600 })).toBe(true)
  })
  it('moves one near an edge, or out of view', () => {
    expect(nearCentre({ top: 20, height: 60 }, { height: 600 })).toBe(false)
    expect(nearCentre({ top: 700, height: 60 }, { height: 600 })).toBe(false)
  })
})
