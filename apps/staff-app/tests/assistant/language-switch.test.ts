// Changing the language part-way through (the kiosk's menu) used to change the labels on the screen
// only: Assisa went on speaking the first language (audit, 25 Nov 2026). Now the conversation itself
// changes language. She says so in one short line and asks the open question again in the language
// chosen, and everything she says and shows after that is in it.
import { readFileSync } from 'node:fs'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import type { AssistedRequest, FieldValue } from '../../src/types'
import { WORKFLOW, fieldDef } from '../../src/data/workflow'
import { inNewLanguage, kioskStart, opening, quickReplies, respond } from '../../src/features/assistant/agent'
import { LANGUAGES_SOON } from '../../src/features/kiosk/kiosk'
import { LANGUAGES, speaking } from '../../src/features/language/lines'
import { EN } from '../../src/features/language/lines/en'
import { PCM } from '../../src/features/language/lines/pcm'
import { applyTurn, inLanguage } from '../../src/features/request/requestOps'
import { Panel } from '../../src/ui/molecules/KioskMenu'

const v = (value: string, more: Partial<FieldValue> = {}): FieldValue => ({ value, source: 'customer', at: 1, ...more })

function blank(language: 'en' | 'pcm' = 'en'): AssistedRequest {
  return {
    id: 'AR-LANG', workflowId: 'txn-complaint', branch: 'Yaba Branch', staffName: 'Kiosk', createdAt: Date.now(), status: 'draft', phase: 'greet', asking: null, chat: [],
    notice: null, identity: { state: 'not-checked' }, narrative: '', quarantined: 0, values: {}, version: 0, confirmedVersion: null, handoff: 'sandbox', idempotencyKey: 'lang-key', audit: [],
    channel: 'kiosk', ...(language === 'pcm' ? { language } : {}),
  } as AssistedRequest
}
/** A kiosk conversation, started in `language`, with each thing the customer says after that. */
function kiosk(language: 'en' | 'pcm', ...said: string[]): AssistedRequest {
  let r = speaking(language, () => applyTurn(blank(language), kioskStart('text-touch')))
  for (const text of said) r = speaking(language, () => applyTurn(r, respond(r, text)))
  return r
}
/** The customer chooses another language in the menu. */
const switchTo = (r: AssistedRequest, language: 'en' | 'pcm') => inLanguage(r, { ...r, language })
/** What Assisa said since the last thing in `before`. */
const added = (before: AssistedRequest, after: AssistedRequest) => after.chat.slice(before.chat.length).map((m) => m.text)
const question = (key: string) => fieldDef(key).question!

/** Everything the complaint form needs, so the next step is the read-back. */
const FULL = {
  customerName: v('Ada Eze'), accountNumber: v('0123456789'), phone: v('0803 123 4567'), email: v('', { skipped: true }), address: v('12 Allen Avenue, Ikeja, Lagos'),
  complaintType: v('Transfer not received'), txnDate: v('2026-11-20'), amount: v('50000'), txnType: v('Transfer'), channel: v('Mobile app'), txnRef: v('', { skipped: true }),
  description: v('I sent 50,000 naira and it never arrived'), resolution: v('Refund or reverse it'),
}

