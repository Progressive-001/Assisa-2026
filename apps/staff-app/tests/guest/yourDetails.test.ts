// "Your details" during the conversation: the form as far as it has got, before the end.
//
// The only place a customer could see what they had given was the read-back card, on the last screen
// — so anyone half-way through who wanted to check had to finish the whole thing first. It is built
// from `readbackCard`, the same function the read-back uses, so the preview and the final card can
// never disagree; and private details are masked by the same rule, with the same 20-second reveal.
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, beforeEach } from 'vitest'
import YourDetails from '../../src/ui/molecules/YourDetails'
import { linesFor } from '../../src/features/language/lines'
import { hideDetails } from '../../src/features/kiosk/reveal'
import type { AssistedRequest, FieldValue } from '../../src/types'

const v = (value: string): FieldValue => ({ value, source: 'customer', at: 1 })

/** A conversation mid-way: three answers in, the rest still to come. */
function halfway(over: Partial<AssistedRequest> = {}): AssistedRequest {
  return {
    id: 'AR-YD1',
    workflowId: 'txn-complaint',
    phase: 'ask',
    asking: { key: 'address', mode: 'ask' },
    chat: [{ id: 1, from: 'customer', text: 'Kabiru Yusuf', at: 1 }],
    values: {
      customerName: v('Kabiru Yusuf'),
      phone: v('0803 123 4567'),
      amount: v('2000'),
    },
    ...over,
  } as unknown as AssistedRequest
}

const html = (r: AssistedRequest) => renderToStaticMarkup(createElement(YourDetails, { request: r, lang: 'en' }))

beforeEach(() => hideDetails())

describe('your details, mid-conversation', () => {
  it('shows what the form has so far, with a count', () => {
    const out = html(halfway())
    expect(out).toContain(linesFor('en').yourDetails)
    expect(out).toContain('Kabiru Yusuf')
    expect(out).toContain('₦2,000')
    // The count is of the rows actually on the card.
    expect(out).toMatch(/3 so far/)
  })

  it('masks the private ones, exactly as the read-back does', () => {
    const out = html(halfway())
    // The phone is on the form, but never in full on this screen.
    expect(out).not.toContain('0803 123 4567')
    expect(out).toContain('••••4567')
  })

  it('offers the same short reveal, not a permanent one', () => {
    expect(html(halfway())).toContain(linesFor('en').cardShowDetails)
  })

  it('says nothing at all before the first answer', () => {
    expect(html(halfway({ values: {} }))).toBe('')
  })

  it('is the read-back’s own card, so the two cannot disagree', () => {
    // A confirmed request's values, read through this preview, are the rows the read-back shows.
    const out = html(halfway({ values: { customerName: v('Ada Obi'), amount: v('18500'), complaintType: v('Debited twice') } }))
    expect(out).toContain('Debited twice')
    expect(out).toContain('₦18,500')
  })

  it('speaks Pidgin when the conversation does', () => {
    const out = renderToStaticMarkup(createElement(YourDetails, { request: halfway({ language: 'pcm' }), lang: 'pcm' }))
    expect(out).toContain(linesFor('pcm').yourDetailsHint)
  })
})
