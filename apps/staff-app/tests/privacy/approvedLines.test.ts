// The lines the outside voice may say in Bank Privacy Mode (features/privacy/approvedLines.ts):
// Assisa's own fixed wording, and nothing with a customer's detail in it.
import { describe, expect, it } from 'vitest'
import { opening, respond } from '../../src/features/assistant/agent'
import { applyIdentity, applyTurn } from '../../src/features/request/requestOps'
import { WORKFLOW } from '../../src/data/workflow'
import { linesFor } from '../../src/features/language/lines'
import { isApprovedLine, VOICE_SAMPLE } from '../../src/features/privacy/approvedLines'
import { speakable } from '../../src/features/voice/speakable'
import { FORM_LINES } from '../../src/features/voice/formLines'
import { everyWelcomeLine } from '../../src/features/kiosk/welcomeSaid'
import type { AssistedRequest, Workflow } from '../../src/types'

const EN = linesFor('en')
const PCM = linesFor('pcm')

describe('approved lines: Assisa’s own fixed wording', () => {
  it('her questions and standing lines are approved, in English and in Pidgin', () => {
    for (const line of [
      EN.whatHelp,
      EN.tellWhatHappened,
      EN.unclear,
      EN.thatsOkay,
      EN.thanks,
      EN.isEverythingCorrect,
      PCM.whatHelp,
      PCM.tellWhatHappened,
      PCM.unclear,
      PCM.thatsOkay,
      VOICE_SAMPLE,
    ]) {
      expect(isApprovedLine(line), line).toBe(true)
      expect(isApprovedLine(speakable(line)), line).toBe(true)
    }
  })

  it('the complaint form’s questions are approved, as asked in each language', () => {
    const questions = WORKFLOW.fields.flatMap((f) => [f.question, f.simpler, f.askFor]).filter((q): q is string => !!q)
    expect(questions.length).toBeGreaterThan(8)
    for (const q of questions) expect(isApprovedLine(speakable(q)), q).toBe(true)
    for (const own of Object.values(PCM.complaintQuestions)) for (const q of [own?.question, own?.simpler, own?.askFor]) if (q) expect(isApprovedLine(speakable(q)), q).toBe(true)
  })

  it('two fixed lines said one after the other are approved; so is a line with its open place left empty', () => {
    expect(isApprovedLine(`${EN.haveThat} ${EN.storyPrompt}`)).toBe(true)
    expect(isApprovedLine(`${EN.thatsOkay} ${EN.whatHelp}`)).toBe(true)
    // "Thank you, Emmanuel." is not approved; "Thank you." is.
    expect(isApprovedLine(EN.thankYou({ to: '' }))).toBe(true)
    expect(isApprovedLine(EN.thankYouWhatHelp({ to: '' }))).toBe(true)
    expect(isApprovedLine(EN.cantHear({ guest: true }))).toBe(true)
    expect(isApprovedLine(EN.cantHear({ guest: false }))).toBe(true)
  })

  it('the form screen’s own fixed lines are approved, in both languages', () => {
    for (const { en, pcm } of Object.values(FORM_LINES)) for (const line of [en, pcm]) expect(isApprovedLine(line), line).toBe(true)
  })

  it('the welcome is approved, at any time of day', () => {
    for (const { text } of everyWelcomeLine()) expect(isApprovedLine(speakable(text)), text).toBe(true)
  })

  it('the choices under a question, said aloud, are approved', () => {
    const withOptions = WORKFLOW.fields.find((f) => f.key === 'complaintType')!
    const said = `${withOptions.question} ${EN.choicesAre({ options: EN.orList({ items: withOptions.options! }) })}`
    expect(isApprovedLine(speakable(said)), said).toBe(true)
  })
})

describe('not approved: anything with a customer’s detail in it', () => {
  const NOT = [
    // The brief's own examples.
    'Your account number is 0123456789.',
    'Your transaction reference is FT2345678.',
    'Your email address is ada.eze@gmail.com.',
    // Her real lines, as she says them.
    EN.thankYou({ to: ', Emmanuel' }),
    EN.thankYouName({ name: 'Oyerinde' }),
    EN.noted({ opener: 'Okay.', shown: '₦200,000' }),
    EN.notedField({ opener: 'Thank you.', label: 'phone number', shown: 'ending in 5 0 0 4' }),
    EN.soFar({ parts: 'transfer not received, ₦200,000, on Wed, 25 Nov 2026' }),
    EN.nameCheck({ name: 'Nwaeze David, spelled N, W, A, E, Z, E' }),
    EN.spellBack({ spelled: 'A, D, E, 2, 2, 1, at gmail dot com', box: false }),
    EN.readbackIs({ label: 'phone number', value: '0803 123 4567' }),
    EN.readbackEndsIn({ label: 'account number', digits: '4 8 8 4' }),
    EN.sorryCorrectedTo({ value: 'Mon, 23 Nov 2026' }),
    EN.logged({ to: '', reference: 'SBX-40217', goodbye: '' }),
    PCM.noted({ opener: 'Okay.', shown: '₦200,000' }),
    PCM.thankYou({ to: ', Emmanuel' }),
    // A fixed line with a detail slipped in after it, or before it.
    `${EN.whatHelp} Emmanuel Oyerinde`,
    `0803 123 4567 ${EN.whatHelp}`,
    // Things nobody wrote.
    'Emmanuel',
    '200,000',
    '12 Allen Avenue, Ikeja',
    '',
  ]
  it('is refused, written or as said aloud', () => {
    for (const line of NOT) {
      expect(isApprovedLine(line), line).toBe(false)
      expect(isApprovedLine(speakable(line)), line).toBe(false)
    }
  })

  it('no approved line is only a number, an email address or a single letter', () => {
    for (const bare of ['1', '2', '10', '0', '4884', '50,000', '2026', 'a', 'b', 'x', '@', 'ada@gmail.com']) expect(isApprovedLine(bare), bare).toBe(false)
  })
})

