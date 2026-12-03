// The prepared layout of the test order form (form 15): the page draws grey rules under each row and
// the table's dividers, words are kept as printed (a spaced label is matched when it is looked up), and what a banner hides is gone.
// Needs the git-ignored test forms (docs/private/test-forms, or FORM_TEST_DIR) prepared with
// `npm run forms:prepare -- 15`; without them the check is skipped (CI has no such files).
import { existsSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { layoutFrom } from '../../src/features/forms/layout'

const root = resolve(process.env.FORM_TEST_DIR ?? join(__dirname, '..', '..', '..', '..', 'docs', 'private', 'test-forms'))
const file = join(root, 'prepared', '15-order-form', 'page-1.layout.json')

// (skipIf still runs the body, so the file is only read when it is there.)
const layout = existsSync(file) ? layoutFrom(JSON.parse(readFileSync(file, 'utf8'))) : undefined

describe.skipIf(!layout)('the prepared order form layout', () => {
  const rules = layout?.rules ?? []
  const words = (layout?.words ?? []).map((w) => w.text)

  it('has a grey rule under each row of the customer and order boxes, and under each table row', () => {
    const rows = rules.filter((r) => r.kind === 'h' && r.box.w > 0.8)
    expect(rows.length).toBeGreaterThanOrEqual(10)
    // Under NAME, ADDRESS, CITY, EMAIL, ORDER DATE, ORDER NUMBER (y fractions from the page picture).
    for (const y of [0.096, 0.134, 0.173, 0.287]) expect(rows.some((r) => Math.abs(r.box.y - y) < 0.004)).toBe(true)
    // The five table rows end at these heights.
    for (const y of [0.441, 0.479, 0.518, 0.556, 0.594]) expect(rows.some((r) => Math.abs(r.box.y - y) < 0.004)).toBe(true)
  })

  it('has the table dividers: three vertical rules on each of the five rows', () => {
    const verticals = rules.filter((r) => r.kind === 'v' && r.box.h < 0.05)
    for (const x of [0.575, 0.707, 0.838]) expect(verticals.filter((r) => Math.abs(r.box.x - x) < 0.004).length).toBeGreaterThanOrEqual(5)
  })

  it('keeps the words as printed, and nothing from under the demo banner', () => {
    // (Letter-spaced words are not rewritten: `find` matches "CIT Y:" to "city" when a label is looked up.)
    const squashed = (w: string) => w.replace(/\s+/g, '')
    for (const w of ['CITY:', 'QTY', 'TAX']) expect(words.some((t) => squashed(t) === w)).toBe(true)
    expect(words.join(' ')).not.toMatch(/SIGNATURE/)
    expect(words).not.toContain('SHIPPING METHOD:')
    expect(words).toContain('PAYMENT METHOD:')
  })
})
