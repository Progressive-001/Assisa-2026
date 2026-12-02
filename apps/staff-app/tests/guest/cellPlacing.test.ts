// Letters and digits written into a row of cells sit inside the drawn cells, one per cell. The
// screen divides a cells field's box into equal cells, so that box must be exactly the drawn
// cells: not the whole place, which can also hold a printed sign before them (₦ on the amount).
import { describe, expect, it } from 'vitest'
import { COMPLAINT_FORM } from '../../src/data/complaintForm'
import { complaintHandover } from '../../src/features/guest/complaintHandover'
import { A4_HEIGHT, A4_WIDTH, cellSpan } from '../../src/features/guest/formFirstForm'
import { SCENARIOS } from '../../src/features/guest/scenarios'

describe('cells are written inside their drawn cells', () => {
  it('cellSpan is the first cell to the last, not the whole box', () => {
    const box = { x: 0.1, y: 0.5, w: 0.4, h: 0.03 }
    const cells = [0, 1, 2].map((i) => ({ x: 0.13 + i * 0.1, y: 0.5, w: 0.1, h: 0.03 }))
    const span = cellSpan(cells, box)
    expect(span.x).toBeCloseTo(0.13)
    expect(span.w).toBeCloseTo(0.3)
    expect(span.y).toBe(box.y)
    expect(cellSpan([], box)).toBe(box)
  })

  it('on the complaint form, every cells field lines up with its drawn cells (the ₦ amount too)', () => {
    const handed = complaintHandover(SCENARIOS[2])
    const cellsFields = handed.fields.filter((f) => f.type === 'cells')
    expect(cellsFields.length).toBeGreaterThanOrEqual(4)
    for (const field of cellsFields) {
      const def = COMPLAINT_FORM.fields.find((d) => field.id === d.key || field.id.startsWith(`${d.key}`))
      const cells = def?.place?.cells
      expect(cells?.length, field.id).toBeTruthy()
      if (!cells) continue
      const left = Math.min(...cells.map((c) => c.x)) * A4_WIDTH
      const right = Math.max(...cells.map((c) => c.x + c.w)) * A4_WIDTH
      // Within a point of the drawn cells at both ends, so each of the equal cells matches its square.
      expect(Math.abs(field.x - left), `${field.id} left`).toBeLessThanOrEqual(1)
      expect(Math.abs(field.x + field.w - right), `${field.id} right`).toBeLessThanOrEqual(1)
      expect(field.cellCount).toBe(cells.length)
    }
    // The amount is the one with a printed ₦ before its cells: its field starts after the sign.
    const amount = cellsFields.find((f) => f.id.startsWith('amount'))
    const amountDef = COMPLAINT_FORM.fields.find((d) => d.key === 'amount')
    expect(amount && amountDef?.place).toBeTruthy()
    if (amount && amountDef?.place) expect(amount.x).toBeGreaterThan(amountDef.place.box.x * A4_WIDTH + 10)
    expect(A4_HEIGHT).toBeGreaterThan(0)
  })
})
