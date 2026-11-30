// The Meridian A4 form (data/meridianForm.ts): the paper the demo draws, and the form Assisa fills in
// from it. The form is set up by the same rules as any uploaded form, so what matters here is what
// those rules made of *this* page: every box on the paper has somewhere to write, no secret is ever
// asked, and a conversation fills the sheet from the top down.
import { describe, expect, it } from 'vitest'
import { MERIDIAN_FORM, MERIDIAN_LEFT_OUT, MERIDIAN_PAGES } from '../../src/data/meridianForm'
import { registerForms } from '../../src/data/forms'
import { readbackCard, respond } from '../../src/features/assistant/agent'
import { writtenOnScreen } from '../../src/features/forms/realPage'
import type { AssistedRequest, FieldValue } from '../../src/types'

registerForms([MERIDIAN_FORM])

const started = (over: Partial<AssistedRequest> = {}): AssistedRequest =>
  ({
    id: 'AR-MERIDIAN',
    workflowId: MERIDIAN_FORM.id,
    branch: 'Ikoyi Branch',
    staffName: 'A. Johnson',
    createdAt: 1,
    status: 'draft',
    phase: 'name',
    asking: null,
    chat: [],
    notice: null,
    identity: { state: 'not-checked' },
    narrative: '',
    quarantined: 0,
    values: {},
    version: 0,
    confirmedVersion: null,
    handoff: 'sandbox',
    idempotencyKey: 'k',
    audit: [],
    channel: 'kiosk',
    ...over,
  }) as AssistedRequest

/** One turn of the conversation, applied to the request as the store does it. */
function say(request: AssistedRequest, said: string): AssistedRequest {
  const turn = respond(request, said)
  const values: Record<string, FieldValue> = { ...request.values }
  for (const update of turn.values ?? []) values[update.key] = { ...update.value, at: 1 }
  // The bank's identity check is the store's to run (features/request/useIdCheck.ts): here it passes
  // at once, as the demo's does.
  const checked = turn.phase === 'identity' ? { phase: 'ask' as const, asking: null, identity: { state: 'verified' as const } } : {}
  return { ...request, ...turn, ...checked, values } as AssistedRequest
}

