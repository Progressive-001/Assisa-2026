// @vitest-environment jsdom
// The owner may try "Upload your own form" many times a day; a visitor still may not. The server decides
// (GET /api/demo/form → { owner }); the browser only stops blocking repeats when it is told yes.
// No network: fetch is a stand-in, the reader is a stand-in, nothing is spent.
import { createElement } from 'react'
import { cleanup, fireEvent, render, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { demosLeft, forgetSpent, noteDemoStarted, spentDemos } from '../../src/features/guest/spent'
import { forgetOwner, isOwner, loadOwner, setOwner } from '../../src/features/guest/owner'
import { linesFor } from '../../src/features/language/lines'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const REFUSED = 'You’ve already tried your own form today. You can have one more read tomorrow.'

vi.mock('../../src/features/forms/prepare', () => ({
  ACCEPT: '.pdf',
  warmUp: () => {},
  closeReader: () => Promise.resolve(),
  prepare: () => Promise.resolve({ ok: true, files: [{ name: 'f.pdf', type: 'image/png', data: 'AA==', preview: '' }], layouts: Promise.resolve([]) }),
}))
vi.mock('../../src/features/guest/demoForms', async (actual) => {
  const real = await actual<typeof import('../../src/features/guest/demoForms')>()
  return { ...real, readOwnForm: vi.fn(() => Promise.reject(new real.OwnFormError(REFUSED))) }
})

import OwnFormUpload from '../../src/ui/molecules/OwnFormUpload'

const answers = (owner: unknown) => vi.fn(() => Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({ owner }) }) as unknown as Promise<Response>)

beforeEach(() => {
  forgetOwner()
  forgetSpent()
  // The upload box asks too; a visitor's answer unless a test says otherwise.
  vi.stubGlobal('fetch', answers(false))
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  forgetOwner()
  forgetSpent()
})

const choose = (container: HTMLElement) => {
  const input = container.querySelector('input[type=file]') as HTMLInputElement
  fireEvent.change(input, { target: { files: [new File(['x'], 'f.pdf', { type: 'application/pdf' })] } })
}

describe('knowing the owner', () => {
  it('asks once, and is the owner only when the server says so', async () => {
    const fetcher = answers(true)
    vi.stubGlobal('fetch', fetcher)
    expect(isOwner()).toBe(false)
    loadOwner()
    loadOwner()
    await waitFor(() => expect(isOwner()).toBe(true))
    expect(fetcher).toHaveBeenCalledTimes(1)
    expect(fetcher.mock.calls[0]).toContain('/api/demo/form')
  })

  it('is not the owner when the answer is no, or anything else', async () => {
    vi.stubGlobal('fetch', answers('yes'))
    loadOwner()
    await Promise.resolve()
    await new Promise((r) => setTimeout(r, 0))
    expect(isOwner()).toBe(false)
  })
})

describe('the hour’s allowance of demos', () => {
  it('still runs out for a visitor', () => {
    noteDemoStarted()
    noteDemoStarted()
    expect(demosLeft(spentDemos())).toBe(0)
  })

  it('never runs out for the owner', () => {
    setOwner(true)
    noteDemoStarted()
    noteDemoStarted()
    noteDemoStarted()
    expect(demosLeft(spentDemos())).toBe(2)
  })
})

describe('the upload box after a refusal', () => {
  it('locks a visitor out for the day and offers the example instead', async () => {
    const { container, findByRole, queryByText } = render(createElement(OwnFormUpload, { lang: 'en', onRead: () => {}, onSkip: () => {} }))
    choose(container)
    const alert = await findByRole('alert')
    expect(alert.textContent).toBe(linesFor('en').demoOwnFormSpent)
    expect(queryByText(linesFor('en').demoOwnFormBack)).not.toBeNull()
  })

  it('lets the owner try again: the server’s own line is shown and nothing is locked', async () => {
    vi.stubGlobal('fetch', answers(true))
    const { container, findByRole, queryByText } = render(createElement(OwnFormUpload, { lang: 'en', onRead: () => {}, onSkip: () => {} }))
    await waitFor(() => expect(isOwner()).toBe(true))
    choose(container)
    const alert = await findByRole('alert')
    expect(alert.textContent).toBe(REFUSED)
    expect(queryByText(linesFor('en').demoOwnFormBack)).toBeNull()
    expect(container.querySelector('.kdo-open')).not.toBeNull()
  })
})

