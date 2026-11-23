// The first question is the name, but it must not be a gate. A customer who opens with why they
// came — "I was charged twice" — is telling Assisa something, and she has to keep it, not tell them
// she didn't catch their name and drop it. Reported from real use: "the first question is giving
// users headache, and it is not understanding the name the user is saying".
import { describe, expect, it } from 'vitest'
import type { AssistedRequest } from '../../src/types'
import { applyTurn } from '../../src/features/request/requestOps'
import { opening, respond } from '../../src/features/assistant/agent'
import { isStall, nameFrom } from '../../src/features/assistant/answers'
import { speaking } from '../../src/features/language/lines'

const voice = { spoken: true }

function atName(): AssistedRequest {
  const blank = {
    id: 'AR-N', workflowId: 'txn-complaint', branch: 'Yaba', staffName: 'A. Johnson', createdAt: 0, status: 'draft', phase: 'greet', asking: null, chat: [],
    notice: null, identity: { state: 'not-checked' }, narrative: '', quarantined: 0, values: {}, version: 0, confirmedVersion: null, handoff: 'sandbox', idempotencyKey: 'k', audit: [],
  } as unknown as AssistedRequest
  const r = applyTurn(blank, opening())
  return applyTurn(r, respond(r, 'Speak'))
}

const said = (r: AssistedRequest) => {
  const i = r.chat.map((m) => m.from).lastIndexOf('customer')
  return r.chat.slice(i + 1).filter((m) => m.from === 'assistant').map((m) => m.text).join(' ')
}

describe('the name is asked first, but it is not a gate', () => {
  it('a hesitation is never a name, and is never scolded', () => {
    // "Erm" reached the screen as a customer called Erm.
    for (const sound of ['erm', 'um', 'uh', 'hmm', 'ah', 'ermmm', 'Pardon', 'sorry', 'abeg'])
      expect(nameFrom(sound), sound).toBeUndefined()
    let r = atName()
    r = applyTurn(r, respond(r, 'erm', undefined, voice))
    expect(r.values.customerName).toBeUndefined()
    expect(r.phase).toBe('name')
    expect(said(r)).toMatch(/whenever you are ready|what name should I put/i)
    expect(said(r)).not.toMatch(/didn’t catch|didn't catch/i)
  })

  it('what they came for is kept as their story, and she asks the name again gently', () => {
    const r = atName()
    const turn = respond(r, 'I was charged twice for my transfer', undefined, voice)
    const after = applyTurn(r, turn)
    expect(after.narrative).toBe('I was charged twice for my transfer')
    expect(said(after)).toMatch(/I have that/i)
    expect(said(after)).toMatch(/name/i)
    // Not the flat refusal that made them repeat themselves.
    expect(said(after)).not.toMatch(/didn’t catch your name/i)
  })

  it('the complaint in that first sentence reaches the form, so it is never asked again', () => {
    let r = atName()
    r = applyTurn(r, respond(r, 'I was charged 18,500 naira twice for a transfer', undefined, voice))
    expect(r.values.description?.value).toBe('I was charged 18,500 naira twice for a transfer')
    expect(r.values.complaintType?.value).toBe('Debited twice')
    expect(r.values.amount?.value).toBe('18500')
    // The name still has to come, and once it does the form is already partly filled.
    r = applyTurn(r, respond(r, 'Nwaeze David', undefined, voice))
    r = applyTurn(r, respond(r, 'Yes', undefined, voice))
    expect(r.values.customerName?.value).toBe('Nwaeze David')
    // It never asks what happened: it already knows.
    expect(r.chat.some((m) => m.from === 'assistant' && /tell me what happened|what happened\?/i.test(m.text))).toBe(false)
  })

  it('a story is never taken as a name', () => {
    // "My ATM swallowed my card" came out as a customer called "Atm Swallowed Card".
    for (const story of ['My ATM swallowed my card', 'my card was swallowed', 'I was charged twice', 'I want to open an account', 'My money comot from my account'])
      expect(nameFrom(story), story).toBeUndefined()
    const r = applyTurn(atName(), respond(atName(), 'My ATM swallowed my card', undefined, voice))
    expect(r.values.customerName).toBeUndefined()
  })

  it('spelling the name back is confirmation, not a repeat', () => {
    // She offered "N, W, A, E, Z, E", then refused it when they spelled it back.
    let r = atName()
    r = applyTurn(r, respond(r, 'Nwaeze David', undefined, voice))
    expect(said(r)).toMatch(/Is that correct/i)
    r = applyTurn(r, respond(r, 'N-W-A-E-Z-E', undefined, voice))
    expect(r.values.customerName).toMatchObject({ value: 'Nwaeze David', checked: true })
    expect(r.phase).toBe('identity')
    expect(said(r)).toMatch(/that matches/i)
  })

  it('her own voice heard back, or manners, is not a story', () => {
    let r = atName()
    r = applyTurn(r, respond(r, 'Sorry, would you like to', undefined, voice))
    expect(r.narrative).toBe('')
    expect(r.values.description).toBeUndefined()
    expect(said(r)).toMatch(/didn’t catch your name|catch your name/i)
  })

  it('isStall knows a hesitation from an answer', () => {
    for (const stall of ['erm', 'um', 'hmm', 'pardon', 'sorry', '', '   ', 'uh,']) expect(isStall(stall), stall).toBe(true)
    for (const not of ['Adaeze', 'Nwaeze David', 'I was charged twice']) expect(isStall(not), not).toBe(false)
  })

  it('says it in Pidgin too, not English by accident', () => {
    const kiosk = () => ({
      ...atName(), language: 'pcm', channel: 'kiosk',
    }) as AssistedRequest
    speaking('pcm', () => {
      const story = respond(kiosk(), 'I was charged twice', undefined, voice)
      expect(story.say.join(' ')).toMatch(/I don hear you/)
      expect(story.say.join(' ')).toMatch(/wetin be your name/i)
      const stall = respond(kiosk(), 'erm', undefined, voice)
      expect(stall.say.join(' ')).toMatch(/Any time you ready/)
    })
  })
})
