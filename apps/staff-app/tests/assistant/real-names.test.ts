// A name must be a name: a sentence or a phrase ("Sorry, would you like to…", Assisa's own voice
// heard back, or "I love you") never becomes the customer's name, on any form. Real names that are
// also English words (Blessing, Favour, Goodluck) are kept.
import { describe, expect, it } from 'vitest'
import type { AssistedRequest, FieldDef } from '../../src/types'
import { applyTurn } from '../../src/features/request/requestOps'
import { opening, respond } from '../../src/features/assistant/agent'
import { nameFrom, notAName, parseAnswer } from '../../src/features/assistant/answers'

function atName(): AssistedRequest {
  const blank: AssistedRequest = {
    id: 'AR-NAME', workflowId: 'txn-complaint', branch: 'Yaba Branch', staffName: 'A. Johnson', createdAt: 1, status: 'draft', phase: 'greet', asking: null, chat: [],
    notice: null, identity: { state: 'not-checked' }, narrative: '', quarantined: 0, values: {}, version: 0, confirmedVersion: null, handoff: 'sandbox', idempotencyKey: 'k', audit: [],
  }
  const r = applyTurn(blank, opening())
  return applyTurn(r, respond(r, 'Type'))
}

describe('a name is a name', () => {
  it('real names are kept, even ones that are also English words', () => {
    for (const [said, name] of [
      ['Jegede Oluwatoyin', 'Jegede Oluwatoyin'],
      ['My name is Chinedu Okafor', 'Chinedu Okafor'],
      ['Blessing Okon', 'Blessing Okon'],
      ['Favour Eze', 'Favour Eze'],
      ['Goodluck Jonathan', 'Goodluck Jonathan'],
      ['Precious Mercy Adeyemi', 'Precious Mercy Adeyemi'],
      ['Sunday Abi', 'Sunday Abi'],
      ['Hope Musa', 'Hope Musa'],
      // Given names that are ordinary English words too: a real customer said "Love Adeyemi", and
      // Assisa answered that she hadn't caught the name at all.
      ['Love Adeyemi', 'Love Adeyemi'],
      ['Oluwaseun Love', 'Oluwaseun Love'],
      ['Kiss Daniel', 'Kiss Daniel'],
      ['Marry Johnson', 'Marry Johnson'],
    ]) {
      expect(nameFrom(said), said).toBe(name)
    }
  })

  it('a sentence or a phrase is not a name', () => {
    for (const said of ['Sorry, would you like to', 'I love you', 'What do you mean', 'I want to make a complaint', 'Please help me', 'Wetin you dey talk', 'Abeg wetin be this', 'Can you hear me']) {
      expect(nameFrom(said), said).toBeUndefined()
      expect(notAName(said), said).toBe(true)
    }
  })

  it('in the conversation: Assisa says she didn’t catch it and asks again; nothing is written', () => {
    const r = atName()
    expect(r.phase).toBe('name')
    const turn = respond(r, 'Sorry, would you like to', undefined, { spoken: true })
    expect(turn.values ?? []).toEqual([])
    expect(turn.phase).toBe('name')
    expect(turn.say.join(' ')).toMatch(/didn’t catch your name|catch your name/i)
  })

  it('another person’s name on a form: written as said, but never a sentence', () => {
    const kin: FieldDef = { key: 'nextOfKin', label: 'Next of kin’s name', kind: 'text', route: 'ai', required: true, critical: false, question: 'What is your next of kin’s name?' }
    expect(parseAnswer(kin, 'Mrs Ada Eze')).toBe('Mrs Ada Eze')
    expect(parseAnswer(kin, 'My mother, Mrs Ada Eze')).toBe('My mother, Mrs Ada Eze')
    expect(parseAnswer(kin, 'I don’t want to say')).toBeUndefined()
    expect(parseAnswer(kin, 'Would you like to')).toBeUndefined()
    // A business's name is not checked like a person's.
    const employer: FieldDef = { key: 'employer', label: 'Name of employer', kind: 'text', route: 'ai', required: true, critical: false, question: 'Where do you work?' }
    expect(parseAnswer(employer, 'Bank of Industry')).toBe('Bank of Industry')
  })
})
