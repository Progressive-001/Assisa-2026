// The end of a form filled in on the form screen: what the customer confirmed becomes the request the
// staff side shows (the filled form, the boxes they corrected, when they said yes), with a reference
// or ticket and a printed copy. It is a made-up bank, and says so. With no request, nothing is
// claimed as sent.
import { createElement, type ComponentProps } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it } from 'vitest'
import { StoreProvider } from '../../src/app/store/StoreProvider'
import { COMPLAINT_FORM } from '../../src/data/complaintForm'
import { registerForms } from '../../src/data/forms'
import { SAMPLE_FORM } from '../../src/data/sampleForm'
import { mayInvestigate } from '../../src/features/case/caseWords'
import { answersFor, closingFor, confirmationNote, confirmedFromScreen, displayName, isoFromWritten, noticeChoiceOf, type ScreenResult } from '../../src/features/guest/formFirstEnd'
import { firstName } from '../../src/features/kiosk/desk'
import { setGuest, setGuestDemo } from '../../src/features/guest/guest'
import { workflowFor } from '../../src/features/guest/formFirstWorkflow'
import { bankNeed } from '../../src/features/guest/kioskDemo'
import { linesFor } from '../../src/features/language/lines'
import type { AssistedRequest, CaseFile } from '../../src/types'
import DemoBankView from '../../src/ui/organisms/DemoBankView'
import DemoFormEnd from '../../src/ui/screens/DemoFormEnd'

afterEach(() => {
  setGuest(false)
  setGuestDemo('')
})

const blank = (workflowId: string, over: Partial<AssistedRequest> = {}): AssistedRequest => ({
  id: 'AR-FORM1',
  workflowId,
  branch: 'Demo',
  staffName: 'Guest demo',
  createdAt: 1_000,
  status: 'draft',
  phase: 'greet',
  asking: null,
  chat: [],
  notice: null,
  identity: { state: 'not-checked' },
  narrative: '',
  quarantined: 0,
  values: {},
  version: 0,
  confirmedVersion: null,
  handoff: 'print',
  channel: 'kiosk',
  idempotencyKey: 'form-key',
  audit: [],
  ...over,
})

const CONFIRMED_AT = '2026-12-02T09:30:00.000Z'
const complaintResult: ScreenResult = {
  values: {
    customerName: 'KEHINDE OGUNDEYI',
    accountNumber: '0123456789',
    phone: '08031234567',
    address: '12 Allen Avenue, Ikeja, Lagos',
    'complaintType:Transfer not received': true,
    txnDate: '01122026',
    amount: '250000',
    'txnType:Transfer': true,
    'channel:Mobile app': true,
    description: 'I sent money to my brother and he never got it',
    'resolution:Refund or reverse it': true,
  },
  correctedFieldIds: ['amount', 'complaintType:Transfer not received'],
  confirmedAt: CONFIRMED_AT,
}
const complaint = () => confirmedFromScreen(blank('txn-complaint'), COMPLAINT_FORM, complaintResult)

const demo = (child: ReturnType<typeof createElement>) =>
  renderToStaticMarkup(createElement(StoreProvider, { guest: true, kiosk: true } as ComponentProps<typeof StoreProvider>, child))