describe('a bank’s own form', () => {
  const form = {
    id: 'acct',
    name: 'Account Opening',
    fields: [
      { key: 'occupation', label: 'Occupation', kind: 'text', route: 'ai', required: true, critical: false, question: 'What work do you do?', pcm: { question: 'Which work you dey do?' } },
      { key: 'gender', label: 'Gender', kind: 'choice', route: 'ai', required: true, critical: false, options: ['Female', 'Male'] },
    ],
  } as unknown as Workflow

  it('its questions are approved only when the form is among the bank’s published forms', () => {
    expect(isApprovedLine('What work do you do?')).toBe(false)
    expect(isApprovedLine('What work do you do?', [form])).toBe(true)
    expect(isApprovedLine('Which work you dey do?', [form])).toBe(true)
    expect(isApprovedLine(EN.whatIsThe({ label: 'gender' }), [form])).toBe(true)
    expect(isApprovedLine(`${EN.whatIsThe({ label: 'gender' })} ${EN.choicesAre({ options: EN.orList({ items: ['Female', 'Male'] }) })}`, [form])).toBe(true)
  })

  it('an answer to them is not', () => {
    expect(isApprovedLine(EN.notedField({ opener: 'Okay.', label: 'occupation', shown: 'Trader' }), [form])).toBe(false)
  })
})

describe('a whole conversation', () => {
  // The engine's own lines for a complaint, answered by its rules, through the same state updates
  // the app uses: which of them the outside voice would be asked to say in Bank Privacy Mode, and
  // which stay on the device.
  function newRequest(): AssistedRequest {
    const blank = {
      id: 'AR-TEST', workflowId: 'txn-complaint', branch: 'Yaba Branch', staffName: 'A. Johnson', channel: 'kiosk', createdAt: 0, status: 'draft', phase: 'greet', asking: null, chat: [],
      notice: null, identity: { state: 'not-checked' }, narrative: '', quarantined: 0, values: {}, version: 0, confirmedVersion: null, handoff: 'sandbox', idempotencyKey: 'test-key', audit: [],
    } as unknown as AssistedRequest
    return applyTurn(blank, opening())
  }

  it('her questions go to the outside voice; every line with the customer’s details stays on the device', () => {
    let r = newRequest()
    const lines: string[] = []
    const say = (text: string) => {
      const before = r.chat.length
      r = applyTurn(r, respond(r, text))
      lines.push(...r.chat.slice(before).filter((m) => m.from === 'assistant').map((m) => m.text))
    }
    say('Type')
    say('Emmanuel Oyerinde')
    if (r.phase === 'identity') r = applyIdentity(r, 'verified', 'IDV-test')
    for (const said of ['0123456789', '0907 555 0142', 'No', '12 Allen Avenue, Ikeja, Lagos', 'I sent 200,000 naira to my brother yesterday on the mobile app and he has not received it', 'Yes', 'Yes', 'Yes']) say(said)
    for (const l of process.env.SHOW_LINES ? lines : []) console.log(`${isApprovedLine(speakable(l)) ? 'VOICE ' : 'DEVICE'} ${l}`)
    expect(lines.length).toBeGreaterThan(8)
    const approved = lines.filter((l) => isApprovedLine(speakable(l)))
    const kept = lines.filter((l) => !isApprovedLine(speakable(l)))
    // Nothing approved carries a detail the customer gave.
    for (const line of approved) {
      for (const detail of ['Emmanuel', 'Oyerinde', '200,000', '0123456789', '6789', '0142', 'Allen', 'Ikeja', '2026']) expect(line, line).not.toContain(detail)
    }
    // And the split is a real one: her questions on one side, the customer's details on the other.
    expect(approved.length).toBeGreaterThanOrEqual(6)
    expect(approved).toContain('What’s your account number?')
    expect(kept.some((l) => /200,000/.test(l))).toBe(true)
    expect(kept.some((l) => /6789/.test(l))).toBe(true)
  })
})
