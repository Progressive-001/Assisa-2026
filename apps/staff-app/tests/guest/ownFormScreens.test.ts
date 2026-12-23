// @vitest-environment jsdom
// "Upload your own form": the three screens as designed (Upload 1, 2 and 3): the one that asks for the
// file, the one shown while it is read, and "Your form is ready". Only what is drawn is checked here;
// what happens to a file is in ownerOwnForm.test.ts. No network: fetch and the reader are stand-ins,
// nothing is spent.
import { createElement } from 'react'
import { cleanup, fireEvent, render, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { forgetOwner } from '../../src/features/guest/owner'
import { forgetSpent } from '../../src/features/guest/spent'
import { linesFor } from '../../src/features/language/lines'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

// `held`: the reader never comes back, so the screen stays on "reading".
const reader = vi.hoisted(() => ({ held: true, pages: 2, given: [] as string[] }))

vi.mock('../../src/features/forms/prepare', () => ({
  ACCEPT: '.pdf',
  warmUp: () => {},
  closeReader: () => Promise.resolve(),
  prepare: (chosen: File[]) => ((reader.given = chosen.map((f) => f.name)), reader.held ? new Promise(() => {}) : Promise.resolve({ ok: true, files: Array.from({ length: reader.pages }, (_, i) => ({ name: `p${i}`, type: 'image/png', data: 'x' })), layouts: Promise.resolve([]) })),
}))
vi.mock('../../src/features/guest/demoForms', () => ({
  OwnFormError: class OwnFormError extends Error {},
  readOwnForm: () => Promise.resolve({ form: { pages: Array.from({ length: reader.pages }, () => ({})) }, left: [] }),
  placeOwnForm: (own: unknown) => Promise.resolve(own),
}))

import OwnFormUpload from '../../src/ui/molecules/OwnFormUpload'

beforeEach(() => {
  reader.held = true
  reader.pages = 2
  reader.given = []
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

const show = (lang: 'en' | 'pcm', onRead: (...a: unknown[]) => void = () => {}) => render(createElement(OwnFormUpload, { lang, onRead, onSkip: () => {}, onBack: () => {} }))
const give = (container: HTMLElement) => fireEvent.change(container.querySelector('input[type=file]') as HTMLInputElement, { target: { files: [new File(['x'], 'my-form.pdf', { type: 'application/pdf' })] } })

describe('the screen that asks for the form', () => {
  it('has the designed words, one Choose a file button, and no name of a service', () => {
    const { container } = show('en')
    const T = linesFor('en')
    const text = container.textContent ?? ''
    for (const line of [T.demoOwnFormTitle, T.demoOwnFormHeading, T.demoOwnFormLead, T.demoOwnFormDrop, T.demoOwnFormTypes, T.demoOwnFormBlank]) expect(text).toContain(line)
    expect(container.querySelectorAll('.kdo-open')).toHaveLength(1)
    expect(container.querySelector('.kdo-open')?.textContent).toBe('Choose a file')
    expect(container.querySelector('.kdo-backlink')?.textContent).toBe('Back')
    expect(container.querySelector('.kdo-sheet .kdo-zone')).not.toBeNull()
    expect(text).not.toMatch(/OpenAI|Gemini|—/)
  })

  it('says the same in Pidgin, and every new line is there', () => {
    const { container } = show('pcm')
    const T = linesFor('pcm')
    const text = container.textContent ?? ''
    for (const line of [T.demoOwnFormHeading, T.demoOwnFormLead, T.demoOwnFormDrop, T.demoOwnFormTypes, T.demoOwnFormBlank, T.demoOwnFormChoosePhone, T.demoOwnFormPhotos, T.demoOwnFormTypesShort]) {
      expect(line.length).toBeGreaterThan(0)
      expect(text).toContain(line)
    }
    for (const line of [T.demoOwnFormBusy, T.demoOwnFormCancel, T.demoOwnFormReady, T.demoOwnFormStart, T.demoOwnFormAnother, T.demoOwnFormReadyLead({ pages: 2 })]) expect(line.length).toBeGreaterThan(0)
  })

  it('still opens the file chooser from the button, and the camera from the phone’s second button', () => {
    const { container } = show('en')
    const [file, camera] = [...container.querySelectorAll('input[type=file]')] as HTMLInputElement[]
    const chose = vi.spyOn(file, 'click')
    const snapped = vi.spyOn(camera, 'click')
    fireEvent.click(container.querySelector('.kdo-open') as HTMLButtonElement)
    fireEvent.click(container.querySelector('.kdo-photos') as HTMLButtonElement)
    expect(chose).toHaveBeenCalledTimes(1)
    expect(snapped).toHaveBeenCalledTimes(1)
    expect(camera.getAttribute('capture')).toBe('environment')
  })
})

describe('the screen shown while the form is read', () => {
  it('says "Reading your form.", with three chips (the first one now), the file’s name, and a way to cancel', async () => {
    const { container } = show('en')
    give(container)
    await waitFor(() => expect(container.querySelector('.kdo.is-reading')).not.toBeNull())
    const T = linesFor('en')
    const busy = container.querySelector('.kdo.is-reading') as HTMLElement
    expect(busy.getAttribute('role')).toBe('status')
    expect(busy.querySelector('.kdo-title')?.textContent).toBe(T.demoOwnFormBusy)
    expect(T.demoOwnFormBusy).toBe('Reading your form.')
    expect(busy.querySelector('.kdo-file-name')?.textContent).toBe('my-form.pdf')
    expect([...busy.querySelectorAll('.kdo-steps li')].map((li) => li.textContent)).toEqual(['Reading the pages', 'Finding the boxes', 'Writing the questions'])
    expect(busy.querySelector('.kdo-steps li.is-now')?.textContent).toBe('Reading the pages')
    // The page being read is a drawing only, with the line that passes down it; nothing is lit yet.
    expect(busy.querySelector('.kdo-draw')?.getAttribute('aria-hidden')).toBe('true')
    expect(busy.querySelector('.kdo-sheet .kdo-scan-line')).not.toBeNull()
    expect(busy.querySelectorAll('.kdo-draw-grid .is-found')).toHaveLength(0)
    // Not in the design: a spinner, a clock, or a line about how long it takes.
    expect(busy.querySelector('.kdo-spinner, .kdo-clock, .kdo-note')).toBeNull()
    // Cancel goes back to the first screen.
    expect(busy.querySelector('.kdo-backlink')?.textContent).toBe(T.demoOwnFormCancel)
    fireEvent.click(busy.querySelector('.kdo-backlink') as HTMLButtonElement)
    expect(container.querySelector('.kdo.is-reading')).toBeNull()
    expect(container.querySelector('.kdo-zone')).not.toBeNull()
  })
})

describe('"Your form is ready"', () => {
  it('waits for Start filling before it goes on, with every box lit and her cursor on the first', async () => {
    reader.held = false
    const onRead = vi.fn()
    const { container } = show('en', onRead)
    give(container)
    await waitFor(() => expect(container.querySelector('.kdo.is-ready')).not.toBeNull())
    const T = linesFor('en')
    const ready = container.querySelector('.kdo.is-ready') as HTMLElement
    expect(ready.querySelector('.kdo-title')?.textContent).toBe('Your form is ready.')
    expect(ready.querySelector('.kdo-lead')?.textContent).toBe(T.demoOwnFormReadyLead({ pages: 2 }))
    expect(ready.querySelector('.kdo-lead')?.textContent).toContain('both pages')
    expect(ready.querySelector('.kdo-file-pages')?.textContent).toBe('Page 1 of 2')
    expect(ready.querySelectorAll('.kdo-draw-grid .is-found')).toHaveLength(8)
    expect(ready.querySelector('.kdo-draw-grid .kdo-tag')?.textContent).toBe('Assisa pilot')
    expect(ready.querySelector('.kdo-scan-line')).toBeNull()
    // Nothing goes on by itself.
    expect(onRead).not.toHaveBeenCalled()
    fireEvent.click(ready.querySelector('.kdo-open') as HTMLButtonElement)
    expect(onRead).toHaveBeenCalledTimes(1)
  })

  it('"Choose another file" goes back to the first screen without starting', async () => {
    reader.held = false
    const onRead = vi.fn()
    const { container } = show('en', onRead)
    give(container)
    await waitFor(() => expect(container.querySelector('.kdo.is-ready')).not.toBeNull())
    expect(container.querySelector('.kdo-other')?.textContent).toBe('Choose another file')
    fireEvent.click(container.querySelector('.kdo-other') as HTMLButtonElement)
    expect(container.querySelector('.kdo.is-ready')).toBeNull()
    expect(container.querySelector('.kdo-zone')).not.toBeNull()
    expect(onRead).not.toHaveBeenCalled()
  })

  it('names the pages as they are: one page, two, or more', () => {
    const T = linesFor('en')
    expect(T.demoOwnFormReadyLead({ pages: 1 })).toContain('on your form.')
    expect(T.demoOwnFormReadyLead({ pages: 2 })).toContain('on both pages.')
    expect(T.demoOwnFormReadyLead({ pages: 3 })).toContain('on all 3 pages.')
  })
})

describe('several photos: put the pages in order first', () => {
  const photo = (name: string, size = 1200) => new File([new Uint8Array(size)], name, { type: 'image/jpeg', lastModified: 1 })
  const photos = (container: HTMLElement, names: string[]) => fireEvent.change(container.querySelector('input[type=file]') as HTMLInputElement, { target: { files: names.map((n) => photo(n)) } })
  const names = (container: HTMLElement) => [...container.querySelectorAll('.kdo-pages li:not(.kdo-add) .kdo-page-name span')].map((e) => (e.textContent ?? '').split(' · ')[0])

  it('shows each photo as a numbered page, and reads nothing yet', () => {
    const { container } = show('en')
    photos(container, ['a.jpg', 'b.jpg', 'c.jpg'])
    const T = linesFor('en')
    expect(container.querySelector('.kdo.is-order')).not.toBeNull()
    expect(container.querySelector('.kdo-title')?.textContent).toBe('Three pages. Is this the right order?')
    expect(container.textContent).toContain(T.demoOwnFormOrderLead)
    expect(container.textContent).toContain(T.demoOwnFormOrderNote)
    expect([...container.querySelectorAll('.kdo-num')].map((e) => e.textContent)).toEqual(['1', '2', '3'])
    expect(names(container)).toEqual(['a.jpg', 'b.jpg', 'c.jpg'])
    expect(container.querySelector('.kdo-add button')?.textContent).toBe('Add a page')
    expect(container.querySelector('.kdo-sheet.is-order .kdo-open')?.textContent).toBe('Read my form')
    expect(reader.given).toEqual([])
    expect(container.textContent).not.toMatch(/OpenAI|Gemini|—/)
  })

  it('moves a page earlier or later, and the first and last cannot go further', () => {
    const { container } = show('en')
    photos(container, ['a.jpg', 'b.jpg', 'c.jpg'])
    const tool = (label: string) => container.querySelector(`button[aria-label="${label}"]`) as HTMLButtonElement
    expect(tool('Move page 1 earlier').disabled).toBe(true)
    expect(tool('Move page 3 later').disabled).toBe(true)
    fireEvent.click(tool('Move page 3 earlier'))
    expect(names(container)).toEqual(['a.jpg', 'c.jpg', 'b.jpg'])
    fireEvent.click(tool('Move page 1 later'))
    expect(names(container)).toEqual(['c.jpg', 'a.jpg', 'b.jpg'])
  })

  it('removes a page, and removing the last one goes back to the first screen', () => {
    const { container } = show('en')
    photos(container, ['a.jpg', 'b.jpg'])
    fireEvent.click(container.querySelector('button[aria-label="Remove page 1"]') as HTMLButtonElement)
    expect(names(container)).toEqual(['b.jpg'])
    expect(container.querySelector('.kdo-title')?.textContent).toBe('One page. Shall I read it?')
    fireEvent.click(container.querySelector('button[aria-label="Remove page 1"]') as HTMLButtonElement)
    expect(container.querySelector('.kdo.is-order')).toBeNull()
    expect(container.querySelector('.kdo-zone')).not.toBeNull()
  })

  it('adds a page at the end, never the same photo twice, and no more than six', () => {
    const { container } = show('en')
    photos(container, ['a.jpg', 'b.jpg'])
    const more = () => container.querySelector('.kdo.is-order > input[type=file]') as HTMLInputElement
    fireEvent.change(more(), { target: { files: [photo('b.jpg'), photo('c.jpg')] } })
    expect(names(container)).toEqual(['a.jpg', 'b.jpg', 'c.jpg'])
    fireEvent.change(more(), { target: { files: ['d', 'e', 'f', 'g'].map((n) => photo(`${n}.jpg`)) } })
    expect(names(container)).toHaveLength(6)
    expect(container.querySelector('.kdo-add')).toBeNull()
  })

  it('"Read my form" reads the pages in the order shown', async () => {
    const { container } = show('en')
    photos(container, ['a.jpg', 'b.jpg', 'c.jpg'])
    fireEvent.click(container.querySelector('button[aria-label="Move page 3 earlier"]') as HTMLButtonElement)
    fireEvent.click(container.querySelector('.kdo-sheet.is-order .kdo-open') as HTMLButtonElement)
    await waitFor(() => expect(container.querySelector('.kdo.is-reading')).not.toBeNull())
    expect(reader.given).toEqual(['a.jpg', 'c.jpg', 'b.jpg'])
  })

  it('keeps six photos at most, and says so', () => {
    const { container } = show('en')
    photos(container, ['a.jpg', 'b.jpg', 'c.jpg', 'd.jpg', 'e.jpg', 'f.jpg', 'g.jpg', 'h.jpg'])
    expect(names(container)).toEqual(['a.jpg', 'b.jpg', 'c.jpg', 'd.jpg', 'e.jpg', 'f.jpg'])
    expect(container.querySelector('.kdo.is-order [role="alert"]')?.textContent).toBe(linesFor('en').demoOwnFormSix)
    // Six is not too many: nothing is said.
    cleanup()
    const { container: six } = show('en')
    photos(six, ['a.jpg', 'b.jpg', 'c.jpg', 'd.jpg', 'e.jpg', 'f.jpg'])
    expect(six.querySelector('.kdo.is-order [role="alert"]')).toBeNull()
  })

  it('says a photo is too big when it is chosen, before any order is set', () => {
    const { container } = show('en')
    fireEvent.change(container.querySelector('input[type=file]') as HTMLInputElement, { target: { files: [photo('a.jpg'), photo('big.jpg', 5 * 1024 * 1024)] } })
    expect(container.querySelector('.kdo.is-order')).toBeNull()
    expect(container.querySelector('[role="alert"]')?.textContent).toBe(linesFor('en').demoOwnFormTooBig)
    expect(reader.given).toEqual([])
  })

  it('Back lets the photos go, and one file alone is read straight away', () => {
    const { container } = show('en')
    photos(container, ['a.jpg', 'b.jpg'])
    fireEvent.click(container.querySelector('.kdo-backlink') as HTMLButtonElement)
    expect(container.querySelector('.kdo.is-order')).toBeNull()
    expect(container.querySelector('.kdo-zone')).not.toBeNull()
    give(container)
    expect(container.querySelector('.kdo.is-order')).toBeNull()
    expect(reader.given).toEqual(['my-form.pdf'])
  })

  it('has every line in Pidgin too', () => {
    const T = linesFor('pcm')
    for (const line of [T.demoOwnFormOrderTitle({ pages: 1 }), T.demoOwnFormOrderTitle({ pages: 3 }), T.demoOwnFormOrderLead, T.demoOwnFormPageN({ page: 1 }), T.demoOwnFormEarlier({ page: 2 }), T.demoOwnFormLater({ page: 2 }), T.demoOwnFormRemove({ page: 2 }), T.demoOwnFormAddPage, T.demoOwnFormReadMine, T.demoOwnFormOrderNote]) {
      expect(line.length).toBeGreaterThan(0)
      expect(line).not.toContain('—')
    }
  })
})
