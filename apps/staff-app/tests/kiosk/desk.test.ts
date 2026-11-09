// The staff side of the kiosk: a form the customer filled on their own waits at the desk for the
// bank's ID check. The queue's order (theirs first, then anyone's, then others'; the longest wait
// first), "Take this one" in the form's history, the check at the desk (the conversation stays as it
// ended), and what Assisa says at the kiosk, where nobody is beside the customer. All synthetic.
import { describe, expect, it } from 'vitest'
import type { AssistedRequest } from '../../src/types'
import { WORKFLOW } from '../../src/data/workflow'
import { deskStage, firstName, idQueue, takeOver, waitingSince } from '../../src/features/kiosk/desk'
import { addAudit, applyTurn, deskIdentity, resolveIdentity } from '../../src/features/request/requestOps'
import { kioskStart, respond } from '../../src/features/assistant/agent'
import { linesFor, speaking } from '../../src/features/language/lines'
import { changedLabels } from '../../src/features/request/saved'

let n = 0
/** A form confirmed at the kiosk, waiting at the desk. */
function confirmed(over: Partial<AssistedRequest> = {}, confirmedAt = 1000): AssistedRequest {
  n += 1
  const r: AssistedRequest = {
    id: `AR-DESK${n}`, workflowId: 'txn-complaint', branch: 'Yaba Branch', staffName: 'Kiosk tablet', createdAt: 100 + n, status: 'draft', phase: 'confirmed', asking: null,
    chat: [{ id: 1, from: 'assistant', text: 'Thank you for confirming.', at: confirmedAt }], notice: { choice: 'text-touch', at: 1 }, identity: { state: 'not-checked' }, narrative: '',
    quarantined: 0, values: { customerName: { value: 'Ada Eze', source: 'customer', at: 1, checked: true } }, version: 3, confirmedVersion: 3, handoff: 'print', idempotencyKey: `k${n}`,
    audit: [{ at: confirmedAt, actor: 'Customer', action: 'Confirmed the read-back', detail: 'Version 3' }], channel: 'kiosk', ...over,
  }
  return r
}
const ME = { name: 'T. Bello' }

describe('"Waiting for ID check"', () => {
  it('lists kiosk forms the customer confirmed whose ID isn’t checked yet, and nothing else', () => {
    const waiting = confirmed({ assignedTo: 'T. Bello' })
    const others = [
      confirmed({ phase: 'story', confirmedVersion: null }), // still at the kiosk
      confirmed({ identity: { state: 'verified', ref: 'x' } }), // checked already
      confirmed({ identity: { state: 'needs-review' } }),
      confirmed({ status: 'printed' }),
      { ...confirmed(), channel: undefined }, // filled in at the desk with staff
      confirmed({ example: true }),
    ]
    expect(idQueue([...others, waiting], ME).map((row) => row.request.id)).toEqual([waiting.id])
    expect(deskStage(waiting)).toBe('waiting-id')
    expect(deskStage(others[0])).toBe('at-kiosk')
    expect(deskStage(others[1])).toBe('ready')
    expect(deskStage(others[2])).toBe('name-review')
    expect(deskStage(others[3])).toBeUndefined()
  })

  it('the signed-in staff member’s first ("For you"), then "Anyone available", then others’; the longest wait first in each', () => {
    const othersOld = confirmed({ assignedTo: 'A. Johnson' }, 100)
    const anyoneNew = confirmed({}, 900)
    const mineNew = confirmed({ assignedTo: 'T. Bello' }, 800)
    const anyoneOld = confirmed({}, 200)
    const mineOld = confirmed({ assignedTo: 'T. Bello' }, 300)
    const rows = idQueue([othersOld, anyoneNew, mineNew, anyoneOld, mineOld], ME)
    expect(rows.map((r) => r.request.id)).toEqual([mineOld.id, mineNew.id, anyoneOld.id, anyoneNew.id, othersOld.id])
    expect(rows.map((r) => r.group)).toEqual(['mine', 'mine', 'anyone', 'anyone', 'others'])
    expect(rows[0].since).toBe(300)
  })

  it('nobody signed in: nothing is "For you"', () => {
    expect(idQueue([confirmed({ assignedTo: 'T. Bello' })], null)[0].group).toBe('others')
  })

  it('shows the customer’s first name only, and waits from when they confirmed', () => {
    const r = confirmed({ values: { customerName: { value: 'Adaeze Synthetic Okafor', source: 'customer', at: 1, title: 'Mrs' } } }, 4321)
    expect(firstName(r)).toBe('Adaeze')
    expect(firstName(confirmed({ values: {} }))).toBe('')
    expect(waitingSince(r)).toBe(4321)
    const unconfirmed = confirmed({ audit: [] })
    expect(waitingSince(unconfirmed)).toBe(unconfirmed.createdAt)
  })
})

