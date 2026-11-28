// A visitor's own form on /try was written where the reading service guessed each box was (27 Nov
// 2026): the lines, boxes and words the browser found on the pages were thrown away (the staff
// console sends them; the demo never did), so the highlight sat on "Repeat customer" while she asked
// the name, and the address went on the city's line. And its second page never came: the pages lived
// in the memory of the one server that read the form, and another server answered.
//
// Now the browser puts the reading together again with what it found, by the server's own rules, and
// shows the pages it sent. Nothing is called.
import { describe, expect, it } from 'vitest'
import { normalise } from '../../src/features/forms/normalise'
import { placeOwnForm } from '../../src/features/guest/demoForms'
import { keepPageImages, pageUrl } from '../../src/features/forms/formsApi'
import { formById } from '../../src/data/forms'
import type { Staff } from '../../src/types'
import { ORDER_PAGES, ORDER_READING } from '../forms/fixtures/orderForm'

/** What the server sends back: the form as read with no layout (it has none), and the reading. */
function asRead() {
  const r = normalise(structuredClone(ORDER_READING), 'demo-form-abc', ORDER_PAGES.map(({ w, h }) => ({ w, h })))
  if (!r.ok) throw new Error('not read')
  return { form: r.form, left: r.left, reading: structuredClone(ORDER_READING) }
}
const sent = ORDER_PAGES.map(({ w, h }) => ({ name: 'Order-Form page.jpg', type: 'image/jpeg', data: btoa('not really a jpeg'), w, h }))
const addressRow = ORDER_PAGES[0].layout.words.find((w) => w.text === 'ADDRESS:')!.box

describe('the visitor’s form, placed by what is printed on its pages', () => {
  it('as read, the address sits where the service guessed (off its row): the fault seen on /try', () => {
    const box = asRead().form.fields.find((f) => f.key === 'address')!.place!.box
    expect(box.y).toBeGreaterThan(addressRow.y + addressRow.h)
  })

  it('placed: the address goes on its own line, and the form is the one the conversation uses', () => {
    const own = placeOwnForm(asRead(), sent, ORDER_PAGES.map((p) => p.layout))
    const box = own.form.fields.find((f) => f.key === 'address')!.place!.box
    expect(box.y).toBeLessThanOrEqual(addressRow.y + addressRow.h / 2)
    expect(box.y + box.h).toBeGreaterThanOrEqual(addressRow.y + addressRow.h / 2)
    expect(formById('demo-form-abc')).toBe(own.form)
  })

  it('the same questions, in the same order: only their places change', () => {
    const read = asRead()
    const own = placeOwnForm(read, sent, ORDER_PAGES.map((p) => p.layout))
    expect(own.form.fields.map((f) => f.key)).toEqual(read.form.fields.map((f) => f.key))
    expect(own.left).toEqual(read.left)
  })

  it('pages that are not the ones read (another size, or none found): the form stays as read', () => {
    const read = asRead()
    expect(placeOwnForm(read, sent.map((p) => ({ ...p, w: 100 })), ORDER_PAGES.map((p) => p.layout)).form).toBe(read.form)
    expect(placeOwnForm(read, sent, [null, null]).form).toBe(read.form)
    expect(placeOwnForm({ ...read, reading: undefined }, sent, ORDER_PAGES.map((p) => p.layout)).form).toBe(read.form)
  })
})

describe('the visitor’s pages are shown from the browser', () => {
  it('every page, at once, with no request to a server that may not have them', async () => {
    const { form } = asRead()
    expect(keepPageImages(form, sent)).toBe(true)
    const nobody = {} as Staff
    const urls = await Promise.all([pageUrl(nobody, form.id, 1), pageUrl(nobody, form.id, 2)])
    for (const url of urls) expect(url).toMatch(/^blob:/)
  })

  it('never pages of another size, or a different number of them', () => {
    const { form } = asRead()
    expect(keepPageImages({ ...form, id: 'other' }, sent.slice(0, 1))).toBe(false)
    expect(keepPageImages({ ...form, id: 'other2' }, sent.map((p) => ({ ...p, h: p.h + 1 })))).toBe(false)
  })
})