describe('what the customer confirmed becomes the request', () => {
  it('reads each box by the detail it belongs to', () => {
    const answers = answersFor(COMPLAINT_FORM, complaintResult.values)
    expect(answers.complaintType).toBe('Transfer not received')
    expect(answers.txnType).toBe('Transfer')
    expect(answers.channel).toBe('Mobile app')
    expect(answers.resolution).toBe('Refund or reverse it')
    // The form keeps a date as a date, a phone as a phone, an amount as digits.
    expect(answers.txnDate).toBe('2026-12-01')
    expect(answers.phone).toBe('0803 123 4567')
    expect(answers.amount).toBe('250000')
    // Capitals belong on the paper form only: staff and the customer see a name in normal case.
    expect(answers.customerName).toBe('Kehinde Ogundeyi')
  })

  it('writes a name asked in parts as the whole name, and a date written either way as a date', () => {
    const screen = workflowFor('sample-account-opening-v1')!
    expect(screen.id).toBe(SAMPLE_FORM.id)
    const answers = answersFor(SAMPLE_FORM, { 'customerName:surname': 'OKAFOR', 'customerName:first': 'ADAEZE', dateOfBirth: '05/06/1990', 'gender:Female': true, 'eBankingServices:SMS alerts': true, 'eBankingServices:Mobile app': true })
    expect(answers.customerName).toBe('Adaeze Okafor')
    expect(answers.dateOfBirth).toBe('1990-06-05')
    expect(answers.gender).toBe('Female')
    expect(answers.eBankingServices).toBe('SMS alerts, Mobile app')
    expect(isoFromWritten('05061990')).toBe('1990-06-05')
    expect(isoFromWritten('31/02/1990')).toBe('31/02/1990')
  })

  it('is confirmed in the version it holds, with the corrected boxes marked and no conversation', () => {
    const r = complaint()
    expect(r.phase).toBe('confirmed')
    expect(r.confirmedVersion).toBe(r.version)
    expect(r.version).toBeGreaterThan(0)
    expect(r.values.amount).toMatchObject({ value: '250000', source: 'customer', corrected: true })
    expect(r.values.complaintType).toMatchObject({ value: 'Transfer not received', corrected: true })
    expect(r.values.customerName.corrected).toBeUndefined()
    // Optional details left empty are "not provided", as when a customer declines one.
    expect(r.values.email).toMatchObject({ value: '', skipped: true })
    expect(r.values.txnRef).toMatchObject({ value: '', skipped: true })
    // There was no conversation, and none is made up.
    expect(r.chat).toEqual([])
    expect(r.narrative).toBe('')
  })

  it('says when the customer confirmed and which boxes they corrected', () => {
    const r = complaint()
    const confirm = r.audit.find((e) => e.action === 'Confirmed the read-back')
    expect(confirm?.at).toBe(Date.parse(CONFIRMED_AT))
    expect(r.audit.filter((e) => e.action.startsWith('Corrected ')).map((e) => e.action)).toEqual(['Corrected What happened', 'Corrected Amount'])
    expect(r.audit.every((e) => e.at === Date.parse(CONFIRMED_AT))).toBe(true)
    expect(confirmationNote(r)).toEqual({ corrected: ['What happened', 'Amount'], at: Date.parse(CONFIRMED_AT) })
  })

  it('goes on as any confirmed complaint does: Assisa may look into it', () => {
    const r = complaint()
    expect(mayInvestigate(r)).toBe(true)
    // While she is checking, the bank's side waits; a form that is not a complaint goes to the desk to print.
    expect(bankNeed(r)).toBeUndefined()
  })

  it('a form that is not the complaint is for the staff member to print', () => {
    registerForms([SAMPLE_FORM])
    const r = confirmedFromScreen(blank(SAMPLE_FORM.id), SAMPLE_FORM, {
      values: { 'customerName:surname': 'OKAFOR', 'customerName:first': 'ADAEZE', dateOfBirth: '05/06/1990', 'gender:Female': true },
      correctedFieldIds: ['dateOfBirth'],
      confirmedAt: CONFIRMED_AT,
    })
    expect(r.values.customerName.value).toBe('Adaeze Okafor')
    expect(r.values.dateOfBirth).toMatchObject({ value: '1990-06-05', corrected: true })
    expect(bankNeed(r)).toBe('form')
  })
})

