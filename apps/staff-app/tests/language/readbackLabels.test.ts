// The read-back card and "Your details" speak the customer's language: in Pidgin every label of the
// complaint form is Pidgin, in English it is the form's own. Another form keeps its own labels.
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { readbackCard } from '../../src/features/assistant/agent'
import { speaking } from '../../src/features/language/lines'
import { EN } from '../../src/features/language/lines/en'
import { PCM } from '../../src/features/language/lines/pcm'
import { WORKFLOW } from '../../src/data/workflow'
import type { AssistedRequest, Workflow } from '../../src/types'
import YourDetails from '../../src/ui/molecules/YourDetails'

const v = (value: string) => ({ value, source: 'customer' as const, at: 1 })
const values = {
  customerName: v('Ajibola Martins'), accountNumber: v('3012345678'), phone: v('08031234567'), email: v('a.martins@example.com'), address: v('12 Allen Avenue, Ikeja'),
  complaintType: v('Unrecognised debit'), txnDate: v('2026-11-18'), amount: v('2000'), txnType: v('Transfer'), channel: v('Mobile app'), txnRef: v('Not given'), resolution: v('Investigate and explain'),
}
// The English labels the owner saw on the Pidgin card (/try, 28 Nov 2026).
const ENGLISH_ON_PIDGIN = ['Customer name', 'What happened', 'Transaction date', 'Amount', 'Type of transaction', 'Where it happened', 'Transaction reference / session ID', 'What the customer wants']

describe('read-back labels in the customer’s language', () => {
  it('every field of the complaint form has a label in both languages; in English it is the form’s own', () => {
    for (const f of WORKFLOW.fields) {
      expect(EN.cardLabels[f.key]).toBe(f.label)
      expect(PCM.cardLabels[f.key]).toBeTruthy()
    }
  })

  it('in Pidgin, no label on the card is left in English', () => {
    const card = readbackCard(values, WORKFLOW, PCM)
    expect(card.length).toBeGreaterThan(10)
    for (const row of card) expect(row.label).toBe(PCM.cardLabels[row.key])
    for (const english of ENGLISH_ON_PIDGIN) expect(card.map((r) => r.label)).not.toContain(english)
    // Inside a Pidgin conversation, the card follows it without being told.
    expect(speaking('pcm', () => readbackCard(values).map((r) => r.label))).toEqual(card.map((r) => r.label))
    // And English stays English.
    expect(readbackCard(values, WORKFLOW, EN).find((r) => r.key === 'resolution')?.label).toBe('What the customer wants')
  })

  it('each Pidgin label still reads after "the" ("You don correct the amount of money")', () => {
    for (const label of Object.values(PCM.cardLabels)) expect(label).not.toMatch(/^(the|your|wetin|how|which)\b/i)
  })

  it('“Your details” shows the Pidgin labels too', () => {
    const request = { id: 'AR-L1', workflowId: WORKFLOW.id, values, language: 'pcm' } as unknown as AssistedRequest
    const html = renderToStaticMarkup(createElement(YourDetails, { request }))
    expect(html).toContain(`<dt>${PCM.cardLabels.amount}</dt>`)
    expect(html).toContain(`<dt>${PCM.cardLabels.customerName}</dt>`)
    expect(html).not.toContain('<dt>Customer name</dt>')
  })

  it('a bank’s own form keeps its own labels, in Pidgin too', () => {
    const form: Workflow = { ...WORKFLOW, id: 'own-form', name: 'Card request', fields: [{ key: 'amount', label: 'Card limit', kind: 'money', route: 'ai', required: true, critical: false, question: 'What limit?' }] }
    expect(readbackCard({ amount: v('50000') }, form, PCM).map((r) => r.label)).toEqual(['Card limit'])
  })
})
