// Each answer in its own box on the real page: the one function the staff upload and a visitor's own
// form both use, and the visitor's path that waits for the page's boxes (and never blocks the form).
import { describe, expect, it, vi } from 'vitest'
import { blankReading } from '../../server/guestForms'
import { oneForEachPage, placedOnPages, withPlaces } from '../../src/features/forms/place'
import { normalise } from '../../src/features/forms/normalise'
import { placeOwnForm } from '../../src/features/guest/demoForms'
import type { Workflow } from '../../src/types'

const box = (x: number, y: number) => ({ x, y, w: 0.3, h: 0.03 })
const field = (label: string, kind: string, y: number) => ({ label, printed_text: label, kind, who_fills: 'customer', sensitive: 'none', required: true, options: [], question: `Your ${label.toLowerCase()}?`, simpler: `${label}?`, ask_for: null, page: 1, box: box(0.5, y), option_boxes: [] })
const raw = { form_name: 'Card', institution: null, summary: 'A test.', readable: true, problems: [], identity_needed: false, identity_reason: null, sections: [{ title: 'Details', fields: [field('Mobile number', 'phone', 0.6), field('Home address', 'address', 0.7)] }] }
const pages = [{ w: 1000, h: 1400 }]
const read = normalise(raw, 'form-x', pages)
if (!read.ok) throw new Error('the test form must read')
const form: Workflow = { ...read.form, pages: [{ w: 1000, h: 1400 }] } as Workflow
// The printed words and the box found on the page, which is not where the reader guessed.
const layout = { words: [{ text: 'Mobile Number', box: { x: 0.55, y: 0.28, w: 0.12, h: 0.012 } }], spots: [{ kind: 'box', box: { x: 0.55, y: 0.3, w: 0.3, h: 0.02 } }] }

describe('putting answers in their boxes', () => {
  it('copies each new place, and leaves a question with no new place on an unlooked page as it was', () => {
    const moved = { x: 0.1, y: 0.2, w: 0.3, h: 0.04 }
    const [a, b] = form.fields
    const fresh: Workflow = { ...form, fields: [{ ...a, place: { ...a.place!, box: moved } }, { ...b, place: undefined }] }
    const out = withPlaces(form, fresh, [false])
    expect(out.fields[0].place?.box).toEqual(moved)
    expect(out.fields[1]).toBe(form.fields[1])
    // Nothing else about the form changes.
    expect(out.name).toBe(form.name)
    expect(out.fields.map((f) => f.key)).toEqual(form.fields.map((f) => f.key))
  })

  it('a box not found on a page that was looked at gets no place: never the reader’s guess', () => {
    const [a, b] = form.fields
    const fresh: Workflow = { ...form, fields: [a, { ...b, place: undefined }] }
    const out = withPlaces(form, fresh, [true])
    expect(out.fields[1].place).toBeUndefined()
    expect('place' in out.fields[1]).toBe(false)
    // Still a question to ask: only where it is written is gone.
    expect(out.fields[1].key).toBe(b.key)
    expect(out.fields[1].question).toBe(b.question)
  })

  it('reads the blank form again with each page’s layout, and moves the box to where the page has it', () => {
    const out = placedOnPages(form, raw, [layout])!
    const phone = out.fields.find((f) => f.key === 'phone')!
    expect(phone.place?.box).toEqual({ x: 0.55, y: 0.3, w: 0.3, h: 0.02 })
    // The address was not found on the page that was looked at: no place, not the reader's guess.
    expect(out.fields.find((f) => f.key === 'address')?.place).toBeUndefined()
  })

  it('a page with no layout keeps the reader’s places', () => {
    const two = { ...form, pages: [...form.pages!, { w: 1000, h: 1400 }] }
    const later = { ...raw, sections: [{ title: 'Details', fields: [...raw.sections[0].fields, { ...field('Date of birth', 'date', 0.4), page: 2 }] }] }
    const base = normalise(later, 'form-x', [...pages, ...pages])
    if (!base.ok) throw new Error('must read')
    const out = placedOnPages({ ...base.form, pages: two.pages }, later, [layout, null])!
    expect(out.fields.find((f) => f.key === 'dateOfBirth')?.place).toEqual(base.form.fields.find((f) => f.key === 'dateOfBirth')?.place)
  })

  it('needs one layout for each page, and a reading', () => {
    expect(oneForEachPage(form, [layout])).toBe(true)
    expect(oneForEachPage(form, [])).toBe(false)
    expect(oneForEachPage(form, [layout, layout])).toBe(false)
    expect(placedOnPages(form, raw, [layout, layout])).toBeUndefined()
    expect(placedOnPages(form, null, [layout])).toBeUndefined()
  })
})

describe('what goes to the visitor’s browser still gives the same questions and places', () => {
  const filledIn = {
    ...raw,
    problems: ['Account 1234567890 was written in'],
    sections: [
      {
        title: 'Details 12345678',
        fields: [
          ...raw.sections[0].fields,
          { ...field('Account number 0123456789', 'account', 0.75), printed_text: 'Account number 0123456789' },
          { ...field('Services', 'multi_choice', 0.8), printed_text: 'Services 08031234567', options: ['Card 4444555566', 'Cheque book'], option_boxes: [{ option: 'Card 4444555566', ...box(0.1, 0.8) }] },
        ],
      },
    ],
  }
  const withPages = (r: unknown) => {
    const got = normalise(r, 'form-y', pages)
    if (!got.ok) throw new Error('must read')
    return { ...got.form, pages } as Workflow
  }

  it('keeps and drops the same boxes under the same keys, with the same places', () => {
    const server = withPages(filledIn)
    const sent = JSON.parse(JSON.stringify(blankReading(filledIn)))
    const here = withPages(sent)
    expect(here.fields.map((f) => f.key)).toEqual(server.fields.map((f) => f.key))
    // The box with a number in its label was left out on both sides.
    expect(server.fields.some((f) => /account number/i.test(f.label))).toBe(false)
    // Placed from the same layout, each box lands in the same place.
    const a = placedOnPages(server, filledIn, [layout])!
    const b = placedOnPages(here, sent, [layout])!
    expect(b.fields.map((f) => [f.key, f.place])).toEqual(a.fields.map((f) => [f.key, f.place]))
  })
})

describe('a visitor’s own form, placed on its pages', () => {
  const own = { form, left: [], raw }

  it('is placed with the layouts found in the browser', async () => {
    const got = await placeOwnForm(own, Promise.resolve([layout]))
    expect(got.form.fields.find((f) => f.key === 'phone')?.place?.box).toEqual({ x: 0.55, y: 0.3, w: 0.3, h: 0.02 })
  })

  it('opens as it was read when finding the boxes fails', async () => {
    expect(await placeOwnForm(own, Promise.reject(new Error('no pixels')))).toBe(own)
  })

  it('opens as it was read when there is nothing found on any page', async () => {
    expect(await placeOwnForm(own, Promise.resolve([null]))).toBe(own)
  })

  it('opens as it was read when finding the boxes takes too long', async () => {
    vi.useFakeTimers()
    try {
      const slow = new Promise<unknown[]>(() => undefined)
      const waiting = placeOwnForm(own, slow, 8000)
      await vi.advanceTimersByTimeAsync(8000)
      expect(await waiting).toBe(own)
    } finally {
      vi.useRealTimers()
    }
  })

  it('does nothing in practice mode, which shows the sample form’s own pages', async () => {
    const layouts = vi.fn(() => Promise.resolve([layout]))
    const practice = { ...own, practice: true }
    expect(await placeOwnForm(practice, layouts())).toBe(practice)
  })
})