describe('the customer’s last screen', () => {
  const T = linesFor('en')

  it('claims nothing was sent when there is no request, and shows no reference', () => {
    const none = closingFor(undefined, 'en')
    expect(none.sent).toBe(false)
    expect(none.line).toBe(T.demoNotSent)
    expect(none.line).not.toMatch(/ready for the bank desk|staff now have/i)
    expect(none.reference).toBeUndefined()
    expect(none.ticket).toBeUndefined()
    expect(closingFor(undefined, 'pcm').line).toBe(linesFor('pcm').demoNotSent)
  })

  const checking: CaseFile = { state: 'checking', checks: [], startedAt: 1 }
  const logged: CaseFile = { state: 'staff', checks: [], startedAt: 1, doneAt: 2, outcome: 'with-staff', ticket: 'CMP-SBX-000003', reason: 'The fraud team checks the sign-in and device' }
  const refund: CaseFile = { state: 'approval', checks: [], startedAt: 1, outcome: 'refund-ready', ticket: 'CMP-SBX-000001', action: { kind: 'refund', amount: 250000, byAssisa: false } }
  const QUEUE = /customer service desk|wait at the desk|go to the desk|go meet|join the queue to|with your ID\./i

  it('says one calm "we’re looking into it" while the case is settling, with no desk and no ID', () => {
    for (const request of [complaint(), { ...complaint(), caseFile: checking }]) {
      const ending = closingFor(request, 'en')
      expect(ending.settled).toBe(false)
      expect(ending.line).toBe(T.kioskLooking)
      expect(ending.line).toMatch(/looking into it/i)
      // No number yet: the one shown now is not the one that is final, so none is shown until then.
      expect(ending.line).not.toMatch(/AR-|CMP-|d/)
      expect(ending.reference).toBeUndefined()
      expect(ending.ticket).toBeUndefined()
      expect(ending.idNote).toBeUndefined()
      expect(ending.line).not.toMatch(QUEUE)
      expect(ending.line).not.toMatch(/staff now have/i)
    }
  })

  it('then says the final line once: you are all set, no queue, updates by SMS, and the reference', () => {
    const goes = closingFor({ ...complaint(), caseFile: logged }, 'en')
    expect(goes.settled).toBe(true)
    expect(goes.ticket).toBe('CMP-SBX-000003')
    expect(goes.line).toBe("You’re all set. No need to queue: the bank has your form, and you’ll get updates by SMS. Your reference is CMP-SBX-000003.")
    expect(goes.idNote).toBeUndefined()
    expect(goes.canGo).toBe(true)
    expect(goes.line).not.toMatch(QUEUE)
  })

  it('asks for the ID only when it is truly needed, and never sends them to queue', () => {
    const needs = closingFor({ ...complaint(), caseFile: refund }, 'en')
    expect(needs.settled).toBe(true)
    expect(needs.ticket).toBe('CMP-SBX-000001')
    expect(needs.line).toBe(T.kioskAllSet({ ref: 'CMP-SBX-000001' }))
    expect(needs.idNote).toBe('One last thing: show your ID to any staff member nearby. No need to join the queue; they’ll find your form by your reference.')
    expect(needs.canGo).toBe(false)
    expect(`${needs.line} ${needs.idNote}`).not.toMatch(/customer service desk|wait at the desk|go to the desk/i)
  })

  it('says the same in Pidgin, in the same style', () => {
    const P = linesFor('pcm')
    expect(closingFor(complaint(), 'pcm').line).toBe(P.kioskLooking)
    const final = closingFor({ ...complaint(), caseFile: refund }, 'pcm')
    expect(final.line).toBe(P.kioskAllSet({ ref: 'CMP-SBX-000001' }))
    expect(final.idNote).toBe(P.kioskShowId)
    expect(`${final.line} ${final.idNote}`).not.toMatch(/customer service desk|go meet/i)
  })

  it('is drawn with the reference, the made-up bank, a printed copy and the way to the bank’s side', () => {
    const html = demo(createElement(DemoFormEnd, { request: { ...complaint(), caseFile: refund }, lang: 'en', onDone: () => {} }))
    expect(html).toContain('Your ticket number')
    expect(html).toContain('CMP-SBX-000001')
    expect(html).toContain(T.kioskAllSet({ ref: 'CMP-SBX-000001' }))
    expect(html).toContain('show your ID to any staff member nearby')
    expect(html).not.toContain('customer service desk')
    expect(html).toContain('This is a made-up bank')
    expect(html).toContain('Sandbox Bank')
    expect(html).toContain('Print a copy')
    expect(html).toContain('See what the bank sees')
    // No rating: the demo is never counted with a branch's visits.
    expect(html).not.toContain('kiosk-rating')
  })

  it('shows only "looking into it", with no number, until there is a case to see, with no instruction', () => {
    const html = demo(createElement(DemoFormEnd, { request: complaint(), lang: 'en', onDone: () => {} }))
    expect(html).not.toContain('Your reference number')
    expect(html).not.toContain('AR-FORM1')
    expect(html).toContain('We’re looking into it')
    expect(html).not.toMatch(/show your ID|customer service desk|all set/)
    expect(html).toMatch(/<button[^>]*disabled[^>]*>See what the bank sees<\/button>/)
  })

  it('says the same in Pidgin', () => {
    const html = demo(createElement(DemoFormEnd, { request: { ...complaint(), language: 'pcm' }, lang: 'pcm', onDone: () => {} }))
    expect(html).toContain(linesFor('pcm').demoMadeUpBank)
    expect(html).toContain(linesFor('pcm').demoPrintCopy)
  })
})

