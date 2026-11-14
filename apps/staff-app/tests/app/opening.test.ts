// A page opened by its address (a reload, a colleague's link) before its request has arrived from
// the server says it is opening it, never "not found" about something it hasn't looked for yet.
import { createElement, type ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { StoreContext, type Store } from '../../src/app/store'
import RequestDetailScreen from '../../src/ui/screens/RequestDetailScreen'
import RequestScreen from '../../src/ui/screens/RequestScreen'
import type { Staff } from '../../src/types'

const STAFF: Staff = { id: 's1', name: 'T. Bello', role: 'Customer service officer', branch: 'Yaba Branch' }

function page(child: ReactNode, state: 'loading' | 'saved'): string {
  const store = { session: STAFF, requests: [], forms: [], go: () => {}, discard: () => {}, readBack: () => {}, saving: { state, savedIds: new Set(), unsaved: 0, savedAt: 0 } } as unknown as Store
  return renderToStaticMarkup(createElement(StoreContext.Provider, { value: store }, child))
}

describe('a request opened by its address', () => {
  it('says it is opening while the requests are still on their way', () => {
    for (const screen of [RequestDetailScreen, RequestScreen]) {
      const html = page(createElement(screen, { id: 'AR-7K2MQ9' }), 'loading')
      expect(html).toContain('Opening the request…')
      expect(html).toContain('role="status"')
      expect(html).not.toMatch(/not found|no longer available/)
    }
  })

  it('says so, with a way back, once they have arrived and it isn’t among them', () => {
    const detail = page(createElement(RequestDetailScreen, { id: 'AR-NOSUCH' }), 'saved')
    expect(detail).toContain('Request not found')
    expect(detail).toContain('← Requests')
    const live = page(createElement(RequestScreen, { id: 'AR-NOSUCH' }), 'saved')
    expect(live).toContain('This request is no longer available')
    expect(live).toContain('← Dashboard')
  })
})
