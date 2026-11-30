// The conversation is not saved (src/features/request/stored.ts).
import { describe, expect, it } from 'vitest'
import { forStorage, fromStorage, withoutConversation } from '../../src/features/request/stored'

const msg = (id: number, text: string) => ({ id, from: 'customer' as const, text, at: id })

describe('the conversation is not saved', () => {
  it('empties the conversation on the way out, and leaves the rest alone', () => {
    const request = { id: 'AR-ABC123', chat: [msg(1, 'I was charged twice')], version: 2 }
    const stored = forStorage(request)
    expect(stored.chat).toEqual([])
    expect(stored.id).toBe('AR-ABC123')
    expect(stored.version).toBe(2)
  })

  it('does not change the request it was given', () => {
    const chat = [msg(1, 'hello')]
    const request = { id: 'AR-ABC123', chat }
    forStorage(request)
    expect(request.chat).toHaveLength(1)
  })

  it('drops an old record’s conversation on the way in, so it is gone when read', () => {
    const old = { id: 'AR-OLD001', chat: [msg(1, 'written before this change')] }
    expect(fromStorage(old).chat).toEqual([])
    expect(old.chat).toHaveLength(1)
  })

  it('leaves a record that already has an empty conversation untouched', () => {
    const record = { id: 'AR-NEW001', chat: [] }
    expect(fromStorage(record)).toBe(record)
  })

  it('gives a record with no conversation key an empty one, so no reader crashes', () => {
    expect(fromStorage({ id: 'AR-NEW002' } as Record<string, unknown>).chat).toEqual([])
  })

  it('takes the conversation out of a change, so a turn never sends it', () => {
    expect(withoutConversation({ chat: [msg(1, 'a')], phase: 'ask' })).toEqual({ phase: 'ask' })
    expect(withoutConversation({ phase: 'ask' })).toEqual({ phase: 'ask' })
    expect(withoutConversation(null)).toBe(null)
  })
})
