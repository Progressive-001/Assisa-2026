// Each answer in its own box on the real page: the one function the staff upload and a visitor's own
// form both use, and the visitor's path that waits for the page's boxes (and never blocks the form).
import { describe, expect, it, vi } from 'vitest'
import { placedOnPages, withPlaces } from '../../src/features/forms/place'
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
  it('copies each new place, and leaves a question with no new place as it was', () => {
    const moved = { x: 0.1, y: 0.2, w: 0.3, h: 0.04 }
    const [a, b] = form.fields
    const fresh: Workflow = { ...form, fields: [{ ...a, place: { ...a.place!, box: moved } }, { ...b, place: undefined }] }
    const out = withPlaces(form, fresh)
    expect(out.fields[0].place?.box).toEqual(moved)
    expect(out.fields[1]).toBe(form.fields[1])
    // Nothing else about the form changes.
    expect(out.name).toBe(form.name)
    expect(out.fields.map((f) => f.key)).toEqual(form.fields.map((f) => f.key))
  })

  it('reads the blank form again with each page’s layout, and moves the box to where the page has it', () => {
    const out = placedOnPages(form, raw, pages, [layout])!
    const phone = out.fields.find((f) => f.key === 'phone')!
    expect(phone.place?.box).toEqual({ x: 0.55, y: 0.3, w: 0.3, h: 0.02 })
    // The other box had no word found for it: it stays where the reader put it.
    expect(out.fields.find((f) => f.key !== 'phone')?.place).toEqual(form.fields.find((f) => f.key !== 'phone')?.place)
  })

  it('a reading that can’t be made leaves the form alone', () => {
    expect(placedOnPages(form, null, pages, [layout])).toBeUndefined()
  })
})

describe('a visitor’s own form, placed on its pages', () => {
  const own = { form, left: [], raw, pages }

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
