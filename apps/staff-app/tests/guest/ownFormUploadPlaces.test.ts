// @vitest-environment jsdom
// The visitor's own form is put on the page's real boxes: the upload screen asks for that after the
// reading comes back (a screen that skipped it would fill the form at the reader's rough guesses).
// No network: the reading and the page work are stand-ins, and nothing is spent.
import { createElement } from 'react'
import { cleanup, fireEvent, render, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { normalise } from '../../src/features/forms/normalise'
import type { Workflow } from '../../src/types'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const field = { label: 'Mobile number', printed_text: 'Mobile Number', kind: 'phone', who_fills: 'customer', sensitive: 'none', required: true, options: [], question: 'Your mobile number?', simpler: 'Your phone?', ask_for: null, page: 1, box: { x: 0.5, y: 0.6, w: 0.3, h: 0.03 }, option_boxes: [] }
const raw = { form_name: 'Card', institution: null, summary: 'A test.', readable: true, problems: [], identity_needed: false, identity_reason: null, sections: [{ title: 'Details', fields: [field] }] }
const read = normalise(raw, 'demo-form-x', [{ w: 1000, h: 1400 }])
if (!read.ok) throw new Error('the test form must read')
const form = read.form as Workflow
const layout = { words: [{ text: 'Mobile Number', box: { x: 0.55, y: 0.28, w: 0.12, h: 0.012 } }], spots: [{ kind: 'box', box: { x: 0.55, y: 0.3, w: 0.3, h: 0.02 } }] }

vi.mock('../../src/features/forms/prepare', () => ({
  ACCEPT: '.pdf',
  warmUp: () => {},
  closeReader: () => Promise.resolve(),
  prepare: () => Promise.resolve({ ok: true, files: [{ name: 'f.pdf', type: 'image/png', data: 'AA==', preview: '' }], layouts: Promise.resolve([layout]) }),
}))
vi.mock('../../src/features/guest/demoForms', async (actual) => {
  const real = await actual<typeof import('../../src/features/guest/demoForms')>()
  return { ...real, readOwnForm: vi.fn(() => Promise.resolve({ form, left: [], raw })), placeOwnForm: vi.fn(real.placeOwnForm) }
})

import * as demoForms from '../../src/features/guest/demoForms'
import OwnFormUpload from '../../src/ui/molecules/OwnFormUpload'

afterEach(cleanup)

describe('the visitor’s upload screen', () => {
  it('places the form on the page’s boxes before handing it on', async () => {
    const onRead = vi.fn()
    const { container } = render(createElement(OwnFormUpload, { lang: 'en', onRead, onSkip: () => {} }))
    const input = container.querySelector('input[type=file]') as HTMLInputElement
    fireEvent.change(input, { target: { files: [new File(['x'], 'f.pdf', { type: 'application/pdf' })] } })
    // The form is placed while the screen says "Reading your form"; it is handed on at "Start filling".
    const start = await waitFor(() => {
      const b = container.querySelector('.kdo.is-ready .kdo-open') as HTMLButtonElement | null
      if (!b) throw new Error('not ready yet')
      return b
    })
    expect(demoForms.placeOwnForm).toHaveBeenCalledTimes(1)
    expect(onRead).not.toHaveBeenCalled()
    fireEvent.click(start)
    expect(onRead).toHaveBeenCalledTimes(1)
    const given = onRead.mock.calls[0][0] as { form: Workflow }
    // The box found on the page, not where the reader guessed.
    expect(form.fields.find((f) => f.key === 'phone')?.place?.box).toEqual({ x: 0.5, y: 0.6, w: 0.3, h: 0.03 })
    expect(given.form.fields.find((f) => f.key === 'phone')?.place?.box).toEqual({ x: 0.55, y: 0.3, w: 0.3, h: 0.02 })
  })
})
