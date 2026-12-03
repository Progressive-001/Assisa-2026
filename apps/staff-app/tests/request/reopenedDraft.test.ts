// A draft opened again after a reload has no conversation (it is never kept on the server). The step it
// was at is rebuilt from the request alone, so the read-back card and the open question always show
// before anything can be confirmed. All details are made up.
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { formOf } from '../../src/data/forms'
import { nextStep, quickReplies, readbackCard } from '../../src/features/assistant/agent'
import { linesFor } from '../../src/features/language/lines'
import { reopened } from '../../src/features/request/requestOps'
import { changeToSave, savedForm } from '../../src/features/request/saved'
import type { AssistedRequest } from '../../src/types'

const at = 1_000
const v = (value: string) => ({ value, source: 'customer' as const, at })
const FULL = {
  customerName: v('Kehinde Synthetic-Ogundeyi'), accountNumber: v('0123456789'), phone: v('08031234567'), email: v('kehinde@example.com'), address: v('12 Allen Avenue, Ikeja, Lagos'),
  complaintType: v('Transfer not received'), txnDate: v('2026-12-01'), amount: v('250000'), txnType: v('Transfer'), channel: v('Mobile app'),
  description: v('I sent money and it never arrived'), resolution: v('Refund or reverse it'), txnRef: { value: '', source: 'customer' as const, at, skipped: true },
}

function draft(over: Partial<AssistedRequest> = {}): AssistedRequest {
  return {
    id: 'AR-REOP01', workflowId: 'txn-complaint', branch: 'Ikoyi Branch', staffName: 'A. Johnson', createdAt: at, status: 'draft', phase: 'readback', asking: null, chat: [],
    notice: { choice: 'voice-or-text', at }, identity: { state: 'verified' }, narrative: '', quarantined: 0, values: FULL, version: 3, confirmedVersion: null, handoff: 'sandbox', idempotencyKey: 'k', audit: [],
    ...over,
  } as AssistedRequest
}

describe('a draft reopened with an empty conversation', () => {
  it('in the read-back, shows the read-back card before "All correct" can be used', () => {
    const r = draft()
    // The form is complete, so the gate lets it be read back.
    expect(nextStep(r.values, formOf(r)).readback).toBe(true)
    // Before: nothing to confirm on screen, yet "All correct" is offered by the phase.
    expect(r.chat).toEqual([])
    expect(quickReplies(r)).toContain(linesFor('en').tapAllCorrect)

    const back = reopened(r)
    const card = back.chat.filter((m) => m.readback)
    expect(card).toHaveLength(1)
    expect(card[0]).toMatchObject({ from: 'assistant', restored: true })
    // The card is drawn from the request's own boxes.
    expect(readbackCard(back.values, formOf(back)).map((row) => row.key)).toContain('amount')
    expect(back.phase).toBe('readback')
    expect(back.confirmedVersion).toBeNull()
    // Nothing was added to what the server holds, and nothing the customer said was invented.
    expect(back.chat.every((m) => m.from === 'assistant')).toBe(true)
    expect(changeToSave(savedForm(r), savedForm(back))).toEqual({})
  })

  it('while correcting, shows the card too', () => {
    const back = reopened(draft({ phase: 'correct' }))
    expect(back.chat.filter((m) => m.readback)).toHaveLength(1)
    expect(back.phase).toBe('correct')
  })

  it('in read-back with something still missing, asks for it instead of reading back', () => {
    const { amount: _amount, ...rest } = FULL
    const back = reopened(draft({ values: rest }))
    expect(back.phase).toBe('ask')
    expect(back.asking?.key).toBe('amount')
    expect(back.chat.some((m) => m.readback)).toBe(false)
    expect(back.chat.at(-1)?.text).toBeTruthy()
  })

  it('in a question, shows the open question again (in the conversation’s language)', () => {
    const asking = { key: 'amount', mode: 'ask' as const }
    const en = reopened(draft({ phase: 'ask', asking }))
    expect(en.chat).toHaveLength(1)
    expect(en.chat[0]).toMatchObject({ from: 'assistant', restored: true })
    expect(en.phase).toBe('ask')
    expect(en.asking).toEqual(asking)
    const pcm = reopened(draft({ phase: 'ask', asking, language: 'pcm' }))
    expect(pcm.chat[0].text).not.toBe(en.chat[0].text)
    const name = reopened(draft({ phase: 'name', values: {} }))
    expect(name.chat.at(-1)?.text).toBe(linesFor('en').askName)
    const story = reopened(draft({ phase: 'story', values: {} }))
    expect(story.chat.at(-1)?.text).toBe(linesFor('en').tellWhatHappened)
  })

  it('leaves alone: a conversation that is there, a confirmed or sent request, an example, and a draft not yet begun', () => {
    const talked = draft({ chat: [{ id: 1, from: 'customer', text: 'hello', at }] })
    expect(reopened(talked)).toBe(talked)
    for (const over of [{ status: 'pending' as const }, { phase: 'confirmed' as const }, { phase: 'closed' as const }, { phase: 'greet' as const }, { example: true }]) {
      const r = draft(over)
      expect(reopened(r), JSON.stringify(over)).toBe(r)
    }
  })

  it('the conversation screen never offers "All correct" while its card is missing, and every list that comes back is reopened', () => {
    const chat = readFileSync(new URL('../../src/ui/organisms/ChatPanel.tsx', import.meta.url), 'utf8')
    expect(chat).toMatch(/const cardMissing = \(request\.phase === 'readback' \|\| request\.phase === 'correct'\) && !request\.chat\.some\(\(m\) => m\.readback\)/)
    expect(chat).toMatch(/allShown && !cardMissing \? quickReplies\(request\)/)
    const store = readFileSync(new URL('../../src/app/store/StoreProvider.tsx', import.meta.url), 'utf8')
    expect(store.match(/\.map\(reopened\)/g)).toHaveLength(3)
  })
})
