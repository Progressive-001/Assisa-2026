// The details Assisa could not find a box for are not written on the real form's pages. Staff see them
// on a sheet after the pages, each with its label and its answer.
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { unplacedAnswers } from '../../src/features/forms/realPage'
import RealForm from '../../src/ui/organisms/RealForm'
import type { AssistedRequest, FieldDef, Workflow } from '../../src/types'

vi.mock('../../src/app/store', () => ({ useStore: () => ({ session: null }) }))

const def = (key: string, label: string, extra: Partial<FieldDef> = {}): FieldDef => ({ key, label, kind: 'text', route: 'ai', required: false, critical: false, ...extra })
const placed = def('surname', 'Surname', { place: { page: 1, box: { x: 0.1, y: 0.2, w: 0.4, h: 0.03 } } })
const loose = def('note', 'Delivery note')
const staffOnly = def('officer', 'Officer', { route: 'staff-only' })
const form = (fields: FieldDef[]) => ({ id: 'own-1', name: 'My form', fields, pages: [] }) as unknown as Workflow
const request = (values: AssistedRequest['values']) => ({ id: 'r1', values }) as unknown as AssistedRequest
const html = (fields: FieldDef[], values: AssistedRequest['values'], canEdit = false) =>
  renderToStaticMarkup(
    createElement(RealForm, {
      request: request(values),
      form: form(fields),
      live: false,
      canEdit,
      onEditKey: () => {},
      editing: null,
      editor: () => null,
      stateOf: () => '',
    }),
  )
const said = (value: string, extra = {}) => ({ value, source: 'customer', ...extra }) as AssistedRequest['values'][string]

describe('the extra details on the staff form', () => {
  it('lists each unplaced detail with its label and answer', () => {
    const out = html([placed, loose], { surname: said('Okafor'), note: said('Please call me before delivery.') })
    expect(out).toContain('Extra details')
    expect(out).toContain('Answers that have no box on the form')
    expect(out).toContain('Delivery note')
    expect(out).toContain('Please call me before delivery.')
    // A placed detail is on its page, not in this list.
    expect(out).not.toContain('>Surname<')
  })

  it('says a skipped detail was skipped, and an empty one was not answered', () => {
    expect(html([loose], { note: said('', { skipped: true }) })).toContain('Skipped')
    const empty = html([loose], { note: said('') })
    expect(empty).toContain('Not answered')
    expect(empty).not.toContain('Skipped')
  })

  it('offers a button to correct an answer only when staff may edit', () => {
    const values = { note: said('Please call me.') }
    const editable = html([loose], values, true)
    expect(editable).toContain('<button')
    expect(editable).toContain('Delivery note: correct this')
    expect(html([loose], values, false)).not.toContain('<button')
  })

  it('is not there when every detail has a box, or nothing unplaced was answered', () => {
    expect(html([placed], { surname: said('Okafor') })).not.toContain('Extra details')
    expect(html([placed, loose], { surname: said('Okafor') })).not.toContain('Extra details')
  })

  it('leaves out boxes that are for staff', () => {
    expect(unplacedAnswers(form([placed, loose, staffOnly]), request({ note: said('x'), officer: said('y') })).map((d) => d.key)).toEqual(['note'])
  })
})
