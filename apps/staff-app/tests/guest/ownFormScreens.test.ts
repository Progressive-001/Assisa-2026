// @vitest-environment jsdom
// "Upload your own form": the screen that asks for the file, and the one shown while it is read, as designed
// (Upload1 and Upload2). Only what is drawn is checked here; what happens to a file is in ownerOwnForm.test.ts.
// No network: fetch is a stand-in, the reader is held, nothing is spent.
import { createElement } from 'react'
import { cleanup, fireEvent, render, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { forgetOwner } from '../../src/features/guest/owner'
import { forgetSpent } from '../../src/features/guest/spent'
import { linesFor } from '../../src/features/language/lines'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

vi.mock('../../src/features/forms/prepare', () => ({
  ACCEPT: '.pdf',
  warmUp: () => {},
  closeReader: () => Promise.resolve(),
  // Never settles: the screen stays on "reading".
  prepare: () => new Promise(() => {}),
}))

import OwnFormUpload from '../../src/ui/molecules/OwnFormUpload'

beforeEach(() => {
  forgetOwner()
  forgetSpent()
  vi.stubGlobal('fetch', vi.fn(() => Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({ owner: false }) }) as unknown as Promise<Response>))
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  forgetOwner()
  forgetSpent()
})

const show = (lang: 'en' | 'pcm') => render(createElement(OwnFormUpload, { lang, onRead: () => {}, onSkip: () => {} }))

describe('the screen that asks for the form', () => {
  it('has the designed words, one Choose a file button, and no name of a service', () => {
    const { container } = show('en')
    const T = linesFor('en')
    const text = container.textContent ?? ''
    for (const line of [T.demoOwnFormTitle, T.demoOwnFormHeading, T.demoOwnFormLead, T.demoOwnFormDrop, T.demoOwnFormTypes, T.demoOwnFormBlank]) expect(text).toContain(line)
    expect(container.querySelectorAll('.kdo-open')).toHaveLength(1)
    expect(container.querySelector('.kdo-open')?.textContent).toBe('Choose a file')
    expect(container.querySelector('.kdo-sheet .kdo-zone')).not.toBeNull()
    expect(text).not.toMatch(/OpenAI|Gemini|—/)
  })

  it('says the same in Pidgin, and every new line is there', () => {
    const { container } = show('pcm')
    const T = linesFor('pcm')
    const text = container.textContent ?? ''
    for (const line of [T.demoOwnFormHeading, T.demoOwnFormLead, T.demoOwnFormDrop, T.demoOwnFormTypes, T.demoOwnFormBlank]) {
      expect(line.length).toBeGreaterThan(0)
      expect(text).toContain(line)
    }
  })

  it('still opens the file chooser from the button', () => {
    const { container } = show('en')
    const input = container.querySelector('input[type=file]') as HTMLInputElement
    const click = vi.spyOn(input, 'click')
    fireEvent.click(container.querySelector('.kdo-open') as HTMLButtonElement)
    expect(click).toHaveBeenCalledTimes(1)
  })
})

describe('the screen shown while the form is read', () => {
  it('keeps the steps, the clock and the wait line, as small pills with the first one now', async () => {
    const { container } = show('en')
    const input = container.querySelector('input[type=file]') as HTMLInputElement
    fireEvent.change(input, { target: { files: [new File(['x'], 'my-form.pdf', { type: 'application/pdf' })] } })
    await waitFor(() => expect(container.querySelector('.kdo-busy')).not.toBeNull())
    const T = linesFor('en')
    const busy = container.querySelector('.kdo-busy') as HTMLElement
    expect(busy.getAttribute('role')).toBe('status')
    expect(busy.textContent).toContain(T.demoOwnFormBusy)
    expect(busy.textContent).toContain('my-form.pdf')
    expect(busy.textContent).toContain(T.demoOwnFormSlow)
    expect(busy.querySelectorAll('.kdo-steps li')).toHaveLength(4)
    expect(busy.querySelector('.kdo-steps li.is-now')?.textContent).toContain('Opening your form')
    expect(busy.querySelector('.kdo-clock')?.textContent).toBe('0:00')
    // The page being read is a drawing only.
    expect(busy.querySelector('.kdo-scan')?.getAttribute('aria-hidden')).toBe('true')
  })
})