describe('changing the language part-way: Assisa goes on in the one chosen', () => {
  it('English to Pidgin at a question: one line, then that question again in Pidgin', () => {
    const before = kiosk('en', 'My name is Ada Eze')
    expect(before.asking).toMatchObject({ key: 'accountNumber', mode: 'ask' })
    expect(before.chat.at(-1)?.text).toBe(question('accountNumber'))

    const after = switchTo(before, 'pcm')
    expect(after.language).toBe('pcm')
    expect(added(before, after)).toEqual([PCM.languageNow, PCM.complaintQuestions.accountNumber!.question])
    // The same place in the conversation: nothing was answered, skipped or lost.
    expect(after.phase).toBe(before.phase)
    expect(after.asking).toEqual(before.asking)
    expect(after.values).toEqual(before.values)
  })

  it('and what she says after that is in Pidgin too', () => {
    const switched = switchTo(kiosk('en', 'My name is Ada Eze'), 'pcm')
    const next = speaking(switched.language, () => applyTurn(switched, respond(switched, '0123456789')))
    const said = added(switched, next).filter((_, i) => i > 0) // (after the customer's own message)
    expect(said.at(-1)).toBe(PCM.complaintQuestions.phone!.question)
    for (const line of said) expect(WORKFLOW.fields.map((f) => f.question), line).not.toContain(line)
    expect(said.join(' ')).toMatch(/I don write/)
  })

  it('Pidgin to English: the open question again in English', () => {
    const before = kiosk('pcm', 'My name na Ada Eze')
    expect(before.chat.at(-1)?.text).toBe(PCM.complaintQuestions.accountNumber!.question)
    const after = switchTo(before, 'en')
    expect(after.language).toBe('en')
    expect(added(before, after)).toEqual([EN.languageNow, question('accountNumber')])
  })

  it('at the name: she asks the name again in the language chosen', () => {
    const before = kiosk('en')
    expect(before.phase).toBe('name')
    expect(added(before, switchTo(before, 'pcm'))).toEqual([PCM.languageNow, PCM.askName])
  })

  it('while she is checking an answer: the check again, in the language chosen', () => {
    const before = { ...kiosk('en', 'My name is Ada Eze'), phase: 'ask' as const, asking: { key: 'amount', mode: 'check' as const }, values: { customerName: v('Ada Eze'), amount: v('12500', { source: 'ai-inferred', confidence: 0.5, heard: 'twelve five' }) } }
    const after = switchTo(before, 'pcm')
    expect(added(before, after)).toEqual([PCM.languageNow, PCM.amountHeardCheck({ heard: 'twelve five', amount: '₦12,500' })])
    expect(after.asking).toEqual({ key: 'amount', mode: 'check' })
    // The answers to tap follow the language.
    expect(quickReplies(after)).toEqual([PCM.tapYes, PCM.tapNo])
  })

  it('at the read-back: everything is read again in the language chosen, because it is what they confirm', () => {
    const before = { ...kiosk('en', 'My name is Ada Eze'), phase: 'readback' as const, asking: null, values: FULL }
    const after = switchTo(before, 'pcm')
    const said = added(before, after)
    expect(said[0]).toBe(PCM.languageNow)
    expect(said.at(-1)).toContain('Everything correct?')
    expect(said.at(-1)).toContain('Your name na Ada Eze')
    expect(said.join(' ')).not.toContain(EN.isEverythingCorrect)
    // It is the read-back card on the screen, and the answers under it are in Pidgin.
    expect(after.chat.at(-1)?.readback).toBe(true)
    expect(after.phase).toBe('readback')
    expect(quickReplies(after)).toEqual([PCM.tapAllCorrect, PCM.tapSomethingWrong])
    // A Pidgin yes then confirms it.
    const yes = speaking('pcm', () => respond(after, 'Yes, e correct'))
    expect(yes.confirm).toBe(true)
  })

  it('while choosing what to correct: that question again', () => {
    const before = { ...kiosk('en', 'My name is Ada Eze'), phase: 'correct' as const, asking: null, values: FULL }
    expect(added(before, switchTo(before, 'pcm'))).toEqual([PCM.languageNow, PCM.whichToCorrect])
  })

  it('before the customer has said anything, she greets them again in it (as before)', () => {
    const before = applyTurn(blank('en'), opening())
    const after = switchTo(before, 'pcm')
    expect(after.chat).toHaveLength(1)
    expect(after.chat[0].text).toContain('My name na Assisa')
  })

  it('once the form is confirmed there is no question to ask again: nothing is added', () => {
    const before = { ...kiosk('en', 'My name is Ada Eze'), phase: 'confirmed' as const, asking: null, values: FULL }
    const after = switchTo(before, 'pcm')
    expect(after.language).toBe('pcm')
    expect(added(before, after)).toEqual([])
    expect(speaking('pcm', () => inNewLanguage(after))).toBeUndefined()
  })

  it('choosing the language already on changes nothing', () => {
    const before = kiosk('en', 'My name is Ada Eze')
    expect(switchTo(before, 'en').chat).toEqual(before.chat)
    const pidgin = kiosk('pcm', 'My name na Ada Eze')
    expect(switchTo(pidgin, 'pcm').chat).toEqual(pidgin.chat)
  })

  it('every language says that it is now the one being spoken', () => {
    expect(EN.languageNow).toMatch(/English/)
    expect(PCM.languageNow).toMatch(/Pidgin/)
    for (const lines of [EN, PCM]) expect(lines.languageNow).not.toMatch(/\bAI\b/)
  })
})

describe('the switch on the kiosk and in the demo of it', () => {
  const kioskB = readFileSync(new URL('../../src/ui/screens/KioskB.tsx', import.meta.url), 'utf8')
  const reader = readFileSync(new URL('../../src/features/kiosk/useReadAloud.ts', import.meta.url), 'utf8')

  it('the menu changes the conversation’s language, not only the screen’s', () => {
    expect(kioskB).toMatch(/const changeLanguage = \(l: Language\) => \{[\s\S]*?setLang\(l\)[\s\S]*?patch\(id, \{ language: l \}/)
    expect(kioskB).toContain('onLang={changeLanguage}')
  })

  it('the demo has the same switch as the kiosk it is a demo of', () => {
    expect(kioskB).not.toMatch(/onLang=\{demo \? undefined/)
  })

  it('before the conversation, her open question is read again in the language chosen', () => {
    expect(reader).toMatch(/\[screen\.key, screen\.lang, sound\]/)
  })

  it('offers only the languages she speaks today, never one that is still to come', () => {
    const html = renderToStaticMarkup(createElement(Panel, { lang: 'en' as const, sound: true, sure: false, onClose: () => {}, onLang: () => {} }))
    expect(html.match(/role="menuitemradio"/g)).toHaveLength(LANGUAGES.length)
    expect(html).toContain('English')
    expect(html).toContain('Pidgin')
    expect(LANGUAGES_SOON.length).toBeGreaterThan(0)
    for (const soon of LANGUAGES_SOON) expect(html).not.toContain(soon)
    expect(html).not.toMatch(/coming soon/i)
  })
})
