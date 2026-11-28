// A guess is never written as fact. "I no know, but I bin like say dem transfer the money" (the
// owner's test of /try in Pidgin, 28 Nov 2026) was written down as "Transfer" without a word. Now
// she asks once ("Make I write transfer?"); a yes puts it on the form, a no puts "Not sure" where
// the question has it, or asks again.
import { describe, expect, it } from 'vitest'
import type { AssistedRequest, FieldValue } from '../../src/types'
import { respond } from '../../src/features/assistant/agent'
import { applyTurn } from '../../src/features/request/requestOps'
import { speaking } from '../../src/features/language/lines'
import { EN } from '../../src/features/language/lines/en'
import { PCM } from '../../src/features/language/lines/pcm'
import { isApprovedLine } from '../../src/features/privacy/approvedLines'

const v = (value: string): FieldValue => ({ value, source: 'customer', at: 1 })
const values = { customerName: v('Ajibola'), complaintType: v('Unrecognised debit'), amount: v('2000'), txnDate: v('2026-11-18') }
const asked = (key: string, language?: 'pcm') => ({ id: 'AR-G1', phase: 'ask', values, asking: { key, mode: 'ask' }, chat: [], language, audit: [], version: 1 }) as unknown as AssistedRequest

/** The customer says `first`, then `reply` to whatever she asks: what she said, and the form's value. */
function talk(key: string, first: string, reply: string, language?: 'pcm') {
  let r = asked(key, language)
  const one = speaking(language, () => respond(r, first))
  r = speaking(language, () => applyTurn(r, one))
  const two = speaking(language, () => respond(r, reply))
  r = speaking(language, () => applyTurn(r, two))
  return { one, two, value: r.values[key] }
}

const OWNERS = 'I no know, but I bin like say dem transfer the money from my account.'

describe('a guess is checked before it goes on the form', () => {
  it('Pidgin: "I no know, but I bin like say dem transfer am" → "Make I write transfer?", nothing written yet', () => {
    const t = speaking('pcm', () => respond(asked('txnType', 'pcm'), OWNERS))
    expect(t.say).toEqual(['Make I write transfer?'])
    expect(t.say.join(' ')).not.toMatch(/I don write/)
    expect(t.asking).toMatchObject({ key: 'txnType', mode: 'check', guess: true })
    // Held as her reading, not the customer's answer, until they say yes.
    expect(t.values?.[0].value).toMatchObject({ value: 'Transfer', source: 'ai-inferred' })
    expect(t.values?.[0].value.checked).toBeFalsy()
  })

  it('Pidgin: yes puts it on the form, checked', () => {
    const { two, value } = talk('txnType', OWNERS, 'Yes', 'pcm')
    expect(value).toMatchObject({ value: 'Transfer', checked: true })
    expect(two.asking?.key).not.toBe('txnType')
  })

  it('Pidgin: no, and the question has no "Not sure": nothing written, the question again', () => {
    const { two, value } = talk('txnType', OWNERS, 'No', 'pcm')
    expect(value.value).toBe('')
    expect(two.asking).toMatchObject({ key: 'txnType', mode: 'ask' })
    expect(two.say[0]).toMatch(/^No wahala\. /)
  })

  it('English: "I\'m not sure, maybe the app" → "Shall I put mobile app?"; no → "Not sure"', () => {
    const { one, two, value } = talk('channel', "I'm not sure, maybe the app", 'No')
    expect(one.say).toEqual(['Shall I put mobile app?'])
    expect(value.value).toBe('Not sure')
    expect(two.asking?.key).not.toBe('channel')
  })

  it('English: yes puts the app on the form', () => {
    const { value } = talk('channel', "I'm not sure, maybe the app", 'Yes')
    expect(value).toMatchObject({ value: 'Mobile app', checked: true })
  })

  it('English: "I don\'t know, I think it was a transfer" is asked too, in the same words', () => {
    const t = respond(asked('txnType'), "I don't know, I think it was a transfer")
    expect(t.say).toEqual([EN.guessCheck({ value: 'transfer' })])
  })

  it('a plain answer, or a plain "not sure", is not a guess: as before', () => {
    expect(respond(asked('txnType'), 'Transfer').say.join(' ')).toMatch(/noted Transfer/)
    expect(respond(asked('channel'), 'Not sure').asking).toMatchObject({ key: 'channel', mode: 'ask', unsure: true })
    expect(speaking('pcm', () => respond(asked('txnType', 'pcm'), 'I no know')).values).toBeUndefined()
  })

  it('an option keeps its capitals where they are a name ("ATM withdrawal"); every check is an approved line', () => {
    const t = respond(asked('txnType'), 'Not sure, maybe an ATM withdrawal')
    expect(t.say).toEqual(['Shall I put ATM withdrawal?'])
    for (const line of [EN.guessCheck({ value: 'transfer' }), PCM.guessCheck({ value: 'mobile app' }), 'Shall I put ATM withdrawal?']) expect(isApprovedLine(line)).toBe(true)
  })
})
