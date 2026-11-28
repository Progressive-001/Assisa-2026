// The end of a complaint at the kiosk (and in the demo), before the ID check: one closing line, and
// a card that agrees with it. No sentence said twice, nothing about the desk unless the ID is needed.
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { applyCase, startCase } from '../../src/features/case/caseOps'
import { speaking, type Language } from '../../src/features/language/lines'
import { EN } from '../../src/features/language/lines/en'
import { PCM } from '../../src/features/language/lines/pcm'
import type { AssistedRequest, CaseFile } from '../../src/types'
import CaseCard from '../../src/ui/molecules/CaseCard'

const at = 1
const v = (value: string) => ({ value, source: 'customer' as const, at })

function atKiosk(language: Language): AssistedRequest {
  return {
    id: 'AR-END1',
    workflowId: 'txn-complaint',
    branch: 'Demo branch',
    staffName: 'Kiosk',
    createdAt: at,
    status: 'draft',
    phase: 'confirmed',
    asking: null,
    chat: [{ id: 1, from: 'assistant', text: EN.kioskConfirmed({ to: ', Ajibola', guest: true }), at }],
    notice: { choice: 'text-touch', at },
    identity: { state: 'not-checked' },
    narrative: '',
    quarantined: 0,
    values: { customerName: v('Ajibola Martins'), phone: v('08031234567'), complaintType: v('Unrecognised debit'), amount: v('2000'), txnDate: v('2026-11-18'), accountNumber: v('3012345678') },
    version: 3,
    confirmedVersion: 3,
    handoff: 'sandbox',
    idempotencyKey: 'end-key-1',
    audit: [],
    channel: 'kiosk',
    language,
  }
}

const logged: CaseFile = { state: 'staff', checks: [{ kind: 'ticket', state: 'done', at }], startedAt: at, doneAt: 2, outcome: 'with-staff', ticket: 'CMP-SBX-150551', reason: 'It was a transfer on the mobile app, not the card: the fraud team checks the sign-in and device, with a staff member' }
const refund: CaseFile = { state: 'approval', checks: [{ kind: 'ticket', state: 'done', at }], startedAt: at, outcome: 'refund-ready', ticket: 'CMP-SBX-150552', action: { kind: 'refund', amount: 2000, byAssisa: false } }

const end = (language: Language, c: CaseFile) => speaking(language, () => applyCase(startCase(atKiosk(language), at), c, 2))
const sentences = (texts: string[]) => texts.flatMap((t) => t.split(/(?<=[.!?:])\s+/)).map((s) => s.trim().toLowerCase())
const text = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()

describe('one closing message', () => {
  it.each(['en', 'pcm'] as const)('%s: after confirming, the start line and ONE closing line, no sentence twice', (language) => {
    for (const c of [logged, refund]) {
      const r = end(language, c)
      const said = r.chat.slice(1).map((m) => m.text)
      expect(said).toHaveLength(2)
      const all = sentences([...said, text(renderToStaticMarkup(createElement(CaseCard, { request: r })))])
      expect(new Set(all).size).toBe(all.length)
    }
  })

  it('the old lines are gone: no "ready for the staff at the desk", no "nothing is lost", no second "I’ve checked it"', () => {
    const r = end('pcm', logged)
    const all = r.chat.map((m) => m.text).join(' ') + text(renderToStaticMarkup(createElement(CaseCard, { request: r })))
    expect(all).not.toMatch(/staff for the desk|before you reach the desk|nothing go lost|I don check am/)
    const e = end('en', logged)
    const allEn = e.chat.map((m) => m.text).join(' ') + text(renderToStaticMarkup(createElement(CaseCard, { request: e })))
    expect(allEn).not.toMatch(/staff member at the desk|by the time you get to the desk|nothing is lost|I’ve looked into it/)
  })

  it('the card agrees with the line: logged, the ticket, and the desk only in the line that needs it', () => {
    const go = end('pcm', logged)
    const card = text(renderToStaticMarkup(createElement(CaseCard, { request: go })))
    expect(card).toContain(PCM.caseKioskLogged)
    expect(card).toContain('CMP-SBX-150551')
    expect(card).not.toMatch(/desk|staff/i)
    expect(go.chat.at(-1)?.text).toBe(PCM.caseSayCanGoPhone({ to: ', Ajibola' }))

    const desk = end('en', refund)
    expect(text(renderToStaticMarkup(createElement(CaseCard, { request: desk })))).toContain(EN.caseKioskLogged)
    expect(desk.chat.at(-1)?.text).toBe(EN.caseSayAtDesk({ to: ', Ajibola' }))
  })

  it('a with-staff card, once the ID is checked, says it is logged and looked into, in her language, not "from here at the desk"', () => {
    expect(EN.caseOutcomes['with-staff']).toEqual({ title: 'Your complaint is logged', body: 'A staff member at the bank will look into it.' })
    expect(PCM.caseOutcomes['with-staff'].title).toBe('I don log your complaint')
    expect(PCM.caseOutcomes['with-staff'].body).not.toMatch(/desk|from here/)
  })
})
