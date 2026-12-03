// @vitest-environment jsdom
// "The server can't check the sign-in right now" (503) is not "signed out": the console keeps the session
// and the conversation in memory, shows a calm note, and asks again with a longer pause each time. Only
// the server's own "not signed in" (401) ends the session. Nothing real is called: fetch is a fake.
import { createElement, useEffect, type ReactElement } from 'react'
import { act, cleanup, render } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { StoreProvider } from '../../src/app/store/StoreProvider'
import { useStore, type Store } from '../../src/app/store'
import { fetchMe, reconnectDelay, signOutOnServer } from '../../src/features/staff/staffApi'
import type { Staff } from '../../src/types'

const staff: Staff = { id: 'ada@bank.example', email: 'ada@bank.example', name: 'Ada', branch: 'Ikeja Branch', access: 'staff', role: 'Branch staff' }

let meCalls = 0
let meAnswer: { status: number; body: unknown } = { status: 503, body: { unavailable: true } }
function fakeFetch(input: unknown) {
  const url = String(input)
  if (url.includes('/api/staff/me')) {
    meCalls += 1
    return Promise.resolve(new Response(JSON.stringify(meAnswer.body), { status: meAnswer.status }))
  }
  if (url.includes('/api/staff/sign-out')) return Promise.resolve(new Response(JSON.stringify({ ok: true }), { status: 200 }))
  return Promise.resolve(new Response(JSON.stringify({}), { status: 503 }))
}

beforeEach(() => {
  meCalls = 0
  meAnswer = { status: 503, body: { unavailable: true } }
  vi.stubGlobal('fetch', vi.fn(fakeFetch))
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('the browser’s side of "can’t check right now"', () => {
  it('a 503 from "who am I" is "unavailable", never "signed out" or "offline"', async () => {
    expect(await fetchMe()).toEqual({ mode: 'unavailable' })
    meAnswer = { status: 401, body: { mode: 'accounts', ready: true, signedIn: false } }
    expect(await fetchMe()).toEqual({ mode: 'accounts', ready: true, staff: undefined })
  })

  it('asks again after 5 s, then 10 s, 20 s, up to a minute', () => {
    expect([0, 1, 2, 3, 4, 5, 9].map(reconnectDelay)).toEqual([5000, 10_000, 20_000, 40_000, 60_000, 60_000, 60_000])
  })

  it('a sign-out that the server could not record everywhere gives back its honest message', async () => {
    const message = 'Signed out on this device. We could not confirm sign-out everywhere; please sign out again shortly.'
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ ok: true, everywhere: false, message }), { status: 200 })))
    expect(await signOutOnServer()).toBe(message)
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ ok: true }), { status: 200 })))
    expect(await signOutOnServer()).toBeUndefined()
  })
})

describe('the console while the server can’t check the sign-in', () => {
  // The store as the last render gave it (set after the render, in an effect).
  const held: { store?: Store } = {}
  function Probe(): ReactElement | null {
    const current = useStore()
    useEffect(() => {
      held.store = current
    })
    return null
  }
  const store = new Proxy({} as Store, { get: (_t, key) => held.store?.[key as keyof Store] })
  const mount = () => render(createElement(StoreProvider, null, createElement(Probe)))
  const tick = (ms: number) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)))

  it('keeps the session and the conversation, says "reconnecting", backs off, and recovers; only a 401 signs out', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'] })
    mount()
    await act(async () => store.signIn(staff))
    await act(async () => store.startRequest('txn-complaint'))
    const id = store.requests[0].id
    const chatBefore = store.requests[0].chat.length
    expect(chatBefore).toBeGreaterThan(0)

    // Activity, then the 30 s ping: the answer is 503.
    await tick(1_000)
    window.dispatchEvent(new Event('pointerdown'))
    await tick(31_000)
    expect(meCalls).toBe(1)
    expect(store.reconnecting).toBe(true)
    expect(store.session?.email).toBe(staff.email)
    expect(store.requests[0].id).toBe(id)
    expect(store.requests[0].chat).toHaveLength(chatBefore)
    expect(store.notice).toBeNull()

    // It asks again by itself after 5 s, then after 10 s more (a longer pause each time).
    await tick(5_000)
    expect(meCalls).toBe(2)
    await tick(5_000)
    expect(meCalls).toBe(2)
    await tick(5_000)
    expect(meCalls).toBe(3)
    expect(store.session).not.toBeNull()
    expect(store.reconnecting).toBe(true)

    // The server can check again, and the session is still there.
    meAnswer = { status: 200, body: { mode: 'accounts', ready: true, signedIn: true, staff: { email: staff.email, name: staff.name, branch: staff.branch, role: 'staff' } } }
    await tick(20_000)
    expect(store.reconnecting).toBe(false)
    expect(store.session?.email).toBe(staff.email)
    expect(store.requests[0].chat).toHaveLength(chatBefore)

    // Only the server's own "not signed in" ends it.
    meAnswer = { status: 401, body: { mode: 'accounts', ready: true, signedIn: false } }
    await tick(1_000)
    window.dispatchEvent(new Event('pointerdown'))
    await tick(31_000)
    expect(store.session).toBeNull()
    expect(store.requests).toEqual([])
    expect(store.reconnecting).toBe(false)
  })
})
