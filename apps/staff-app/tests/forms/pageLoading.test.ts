// A page of the bank's real form, while its picture is on its way: the shape of a form with a loader,
// said to a screen reader as loading. Never a blank sheet, and nothing written on it until it is there.
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { RealPage } from '../../src/ui/organisms/RealForm'
import type { Workflow } from '../../src/types'

const FORM = { id: 'form-1', name: 'Debit Card Application Form', fields: [], pages: [{ w: 1240, h: 1754 }] } as unknown as Workflow
const page = (url?: string) => renderToStaticMarkup(createElement(RealPage, { form: FORM, n: 1, url }, createElement('b', { className: 'ink' }, 'Ada Eze')))

describe('a page of the real form, before its picture arrives', () => {
  it('shows the shape of a form and a loader, and says it is loading', () => {
    const html = page()
    expect(html).toContain('role="status"')
    expect(html).toContain('aria-label="Loading page 1"')
    expect(html).toContain('class="rf-sketch"')
    expect(html).toContain('class="rf-wait"')
    // The sketch and the loader are pictures: only "Loading page 1" is read out.
    expect(html.match(/aria-hidden="true"/g)).toHaveLength(2)
  })

  it('writes nothing on it yet, with or without the picture’s address', () => {
    expect(page()).not.toContain('Ada Eze')
    // The address is known but the picture hasn't loaded: still the loading state.
    const waiting = page('/api/forms/form-1/pages/1')
    expect(waiting).toContain('<img')
    expect(waiting).toContain('rf-loading')
    expect(waiting).not.toContain('Ada Eze')
  })

  it('keeps the page’s own shape, so nothing jumps when the picture arrives', () => {
    expect(page()).toMatch(/aspect-ratio:\s*1240\s*\/\s*1754/)
  })
})
