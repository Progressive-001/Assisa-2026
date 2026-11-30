// Two screens with the same request open (the kiosk and the desk): when a save finds that another
// screen changed the same part meanwhile, it is merged with what the server has now and sent again
// (src/features/request/saved.ts). Nothing is sent anywhere but this test's stand-in. Synthetic data.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { changeRequest, changeToSave, rebase, SaveError } from '../../src/features/request/saved'
import { stampOf } from '../../src/features/request/stamp'
import type { Staff } from '../../src/types'

afterEach(() => vi.unstubAllGlobals())

const STAFF: Staff = { id: 'aj', name: 'A. Johnson', role: 'Staff', branch: 'Ikoyi Branch' }
const line = (id: number, text: string, at: number, from = 'assistant') => ({ id, from, text, at })
const answer = (value: string, at: number) => ({ value, source: 'customer', at })

const before = {
  id: 'AR-MERGE1',
  chat: [line(1, 'Good morning.', 10)],
  values: { amount: answer('5000', 10), txnType: answer('Transfer', 10) },
  version: 2,
  phase: 'story',
  narrative: '',
  audit: [{ at: 10, actor: 'Kiosk', action: 'Started at the kiosk' }],
}

describe('the mark of a value', () => {
  it('is the same for the same value, whatever order its parts are written in', () => {
    expect(stampOf({ a: 1, b: [1, { c: 2, d: 3 }] })).toBe(stampOf({ b: [1, { d: 3, c: 2 }], a: 1 }))
    expect(stampOf({ a: 1, gone: undefined })).toBe(stampOf({ a: 1 }))
  })
  it('differs when the value does, and for a part that isn’t there', () => {
    expect(stampOf({ a: 1 })).not.toBe(stampOf({ a: 2 }))
    expect(stampOf([1, 2])).not.toBe(stampOf([2, 1]))
    expect(stampOf(undefined)).not.toBe(stampOf(null))
    expect(stampOf('')).not.toBe(stampOf(undefined))
  })
})

describe('merging a save with another screen’s', () => {
  it('a part the other screen didn’t touch is saved as it is', () => {
    const theirs = { ...before, narrative: 'theirs' }
    expect(rebase(before, { phase: 'ask', chat: [...before.chat, line(2, 'Mine', 20)] }, theirs)).toEqual({ phase: 'ask', chat: [...before.chat, line(2, 'Mine', 20)] })
  })

  it('the conversation keeps both screens’ lines, in time order', () => {
    const mine = [...before.chat, line(2, 'It was a transfer.', 30, 'customer')]
    const theirs = { ...before, chat: [...before.chat, line(2, 'A staff member is with you.', 20)] }
    const merged = rebase(before, { chat: mine }, theirs).chat as { text: string }[]
    expect(merged.map((m) => m.text)).toEqual(['Good morning.', 'A staff member is with you.', 'It was a transfer.'])
    // Merging again (the screen still hasn't seen theirs) adds nothing twice.
    const again = rebase(before, { chat: [...mine, line(3, 'Yesterday.', 40, 'customer')] }, { ...before, chat: merged })
    expect((again.chat as { text: string }[]).map((m) => m.text)).toEqual(['Good morning.', 'A staff member is with you.', 'It was a transfer.', 'Yesterday.'])
  })

  it('the form keeps both screens’ answers; one both changed goes to the later entry', () => {
    const mine = { ...before.values, amount: answer('5500', 30), channel: answer('Mobile app', 30) }
    const theirs = { ...before, values: { ...before.values, amount: answer('6000', 20), txnType: answer('POS', 25) }, version: 5 }
    const merged = rebase(before, { values: mine, version: 4 }, theirs)
    expect(merged.values).toEqual({ amount: answer('5500', 30), txnType: answer('POS', 25), channel: answer('Mobile app', 30) })
    expect(merged.version).toBe(5)
    // Theirs was entered later: it stands.
    const later = rebase(before, { values: mine }, { ...before, values: { ...before.values, amount: answer('6000', 50) } })
    expect((later.values as typeof mine).amount).toEqual(answer('6000', 50))
  })

  it('anything else both changed: this screen’s stands; a cleared part stays cleared', () => {
    expect(rebase(before, { phase: 'readback', narrative: null }, { ...before, phase: 'ask', narrative: 'theirs' })).toEqual({ phase: 'readback', narrative: null })
  })
})

describe('a save that finds the request changed on another screen', () => {
  /** A server that answers each save in turn, and remembers what it was sent. */
  function server(...replies: { status: number; body: unknown }[]) {
    const sent: { change: Record<string, unknown>; was?: Record<string, string> }[] = []
    vi.stubGlobal('fetch', async (_url: string, init: RequestInit) => {
      sent.push(JSON.parse(String(init.body)) as (typeof sent)[number])
      const reply = replies[Math.min(sent.length, replies.length) - 1]
      return new Response(JSON.stringify(reply.body), { status: reply.status })
    })
    return sent
  }
  const stale = (request: unknown) => ({ status: 409, body: { error: 'This request was changed on another screen. Please try again', stale: true, fields: ['chat'], request } })

  it('says what it thought the server had, part by part (never for the audit trail: the server merges that)', async () => {
    const sent = server({ status: 200, body: { request: {} } })
    const after = { ...before, phase: 'ask', audit: [...before.audit, { at: 20, actor: 'Kiosk', action: 'Asked' }] }
    await changeRequest(STAFF, before.id, changeToSave(before, after))
    expect(sent).toHaveLength(1)
    expect(sent[0].change).toEqual({ phase: 'ask', audit: after.audit })
    expect(sent[0].was).toEqual({ phase: stampOf('story') })
  })

  it('is merged with what the server has now and sent again; nobody’s line is lost', async () => {
    const theirs = { ...before, chat: [...before.chat, line(2, 'A staff member is with you.', 20)], rev: 7 }
    const sent = server(stale(theirs), { status: 200, body: { request: {} } })
    const after = { ...before, chat: [...before.chat, line(2, 'It was a transfer.', 30, 'customer')], phase: 'ask' }
    await changeRequest(STAFF, before.id, changeToSave(before, after))
    expect(sent).toHaveLength(2)
    // The conversation is not part of a change any more (features/request/stored.ts): the merge that
    // used to reconcile two screens' lines has nothing of it to reconcile, and never sends it.
    expect(sent[1].change).not.toHaveProperty('chat')
    expect(sent[1].change.phase).toBe('ask')
    // The second try is made from what the server has now.
    expect(sent[1].was).toEqual({ phase: stampOf(theirs.phase) })
  })

  it('gives up after a few tries, and says so (staff can try again)', async () => {
    const theirs = { ...before, chat: [...before.chat, line(2, 'Theirs', 20)] }
    const sent = server(stale(theirs))
    const after = { ...before, chat: [...before.chat, line(2, 'Mine', 30)] }
    const failed = await changeRequest(STAFF, before.id, changeToSave(before, after)).catch((e: unknown) => e)
    expect(failed).toBeInstanceOf(SaveError)
    expect((failed as SaveError).status).toBe(409)
    expect((failed as SaveError).retry).toBe(false)
    expect(sent).toHaveLength(4)
  })

  it('the case file and the revision are the server’s: never sent as a change', () => {
    const change = changeToSave({ ...before, rev: 3, caseFile: { state: 'approval' } }, { ...before, rev: 9, caseFile: { state: 'done' }, phase: 'ask' })
    expect(change).toEqual({ phase: 'ask' })
  })
})
