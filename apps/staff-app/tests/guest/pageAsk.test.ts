// The pages of the bank's own form on /try. A guest's page comes from the public demo list
// (server/demoForms.ts) and must be asked for as a guest: asked for with a staff member's headers the
// server refuses it, the image never arrives, and the panel shows only its loading sketch — the
// "charts" under the conversation. The flag is read when the request is made, so it must be set
// before any form can be chosen; being at /try is enough on its own.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { isGuest, setGuest } from '../../src/features/guest/guest'
import { pageUrl } from '../../src/features/forms/formsApi'
import type { Staff } from '../../src/types'

const STAFF: Staff = { id: 'a', name: 'A. Johnson', role: 'Customer service officer', branch: 'Ikoyi Branch' }

const asPage = (path = '/try') => {
  vi.stubGlobal('window', { location: { pathname: path } })
}

beforeEach(() => {
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, blob: async () => new Blob(['x'], { type: 'image/svg+xml' }) })))
  vi.stubGlobal('URL', { createObjectURL: () => 'blob:page', revokeObjectURL: () => {} })
})

afterEach(() => {
  setGuest(false)
  vi.unstubAllGlobals()
})

describe('a guest’s form pages', () => {
  it('are asked for as a guest at /try, even before the store says so', async () => {
    asPage('/try')
    setGuest(false) // the store has not run its effect yet: the address alone must decide
    await pageUrl(STAFF, 'meridian-personal-ao-01', 1)
    const [url, init] = vi.mocked(fetch).mock.calls[0]
    expect(String(url)).toBe('/api/demo/forms/meridian-personal-ao-01/pages/1')
    expect(init?.headers).toBeUndefined()
  })

  it('are the staff route for a signed-in staff member, away from /try', async () => {
    asPage('/console')
    setGuest(false)
    await pageUrl(STAFF, 'a-published-form', 2)
    const [url, init] = vi.mocked(fetch).mock.calls[0]
    expect(String(url)).toBe('/api/forms/a-published-form/pages/2')
    expect(init?.headers).toBeDefined()
  })

  it('a set guest flag is a guest anywhere', async () => {
    asPage('/console')
    setGuest(true)
    expect(isGuest()).toBe(true)
    await pageUrl(STAFF, 'own-upload', 1)
    expect(String(vi.mocked(fetch).mock.calls[0][0])).toBe('/api/demo/forms/own-upload/pages/1')
  })

  it('/try is a guest even with the flag off', () => {
    asPage('/try/')
    setGuest(false)
    expect(isGuest()).toBe(true)
  })
})