describe('"Take this one"', () => {
  it('an "Anyone available" form becomes the staff member’s, recorded in its history', () => {
    const r = takeOver(confirmed(), 'T. Bello')
    expect(r.assignedTo).toBe('T. Bello')
    expect(r.audit.at(-1)).toMatchObject({ actor: 'T. Bello', action: 'Took this one' })
    expect(idQueue([r], ME)[0].group).toBe('mine')
    // On the server, the history names what changed.
    expect(changedLabels(['assignedTo'])).toEqual(['Staff attending (kiosk)'])
  })
  it('a form already someone’s, or not from the kiosk, stays as it is', () => {
    const theirs = confirmed({ assignedTo: 'A. Johnson' })
    expect(takeOver(theirs, 'T. Bello')).toBe(theirs)
    const desk = { ...confirmed(), channel: undefined }
    expect(takeOver(desk, 'T. Bello')).toBe(desk)
  })
})

describe('the ID check at the desk', () => {
  it('verified: it leaves the queue, ready to print; the conversation stays as it ended', () => {
    const before = confirmed({ assignedTo: 'T. Bello' })
    const r = deskIdentity(before, 'verified', 'T. Bello', 'BANK-REF-1')
    expect(r.identity).toMatchObject({ state: 'verified', ref: 'BANK-REF-1' })
    expect(r.phase).toBe('confirmed')
    expect(r.chat).toEqual(before.chat)
    expect(r.confirmedVersion).toBe(r.version)
    expect(deskStage(r)).toBe('ready')
    expect(idQueue([r], ME)).toEqual([])
    expect(r.audit.at(-1)).toMatchObject({ actor: 'T. Bello', action: 'Checked the ID at the desk' })
  })

  it('not verified: it leaves the queue, and says so (the form isn’t to be printed)', () => {
    const r = deskIdentity(confirmed(), 'not-verified', 'T. Bello')
    expect(deskStage(r)).toBe('not-verified')
    expect(r.phase).toBe('confirmed')
    expect(idQueue([r], ME)).toEqual([])
  })

  it('a different name on the bank’s record waits for the staff member’s review, as in the console', () => {
    const r = deskIdentity(confirmed(), 'verified', 'T. Bello', 'BANK-REF-2', { customerName: 'Adaeze Eze' })
    expect(r.identity).toMatchObject({ state: 'needs-review', bankName: 'Adaeze Eze', disputedName: 'Ada Eze' })
    expect(r.values.customerName).toMatchObject({ value: 'Adaeze Eze', verified: true })
    expect(r.staffChecks?.[0]).toMatchObject({ key: 'customerName', said: 'Ada Eze' })
    expect(deskStage(r)).toBe('name-review')
    const reviewed = resolveIdentity(r, 'T. Bello')
    expect(deskStage(reviewed)).toBe('ready')
    // The same name on record: nothing to review.
    expect(deskIdentity(confirmed(), 'verified', 'T. Bello', 'BANK-REF-3', { customerName: 'ada eze' }).identity.state).toBe('verified')
  })
})

describe('what Assisa says at the kiosk, where the customer is on their own', () => {
  const start = (language?: 'pcm') => {
    const blank = { ...confirmed(), phase: 'greet' as const, chat: [], audit: [], values: {}, notice: null, confirmedVersion: null, ...(language && { language }) }
    return speaking(language, () => applyTurn(blank, kioskStart('text-touch', WORKFLOW, 'T. Bello')))
  }
  const said = (r: AssistedRequest) => r.chat.filter((m) => m.from === 'assistant').map((m) => m.text).join(' ')

  it('the safety notice: their ID is checked at the desk, not by someone beside them', () => {
    expect(said(start())).toContain(linesFor('en').kioskSafety)
    expect(said(start())).toMatch(/staff member at the desk will check your ID/)
    expect(said(start())).not.toMatch(/do it securely/)
    expect(said(start('pcm'))).toContain('The staff for the desk go check your ID after.')
    expect(said(start('pcm'))).not.toContain(linesFor('pcm').safety)
  })

  it('in the console the notice stays as it was', () => {
    expect(linesFor('en').safety).toMatch(/the staff member will do it securely/)
  })

  it('the third message off the form points to the desk, not to a staff member beside them', () => {
    let r: AssistedRequest = { ...start(), phase: 'story' }
    for (let i = 0; i < 2; i++) r = addAudit(applyTurn(r, { say: [linesFor('en').offTopic], phase: 'story' }), 'x', 'x')
    const turn = respond(r, 'you are so beautiful, will you marry me')
    expect(turn.say.join(' ')).toContain(linesFor('en').kioskOffTopicStaff)
    expect(turn.say.join(' ')).not.toContain(linesFor('en').offTopicStaff)
  })

  it('the Pidgin lines keep the house rules: no English grammar words', () => {
    const PCM = linesFor('pcm')
    for (const line of [PCM.kioskSafety, PCM.kioskOffTopicStaff]) expect(line).not.toMatch(/\b(will|is|are|do you|does)\b/)
  })
})