describe('what the staff side keeps of the form that was filled in', () => {
  it('a two-digit year is never the future: a six-cell date of birth is 1990, not 2090', () => {
    expect(isoFromWritten('050690', new Date(2026, 11, 2))).toBe('1990-06-05')
    expect(isoFromWritten('050626', new Date(2026, 11, 2))).toBe('2026-06-05')
    expect(isoFromWritten('050627', new Date(2026, 11, 2))).toBe('1927-06-05')
    expect(isoFromWritten('05061990')).toBe('1990-06-05')
  })

  it('a name is in normal case on the staff side and the ending; capitals stay a paper-form thing', () => {
    expect(displayName('MUSA BELLO')).toBe('Musa Bello')
    expect(displayName("O'NEIL-ADA")).toBe("O'Neil-Ada")
    expect(displayName('Musa Bello')).toBe('Musa Bello')
    expect(displayName('McDonald')).toBe('McDonald')
    const r = confirmedFromScreen(blank('txn-complaint'), COMPLAINT_FORM, { ...complaintResult, values: { ...complaintResult.values, customerName: 'MUSA BELLO' } })
    expect(r.values.customerName.value).toBe('Musa Bello')
    expect(firstName(r)).toBe('Musa')
  })

  it('a private box given to staff is left empty for staff, and is on the audit trail', () => {
    const { accountNumber, ...rest } = complaintResult.values
    expect(accountNumber).toBeDefined()
    const r = confirmedFromScreen(blank('txn-complaint'), COMPLAINT_FORM, { ...complaintResult, values: rest, forStaffFieldIds: ['accountNumber'] })
    expect(r.values.accountNumber).toMatchObject({ value: '', skipped: true })
    expect(r.audit.map((e) => e.action)).toContain('Left Account number for staff')
    // Without the choice, a box left empty is not on the trail.
    const none = confirmedFromScreen(blank('txn-complaint'), COMPLAINT_FORM, { ...complaintResult, values: rest })
    expect(none.audit.map((e) => e.action)).not.toContain('Left Account number for staff')
  })
})

describe('the bank’s side', () => {
  it('shows the filled form, which boxes were corrected and when the customer confirmed', () => {
    const r = complaint()
    const html = demo(createElement(DemoBankView, { request: r, need: 'form', onBack: () => {} }))
    expect(html).toContain('Staff view')
    expect(html).toContain('Sandbox Bank')
    expect(html).toContain('Kehinde Ogundeyi')
    expect(html).not.toContain('KEHINDE')
    expect(html).toMatch(/Confirmed by Kehinde at \d\d:\d\d\./)
    expect(html).toContain('Boxes they corrected: What happened, Amount.')
    expect(html).toContain('Back to the customer')
  })

  it('says so when they corrected nothing', () => {
    const r = confirmedFromScreen(blank('txn-complaint'), COMPLAINT_FORM, { ...complaintResult, correctedFieldIds: [] })
    expect(demo(createElement(DemoBankView, { request: r, need: 'form', onBack: () => {} }))).toContain('They corrected nothing.')
  })
})

describe('how the customer gave their answers is what the request records', () => {
  it('spoken answers, alone or with typing, are "speak or type"; typing and tapping only is "type or tap"', () => {
    expect(noticeChoiceOf({ how: 'voice' })).toBe('voice-or-text')
    expect(noticeChoiceOf({ how: 'both' })).toBe('voice-or-text')
    expect(noticeChoiceOf({ how: 'text' })).toBe('text-touch')
    expect(noticeChoiceOf({})).toBe('text-touch')
  })
})
