// A visitor's own ORDER FORM on /try (27 Nov 2026): the highlight sat on "Repeat customer" while she
// asked the name, and the address was written on the CITY line over "STATE:". The reading service's
// positions are only a guess (here a row or so off, as on the live site); what is printed on the
// page decides. This form is one panel with a rule under each row and several labels on a row
// ("CITY: … STATE: … ZIP: …"), and its PDF spaces some letters out ("CIT Y:").
import { describe, expect, it } from 'vitest'
import { normalise } from '../../src/features/forms/normalise'
import type { Box, FieldDef } from '../../src/types'
import { ORDER_PAGES, ORDER_READING } from './fixtures/orderForm'

const read = () => {
  const r = normalise(structuredClone(ORDER_READING), 'demo-form-order', ORDER_PAGES.map((p) => ({ w: p.w, h: p.h, layout: p.layout })))
  if (!r.ok) throw new Error(r.problems.join(' '))
  return r.form
}
const words = ORDER_PAGES[0].layout.words
const printed = (text: string) => words.find((w) => w.text === text)!.box
const mid = (b: Box) => ({ x: b.x + b.w / 2, y: b.y + b.h / 2 })
const holds = (b: Box, p: { x: number; y: number }) => p.x > b.x && p.x < b.x + b.w && p.y > b.y && p.y < b.y + b.h
const of = (form: ReturnType<typeof read>, key: string) => form.fields.find((f) => f.key === key) as FieldDef

/** On its label's row, starting after the label, and over no other printed word. */
function besideItsLabel(form: ReturnType<typeof read>, key: string, label: string) {
  const box = of(form, key).place?.box
  expect(box, `${key} has a place`).toBeDefined()
  const l = printed(label)
  expect(box!.y, `${key} starts on the ${label} row`).toBeLessThanOrEqual(mid(l).y)
  expect(box!.y + box!.h, `${key} ends on the ${label} row`).toBeGreaterThanOrEqual(mid(l).y)
  expect(box!.x, `${key} starts after ${label}`).toBeGreaterThanOrEqual(l.x + l.w - 0.001)
  const over = words.filter((w) => holds(box!, mid(w.box)))
  expect(over.map((w) => w.text), `${key} is written over no label`).toEqual([])
}

describe('an uploaded order form: each answer in its own place', () => {
  const form = read()

  it('the name goes after NAME:, and stops before the Repeat customer square', () => {
    besideItsLabel(form, 'customerName', 'NAME:')
    const square = ORDER_PAGES[0].layout.spots.find((s) => s.kind === 'tick' && s.box.y < 0.1)!.box
    const name = of(form, 'customerName').place!.box
    expect(name.x + name.w).toBeLessThanOrEqual(square.x)
  })

  it('the address goes on the ADDRESS line, never the city’s', () => {
    besideItsLabel(form, 'address', 'ADDRESS:')
  })

  it('city, state and zip share one row: each after its own label (the PDF prints "CIT Y:")', () => {
    besideItsLabel(form, 'city', 'CIT Y:')
    besideItsLabel(form, 'state', 'STATE:')
    besideItsLabel(form, 'zip', 'ZIP:')
    expect(of(form, 'city').place!.box.x + of(form, 'city').place!.box.w).toBeLessThanOrEqual(printed('STATE:').x)
  })

  it('email and phone, on the panel’s last row (its rule is the panel’s own edge)', () => {
    besideItsLabel(form, 'email', 'EMAIL/PAYPAL:')
    besideItsLabel(form, 'phone', 'PHONE:')
  })

  it('the order date and the ship-by date share a line: each its own half', () => {
    besideItsLabel(form, 'orderDate', 'ORDER DATE:')
    besideItsLabel(form, 'shipBy', 'SHIP BY:')
  })

  it('the repeat-customer tick goes in its square, and every payment option has its square', () => {
    const square = ORDER_PAGES[0].layout.spots.find((s) => s.kind === 'tick' && s.box.y < 0.1)!.box
    expect(of(form, 'repeatCustomer').place?.ticks?.Yes).toEqual(square)
    expect(Object.keys(of(form, 'paymentMethod').place?.ticks ?? {})).toEqual(['CC', 'Cash', 'PayPal', 'Check'])
  })
})