describe('the Meridian A4 form', () => {
  it('is two A4 pages with every box placed on them', () => {
    expect(MERIDIAN_PAGES).toHaveLength(2)
    for (const page of MERIDIAN_PAGES) {
      expect(page.w / page.h).toBeCloseTo(595 / 842, 3)
      expect(page.svg.startsWith('<svg ')).toBe(true)
      // A drawn page may never carry a script.
      expect(page.svg).not.toMatch(/<script|on\w+=/i)
    }
    expect(MERIDIAN_FORM.pages).toHaveLength(2)
    // Every detail that is asked is written in its own box on the paper.
    for (const def of MERIDIAN_FORM.fields) expect(def.place, def.key).toBeTruthy()
  })

  it('never asks for a secret, and leaves the signature and BVN for the counter', () => {
    const asked = MERIDIAN_FORM.fields.map((f) => f.label.toLowerCase()).join(' · ')
    expect(asked).not.toMatch(/\bbvn\b|bank verification|\bnin\b|\bpin\b|password|\botp\b|signature/)
    expect(MERIDIAN_FORM.handwritten).toContain('Bank Verification Number (BVN)')
    expect(MERIDIAN_LEFT_OUT.map((l) => l.label)).toContain('Customer Signature')
    // The BVN box stays on the paper, for the customer to fill in by hand.
    expect(MERIDIAN_LEFT_OUT.find((l) => l.label.startsWith('Bank Verification'))?.why).toMatch(/by hand/)
    // The ID number too: Assisa never takes a national ID number, so the square records which ID and
    // the number is written at the counter.
    expect(MERIDIAN_LEFT_OUT.map((l) => l.label)).toContain('Identification Document Number')
  })

  it('asks for the account type and the title by their own options, and the services all at once', () => {
    const type = MERIDIAN_FORM.fields.find((f) => f.key === 'accountType')!
    expect(type.options).toEqual(['Savings Account', 'Current Account', 'Domiciliary (USD)', 'Youth / Student'])
    expect(Object.keys(type.place!.ticks!)).toHaveLength(4)
    const title = MERIDIAN_FORM.fields.find((f) => f.key === 'title')!
    expect(title.options).toEqual(['Mr', 'Mrs', 'Ms', 'Dr', 'Chief'])
    // More than one service may be ticked: each of the five squares is on the paper.
    const services = MERIDIAN_FORM.fields.find((f) => f.key === 'services')!
    expect(services.label).toBe('Services')
    expect(Object.keys(services.place!.ticks!)).toHaveLength(5)
    // The name's three boxes, and one letter to a cell for the phone and the date of birth.
    expect(MERIDIAN_FORM.fields.find((f) => f.key === 'customerName')!.place).toEqual(expect.anything())
    expect(MERIDIAN_FORM.fields.find((f) => f.key === 'phone')!.place!.cells).toHaveLength(11)
    expect(MERIDIAN_FORM.fields.find((f) => f.key === 'dateOfBirthDdMmYyyy')!.place!.cells).toHaveLength(8)
  })

  it('is never asked the date it is signed: Assisa writes it', () => {
    const signed = MERIDIAN_FORM.fields.find((f) => f.key === 'dateSigned')!
    expect(signed.inferred).toBe(true)
  })

  it('fills from one conversation, top to bottom, and reads back what went in the boxes', () => {
    let request = started()
    const said: [string, string][] = [
      ['Adaeze Okafor', 'customerName'],
      ['Savings account please', 'accountType'],
      ['Mrs', 'title'],
      ['Chidinma', 'otherMiddleNames'],
      ['14 March 1991', 'dateOfBirthDdMmYyyy'],
      ["Voter's card", 'meansOfIdentification'],
      ['08034128891', 'phone'],
      ['adaeze.okafor@mail.ng', 'email'],
      ['18 Bode Thomas Street, Surulere, Lagos', 'address'],
      ['Surulere', 'cityLocalGovernmentArea'],
      ['Lagos', 'stateOfResidence'],
      ['Clinical Pharmacist at MedCore', 'occupationEmployerName'],
      ['50,000', 'openingDepositAmount'],
      ['500k to 1.5M', 'incomeBand'],
      ['Debit card, mobile app and SMS alerts', 'services'],
    ]
    for (const [line, key] of said) {
      // The question she is on is the one this answer belongs to.
      expect(request.asking?.key ?? request.phase, line).toBe(key === 'customerName' ? 'name' : key)
      request = say(request, line)
    }
    expect(request.phase).toBe('readback')
    // What the paper shows: written in the boxes, private details masked on a public screen.
    const on = (key: string) => writtenOnScreen(MERIDIAN_FORM.fields.find((f) => f.key === key)!, request.values[key], true)
    expect(on('customerName')).toBe('Adaeze Okafor')
    expect(on('dateOfBirthDdMmYyyy')).toBe('14/03/1991')
    expect(on('phone')).toMatch(/•+8891$/)
    expect(on('openingDepositAmount')).toBe('₦50,000')
    expect(on('incomeBand')).toBe('₦500k – ₦1.5M')
    expect(on('services')).toBe('Debit card, mobile app and SMS alerts')
    // Every answer is on the read-back card, with its own printed name.
    const card = readbackCard(request.values, MERIDIAN_FORM)
    expect(card.map((c) => c.display).filter(Boolean)).toHaveLength(Object.keys(request.values).length)
    expect(card.find((c) => c.label === 'Mobile Phone Number')?.display).toMatch(/•+8891$/)
    expect(card.find((c) => c.label === 'Means of identification')?.display).toBe("Voter's Card")
  })
})
