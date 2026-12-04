// Every form the kiosk offers, in the form-first screen's own terms: the questions, the boxes, the
// pages. This is the translation the handover depends on, so it is checked against real forms: the
// drawn Meridian A4 form, the second example, and a form the way a visitor's own upload arrives (a
// reading with boxes but no page pictures at all).
import { describe, expect, it } from 'vitest'
import { MERIDIAN_FORM, MERIDIAN_PAGES } from '../../src/data/meridianForm'
import { SAMPLE_FORM, SAMPLE_PAGES, sampleFormWithPidgin } from '../../src/data/sampleForm'
import { COMPLAINT_PAGES } from '../../src/data/complaintForm'
import { complaintHandover } from '../../src/features/guest/complaintHandover'
import type { FieldDef, Workflow } from '../../src/types'
import { A4_HEIGHT, A4_WIDTH, formFirstDefinition } from '../../src/features/guest/formFirstForm'
import {
  beginFieldCorrection,
  canTapAnyBox,
  completeCurrentAct,
  createInitialChoreographyState,
  enterChoosingCorrection,
  getAssisaCaption,
  markCurrentActWriting,
  submitCustomerInput,
} from '../../../form-first/src/lib/choreography'
import { fromHandedForm } from '../../../form-first/src/lib/handedForm'
import type { ChoreographyState, FormDefinition } from '../../../form-first/src/types/form'

const svgs = (pages: { svg: string }[]) => pages.map((p) => ({ kind: 'svg' as const, svg: p.svg }))

describe('a chosen form, as the form-first screen draws it', () => {
  it('asks every detail the kiosk asks, in the same order', () => {
    const screen = formFirstDefinition(MERIDIAN_FORM, svgs(MERIDIAN_PAGES))
    const kiosk = MERIDIAN_FORM.fields.filter((f) => f.route !== 'staff-only' && f.key !== 'customerName')
    expect(screen.steps).toHaveLength(kiosk.length)
    expect(screen.steps.map((s) => s.id)).toEqual(kiosk.map((f) => `${f.key}-step`))
    // A detail is one box, or — for a choice — one box per option (`key:option`), each at its own
    // square. The details, in order, are the kiosk's details, in order.
    expect([...new Set(screen.fields.map((f) => f.id.split(':')[0]))]).toEqual(kiosk.map((f) => f.key))
    // The same words: the form's own question, then the Pidgin it was read into.
    for (const [i, f] of kiosk.entries()) {
      expect(screen.steps[i].promptEn).toBe(f.question ?? f.label)
      expect(screen.steps[i].promptPidgin).toBe(f.pcm?.question ?? f.question ?? f.label)
    }
  })

  it('can ask the name too when the form-first screen starts without a kiosk greeting', () => {
    const screen = formFirstDefinition(SAMPLE_FORM, svgs(SAMPLE_PAGES), undefined, { includeCustomerName: true })
    expect(screen.steps[0]?.id).toBe('customerName-step')
    expect(screen.fields.some((field) => field.id === 'customerName')).toBe(true)
  })

  it('draws every page, at A4', () => {
    const screen = formFirstDefinition(MERIDIAN_FORM, svgs(MERIDIAN_PAGES))
    expect(screen.drawings).toHaveLength(MERIDIAN_PAGES.length)
    expect(screen.pageCount).toBe(MERIDIAN_PAGES.length)
    expect(screen.pageWidth).toBe(A4_WIDTH)
    expect(screen.pageHeight).toBe(A4_HEIGHT)
    expect(screen.drawings?.[0].kind).toBe('svg')
  })

  it('puts each answer in the box the kiosk knows, on the page it is printed on', () => {
    const screen = formFirstDefinition(MERIDIAN_FORM, svgs(MERIDIAN_PAGES))
    for (const f of MERIDIAN_FORM.fields) {
      const drawn = screen.fields.find((d) => d.id === f.key)
      if (!drawn || !f.place) continue
      const pageW = screen.pageWidth
      const pageH = screen.pageHeight
      expect(drawn.page).toBe(Math.max(0, Math.min(screen.pageCount - 1, f.place.page - 1)))
      expect(drawn.x).toBe(Math.round(f.place.box.x * pageW))
      expect(drawn.y).toBe(Math.round(f.place.box.y * pageH))
      expect(drawn.w).toBe(Math.round(f.place.box.w * pageW))
      expect(drawn.h).toBe(Math.round(f.place.box.h * pageH))
    }
  })

  it('writes one letter to a cell, and ticks a choice', () => {
    const screen = formFirstDefinition(MERIDIAN_FORM, svgs(MERIDIAN_PAGES))
    const cells = screen.fields.filter((f) => f.type === 'cells')
    expect(cells.length).toBeGreaterThan(0)
    for (const c of cells) expect(c.cellCount).toBeGreaterThan(0)
    const ticks = screen.fields.filter((f) => f.type === 'tick')
    expect(ticks.length).toBeGreaterThan(0)
    for (const t of ticks) expect(['single', 'multi']).toContain(t.tickMode)
    // A date in cells is a date; a number in cells is an amount, written from the right.
    const date = screen.fields.find((f) => f.id === 'dateOfBirth')
    if (date?.type === 'cells') expect(date.cellFormat).toBe('date')
  })

  it('shows a suggestion for every question, and never a secret', () => {
    const screen = formFirstDefinition(MERIDIAN_FORM, svgs(MERIDIAN_PAGES))
    // Never empty: the dock's suggestion is the only way forward for a visitor who does not type.
    for (const s of screen.steps) {
      expect(s.suggestionEn.length).toBeGreaterThan(0)
      expect(s.suggestionPidgin.length).toBeGreaterThan(0)
    }
    // The BVN is private: the step is marked, so the screen never reads it aloud.
    const bvn = screen.steps.find((s) => /bvn/i.test(s.id))
    if (bvn) expect(bvn.sensitive).toBe(true)
  })

  it('draws a tick box for every option, at its own box, and ticks the one named', () => {
    const screen = formFirstDefinition(MERIDIAN_FORM, svgs(MERIDIAN_PAGES))
    const group = MERIDIAN_FORM.fields.find((f) => f.place?.ticks && Object.keys(f.place.ticks).length)
    expect(group).toBeTruthy()
    const options = Object.keys(group!.place!.ticks!)
    const drawn = screen.fields.filter((f) => f.tickGroup === group!.key)
    expect(drawn.map((d) => d.id)).toEqual(options.map((o) => `${group!.key}:${o}`))
    // Each is where the kiosk writes it, not all in the group's first box.
    const boxes = drawn.map((d) => `${d.x},${d.y}`)
    expect(new Set(boxes).size).toBe(boxes.length)
    // And the step carries the same options, so the answer ticks the right square.
    const step = screen.steps.find((s) => s.primaryFieldId.startsWith(`${group!.key}:`))!
    expect(step.fieldIds).toEqual(options.map((o) => `${group!.key}:${o}`))
    expect(step.primaryFieldId).toBe(`${group!.key}:${options[0]}`)
    expect(step.answer).toEqual({
      kind: 'choice',
      multi: group!.kind !== 'choice',
      options: options.map((o) => ({ label: o, fieldId: `${group!.key}:${o}` })),
    })
  })

  it('lets more than one option be ticked where the form says so', () => {
    // "E-banking services (tick all that apply)" is read as a text answer with boxes: any number of
    // its squares may be ticked, so its step must not be a one-of-many choice.
    const screen = formFirstDefinition(SAMPLE_FORM, svgs(SAMPLE_PAGES))
    const multi = screen.steps.find((s) => /eBankingServices/i.test(s.primaryFieldId))
    expect(multi).toBeTruthy()
    expect(multi!.answer.kind).toBe('choice')
    if (multi!.answer.kind === 'choice') {
      expect(multi!.answer.multi).toBe(true)
      expect(multi!.answer.options.length).toBeGreaterThan(1)
      for (const option of multi!.answer.options) {
        expect(screen.fields.find((f) => f.id === option.fieldId)?.tickMode).toBe('multi')
      }
    }
    const single = screen.steps.find((s) => /typeOfAccount/i.test(s.primaryFieldId))
    if (single?.answer.kind === 'choice') expect(single.answer.multi).toBe(false)
  })

  it('translates the second example too: it is not only the Meridian form', () => {
    const screen = formFirstDefinition(SAMPLE_FORM, svgs(SAMPLE_PAGES))
    const kiosk = SAMPLE_FORM.fields.filter((f) => f.route !== 'staff-only' && f.key !== 'customerName')
    expect(screen.steps).toHaveLength(kiosk.length)
    expect(screen.drawings).toHaveLength(SAMPLE_PAGES.length)
    expect(screen.title).toBe(SAMPLE_FORM.name)
  })

  it('hands the bundled sample form to the Pidgin walkthrough with its authored wording from the first field', () => {
    const screen = formFirstDefinition(sampleFormWithPidgin(), svgs(SAMPLE_PAGES), undefined, { includeCustomerName: true })
    expect(screen.steps.find((step) => step.id === 'customerName-step')?.promptPidgin).toBe('Please, wetin be your full name with your title?')
    expect(screen.steps.find((step) => step.id === 'dateOfBirth-step')?.promptPidgin).toBe('Wetin be your date of birth?')
  })

  it('draws a visitor own upload: their pages, or blank paper if none were kept', () => {
    // The reader keeps page pictures only for photos; a PDF's pages are not kept as images. The form
    // is still drawn, and still asked, with the answers in their boxes.
    const own = { ...SAMPLE_FORM, id: 'own-1234', name: 'My bank form' }
    const blank = formFirstDefinition(own, [])
    expect(blank.pageCount).toBe(Math.max(1, own.pages?.length ?? 1))
    expect(blank.steps).toHaveLength(
      own.fields.filter((f) => f.route !== 'staff-only' && f.key !== 'customerName').length
    )
    // And with their own page pictures, those are what is drawn.
    const pictured = formFirstDefinition(own, [
      { kind: 'image', url: '/api/demo/form/own-1234/pages/1' },
    ])
    expect(pictured.drawings).toEqual([{ kind: 'image', url: '/api/demo/form/own-1234/pages/1' }])
    expect(pictured.kind).toBe('uploaded-pdf')
  })

  it('keeps every written answer inside the page it is drawn on', () => {
    const screen = formFirstDefinition(SAMPLE_FORM, svgs(SAMPLE_PAGES))
    for (const f of screen.fields) {
      expect(f.page).toBeGreaterThanOrEqual(0)
      expect(f.page).toBeLessThan(screen.pageCount)
      expect(f.x).toBeGreaterThanOrEqual(0)
      expect(f.x + f.w).toBeLessThanOrEqual(screen.pageWidth + 1)
    }
  })
})

// The Sandbox Bank account-opening form, as the kiosk hands it over from the tile: asked from the top
// of the form, in the form's own order, and filled only from what the customer says.
describe('the Sandbox account-opening form, asked from the top', () => {
  const wire = () => JSON.parse(JSON.stringify(
    formFirstDefinition(sampleFormWithPidgin(), svgs(SAMPLE_PAGES), undefined, { includeCustomerName: true, nameInParts: true }),
  ))
  const handed = () => {
    const form = fromHandedForm(wire())
    if (!form) throw new Error('the form should be usable')
    return form
  }
  const settle = (state: ChoreographyState, form: FormDefinition) => {
    let current = state
    for (let guard = 0; current.phase === 'performing' && guard < 50; guard++) {
      current = completeCurrentAct(markCurrentActWriting(current, form), form)
    }
    return current
  }

  it('starts with Surname, then First name, then Other names, each in its own box', () => {
    const screen = wire() as ReturnType<typeof formFirstDefinition>
    expect(screen.steps.slice(0, 4).map((s) => s.id)).toEqual([
      'customerName:surname-step',
      'customerName:first-step',
      'customerName:other-step',
      'dateOfBirth-step',
    ])
    expect(screen.steps[0].promptEn).toBe('What is your surname?')
    expect(screen.steps[0].promptPidgin).toBe('Wetin be your surname?')
    const boxes = ['surname', 'first', 'other'].map((part) => screen.fields.find((f) => f.id === `customerName:${part}`)!)
    // The three parts are three different boxes, written where the form prints them.
    expect(new Set(boxes.map((b) => `${b.x},${b.y}`)).size).toBe(3)
    expect(boxes.map((b) => b.required)).toEqual([true, true, false])
    // The rest follows the form's own order.
    expect(screen.steps.map((s) => s.label).slice(3, 6)).toEqual(['Date of birth', 'Gender', 'Marital status'])
  })

  it('opens on Surname, and on the first unasked box after it, when the screen starts', () => {
    const form = handed()
    let state = createInitialChoreographyState(form)
    expect(state.activeFieldId).toBe('customerName:surname')
    state = settle(submitCustomerInput(state, form, 'Okafor'), form)
    expect(state.activeFieldId).toBe('customerName:first')
  })

  it('never ticks Gender (or Marital status) unless the customer answers that question', () => {
    const form = handed()
    let state = createInitialChoreographyState(form)
    for (const said of ['Okafor', 'Adaeze', 'skip', '14 March 1991']) state = settle(submitCustomerInput(state, form, said), form)
    expect(state.stepIndex).toBe(form.steps.findIndex((s) => s.id === 'gender-step'))
    expect(Object.keys(state.values).filter((id) => id.startsWith('gender:') || id.startsWith('maritalStatus:'))).toEqual([])
    // A "yes" answers nothing about male or female.
    state = settle(submitCustomerInput(state, form, 'yes'), form)
    expect(state.values['gender:Male']).toBeUndefined()
    state = settle(submitCustomerInput(state, form, 'female'), form)
    expect(state.values['gender:Female']).toBe(true)
    expect(state.values['gender:Male']).toBe(false)
    expect(state.values['maritalStatus:Single']).toBeUndefined()
  })

  it('reports empty required boxes at the read-back, and lets them be tapped in Change mode', () => {
    const form = handed()
    let state = createInitialChoreographyState(form)
    // Skip every question: nothing is written, and the read-back says what is still empty.
    for (let guard = 0; state.phase === 'asking' && guard < 40; guard++) state = settle(submitCustomerInput(state, form, 'skip'), form)
    expect(state.phase).toBe('readback')
    expect(Object.keys(state.values)).toEqual([])
    const caption = getAssisaCaption(state, form, 'en')
    expect(caption).toMatch(/^Still empty: Surname, First name, Date of birth/)
    expect(caption).not.toMatch(/Other names|Marital status|Email/)
    expect(getAssisaCaption(state, form, 'pcm')).toMatch(/^Dis one still empty: Surname/)
    // Change mode: an empty required box can be tapped and filled.
    state = enterChoosingCorrection(state)
    expect(canTapAnyBox(state.phase)).toBe(true)
    state = beginFieldCorrection(state, form, 'customerName:surname')
    expect(state.phase).toBe('correcting')
    state = settle(submitCustomerInput(state, form, 'Okafor'), form)
    expect(state.values['customerName:surname']).toBe('Okafor')
    expect(state.phase).toBe('readback')
  })
})

describe('the answer offered for a box suits that box', () => {
  const screen = formFirstDefinition(sampleFormWithPidgin(), svgs(SAMPLE_PAGES), undefined, { includeCustomerName: true, nameInParts: true })
  const offered = (key: string) => screen.steps.find((s) => s.id === `${key}-step`)!.suggestionEn

  it('the employer is a place of work, never the occupation', () => {
    expect(offered('occupation')).toBe('Clinical Pharmacist')
    expect(offered('employer')).not.toBe(offered('occupation'))
    expect(offered('employer')).toBe('Greenfield Pharmacy')
  })

  it('the next of kin is never offered the customer’s own name, phone number or address', () => {
    const own = ['Adaeze Okafor', 'Adaeze', 'Okafor', 'Chidinma']
    expect(own).not.toContain(offered('nextOfKinsFullName'))
    expect(offered('nextOfKinsFullName')).not.toMatch(/^Adaeze\b/)
    expect(offered('nextOfKinsPhoneNumber')).not.toBe(offered('phone'))
  })

  it('no free answer is offered for two different boxes', () => {
    // A choice's first option (Yes, Savings) and a date ("Yesterday") may repeat; written answers may not.
    const written = screen.steps
      .filter((s) => s.answer?.kind === 'text' && !/date|birth/i.test(s.id))
      .map((s) => s.suggestionEn.toLowerCase())
    expect(new Set(written).size).toBe(written.length)
  })
})

// A detail whose box was not found is never written over the printed form: it goes on extra pages.
describe('details with no box on the form go on extra pages', () => {
  const field = (key: string, label: string, extra: Partial<FieldDef> = {}): FieldDef => ({
    key,
    label,
    kind: 'text',
    route: 'ai',
    required: false,
    critical: false,
    ...extra,
  })
  const placed = field('surname', 'Surname', { place: { page: 1, box: { x: 0.1, y: 0.2, w: 0.5, h: 0.03 } } })
  const formOf = (fields: FieldDef[], pages = 1): Workflow =>
    ({ ...SAMPLE_FORM, id: 'own-extra', name: 'My form', fields, pages: Array.from({ length: pages }, () => ({ w: 1240, h: 1754 })) }) as Workflow
  const svgOf = (screen: ReturnType<typeof formFirstDefinition>, page: number) => {
    const d = screen.drawings?.[page]
    return d?.kind === 'svg' ? d.svg : ''
  }

  it('puts an unplaced answer on the extra page, and leaves a placed one where it is', () => {
    const screen = formFirstDefinition(formOf([placed, field('note', 'Anything else')]), [{ kind: 'image', url: '/p/1' }])
    const a = screen.fields.find((f) => f.id === 'surname')!
    const b = screen.fields.find((f) => f.id === 'note')!
    expect(a.page).toBe(0)
    expect(a.x).toBe(Math.round(0.1 * screen.pageWidth))
    expect(b.page).toBe(1)
    expect(screen.pageCount).toBe(2)
    expect(screen.drawings).toHaveLength(2)
    expect(screen.drawings?.[0]).toEqual({ kind: 'image', url: '/p/1' })
    expect(svgOf(screen, 1)).toContain('Extra details')
    expect(svgOf(screen, 1)).toContain('Answers that have no box on the form')
    expect(svgOf(screen, 1)).toContain('Anything else')
  })

  it('lands on the extra page index even when no page was drawn', () => {
    // The kiosk hands over `[]` for a form it holds: its own pages stay blank, the extra page is last.
    const screen = formFirstDefinition(formOf([placed, field('note', 'Anything else')], 3), [])
    expect(screen.pageCount).toBe(4)
    expect(screen.drawings).toHaveLength(4)
    expect(screen.fields.find((f) => f.id === 'note')!.page).toBe(3)
    expect(svgOf(screen, 0)).toBe('')
    expect(svgOf(screen, 3)).toContain('Anything else')
  })

  it('writes the answer on its own line, below the label, inside the page', () => {
    const screen = formFirstDefinition(formOf([field('a', 'First'), field('b', 'Second')]))
    const [a, b] = ['a', 'b'].map((id) => screen.fields.find((f) => f.id === id)!)
    expect(b.y - a.y).toBe(34)
    for (const f of [a, b]) {
      expect(f.x).toBeGreaterThanOrEqual(0)
      expect(f.x + f.w).toBeLessThanOrEqual(screen.pageWidth)
      expect(f.y + f.h).toBeLessThanOrEqual(screen.pageHeight)
    }
  })

  it('gives a long answer a taller row', () => {
    const screen = formFirstDefinition(formOf([field('a', 'First'), field('story', 'Tell us more', { kind: 'longtext' }), field('b', 'Last')]))
    const [a, story, b] = ['a', 'story', 'b'].map((id) => screen.fields.find((f) => f.id === id)!)
    expect(story.type).toBe('textarea')
    expect(story.h).toBeGreaterThan(a.h * 2)
    expect(b.y - story.y).toBe(68)
  })

  it('has no page of its own for a form with no pages and no boxes: the extra pages are the only pages', () => {
    const own = { ...formOf([field('a', 'First'), field('b', 'Second')]), pages: undefined } as unknown as Workflow
    const screen = formFirstDefinition(own, [])
    expect(screen.pageCount).toBe(1)
    expect(screen.drawings).toHaveLength(1)
    expect(svgOf(screen, 0)).toContain('Extra details')
    expect(screen.fields.every((f) => f.page === 0)).toBe(true)
    // With enough details to need a second sheet, there are two pages and no blank one before them.
    const many = { ...own, fields: Array.from({ length: 30 }, (_, i) => field(`d${i}`, `Detail ${i}`)) } as unknown as Workflow
    const long = formFirstDefinition(many, [])
    expect(long.pageCount).toBe(2)
    expect(svgOf(long, 0)).toContain('Detail 0')
  })

  it('keeps one blank page for a placed box when no page was drawn or counted', () => {
    const own = { ...formOf([placed, field('note', 'Anything else')]), pages: undefined } as unknown as Workflow
    const screen = formFirstDefinition(own, [])
    expect(screen.pageCount).toBe(2)
    expect(screen.fields.find((f) => f.id === 'surname')!.page).toBe(0)
    expect(screen.fields.find((f) => f.id === 'note')!.page).toBe(1)
    expect(svgOf(screen, 0)).toBe('')
  })

  it('has no extra page when every detail is placed', () => {
    const screen = formFirstDefinition(formOf([placed]), [{ kind: 'image', url: '/p/1' }])
    expect(screen.pageCount).toBe(1)
    expect(screen.drawings).toEqual([{ kind: 'image', url: '/p/1' }])
  })

  it('has no extra page on the built-in demo forms', () => {
    for (const [form, pages] of [[MERIDIAN_FORM, MERIDIAN_PAGES], [SAMPLE_FORM, SAMPLE_PAGES]] as const) {
      const screen = formFirstDefinition(form, svgs(pages), undefined, { includeCustomerName: true, nameInParts: true })
      expect(screen.pageCount).toBe(pages.length)
      expect(screen.drawings).toHaveLength(pages.length)
      for (const f of screen.fields) expect(f.page).toBeLessThan(pages.length)
    }
    const complaint = complaintHandover(null)
    expect(complaint.pageCount).toBe(COMPLAINT_PAGES.length)
    expect(complaint.drawings).toHaveLength(COMPLAINT_PAGES.length)
  })

  it('spills onto a second extra page when the first is full', () => {
    const many = Array.from({ length: 30 }, (_, i) => field(`d${i}`, `Detail ${i}`))
    const screen = formFirstDefinition(formOf([placed, ...many]), [{ kind: 'image', url: '/p/1' }])
    const pagesUsed = new Set(screen.fields.filter((f) => f.id.startsWith('d')).map((f) => f.page))
    expect([...pagesUsed].sort()).toEqual([1, 2])
    expect(screen.pageCount).toBe(3)
    expect(screen.drawings).toHaveLength(3)
    expect(svgOf(screen, 2)).toContain('Extra details')
    // No answer sits past the foot of its page.
    for (const f of screen.fields) expect(f.y + f.h).toBeLessThanOrEqual(screen.pageHeight)
    // Every extra page is drawn with its own rows only.
    expect(svgOf(screen, 1)).toContain('Detail 0')
    expect(svgOf(screen, 1)).not.toContain('Detail 29')
    expect(svgOf(screen, 2)).toContain('Detail 29')
  })

  it('escapes a label that comes from an uploaded form, and cuts a long one', () => {
    const nasty = `<script>alert(1)</script> & "Tom's" box`
    const long = 'x'.repeat(100)
    const screen = formFirstDefinition(formOf([field('n', nasty), field('l', long)]))
    const svg = svgOf(screen, 1)
    expect(svg).not.toContain('<script>')
    expect(svg).toContain('&lt;script&gt;alert(1)&lt;/script&gt; &amp; &quot;Tom&#39;s&quot; box')
    expect(svg).not.toContain(long)
    expect(svg).toContain(`${'x'.repeat(57)}...`)
    // The question the visitor hears keeps the form's own words.
    expect(screen.steps.find((s) => s.id === 'n-step')!.label).toBe(nasty)
  })
})

describe('the answer offered fits the box', () => {
  const offer = (label: string, extra: Partial<FieldDef> = {}) => {
    const f: FieldDef = { key: label.replace(/\W+/g, ''), label, kind: 'text', route: 'ai', required: false, critical: false, ...extra }
    const form = { ...SAMPLE_FORM, id: 'own-offer', name: 'F', fields: [f], pages: undefined } as unknown as Workflow
    return formFirstDefinition(form).steps[0].suggestionEn
  }
  const dispute = 'Money left my account yesterday, but I did not make the payment.'

  it('offers the dispute sentence only for a box about a complaint', () => {
    expect(offer('What happened, in the customer’s words', { key: 'description', kind: 'longtext' })).toBe(dispute)
    expect(offer('Describe the issue', { kind: 'longtext' })).toBe(dispute)
    expect(offer('Nature of the dispute', { kind: 'longtext' })).toBe(dispute)
    expect(offer('Delivery instructions', { kind: 'longtext' })).toBe('Please call me before delivery.')
    expect(offer('Anything else we should know', { kind: 'longtext' })).toBe('Please call me if you need more details.')
  })

  it('offers an item, a quantity, a price, a postcode, an order number and a note', () => {
    expect(offer('Item')).toBe('Rice, 50 kg bag')
    expect(offer('Product description')).toBe('Rice, 50 kg bag')
    expect(offer('Quantity')).toBe('2')
    expect(offer('Qty')).toBe('2')
    for (const label of ['Price', 'Unit price', 'Subtotal', 'Sub total', 'Total', 'Tax', 'Shipping', 'Discount', 'Fee', 'Amount due']) {
      expect(offer(label)).toBe('₦25,000')
    }
    expect(offer('ZIP code')).toBe('100001')
    expect(offer('Postal code')).toBe('100001')
    expect(offer('Order number')).toBe('ORD-10482')
    expect(offer('Invoice no.')).toBe('ORD-10482')
    expect(offer('Notes')).toBe('Please call me if you need more details.')
    expect(offer('Comments')).toBe('Please call me if you need more details.')
    expect(offer('Remarks')).toBe('Please call me if you need more details.')
  })

  it('keeps delivery wording for boxes about delivery or an order', () => {
    expect(offer('Order notes')).toBe('Please call me before delivery.')
    expect(offer('Shipping remarks')).toBe('Please call me before delivery.')
    expect(offer('Notes')).not.toMatch(/delivery/)
  })

  it('tests quantity and price before the item', () => {
    expect(offer('Item price')).toBe('₦25,000')
    expect(offer('Item 1 quantity')).toBe('2')
    expect(offer('Total items')).toBe('2')
    expect(offer('Item description')).toBe('Rice, 50 kg bag')
  })

  it('offers an item for an item box the reader called a long answer, and a different one for each row', () => {
    expect(offer('Item', { kind: 'longtext' })).toBe('Rice, 50 kg bag')
    expect(offer('Goods', { kind: 'longtext' })).toBe('Rice, 50 kg bag')
    expect(offer('Item 1')).toBe('Rice, 50 kg bag')
    expect(offer('Item 2')).toBe('Vegetable oil, 5 litres')
    expect(offer('Item 3', { kind: 'longtext' })).toBe('Sugar, 1 bag')
    // Five rows, five different things.
    expect(new Set([1, 2, 3, 4, 5].map((n) => offer(`Item ${n}`))).size).toBe(5)
    // A tax, a price or a count of items is never an item.
    expect(offer('Item 1 tax')).toBe('₦25,000')
    expect(offer('Number of items')).toBe('2')
    // A complaint's words still come first for a long box.
    expect(offer('Item in dispute', { kind: 'longtext' })).toBe(dispute)
  })

  it('does not offer money for a shipping method, a shipping address or a discount code', () => {
    for (const label of ['Shipping method', 'Shipping address', 'Discount code']) expect(offer(label)).not.toBe('₦25,000')
    expect(offer('Shipping method')).not.toBe('••••')
    expect(offer('Shipping address')).toMatch(/Lagos/)
    expect(offer('Shipping cost')).toBe('₦25,000')
  })

  it('offers a phone number or an email for a plain-text box that asks for one', () => {
    expect(offer('Phone')).toMatch(/^0\d{3} \d{3} \d{4}$/)
    expect(offer('Telephone')).toMatch(/^0\d{3} /)
    expect(offer('Mobile number')).toMatch(/^0\d{3} /)
    expect(offer('GSM')).toMatch(/^0\d{3} /)
    expect(offer('Email/PayPal')).toMatch(/@mail\.ng$/)
    expect(offer('E-mail')).toMatch(/@mail\.ng$/)
  })

  it('does not break the rules that were already there', () => {
    expect(offer('Order date')).toBe('Yesterday')
    expect(offer('State of origin')).toBe('Lagos')
    expect(offer('Full name')).toBe('Adaeze Okafor')
    expect(offer('Tax ID number')).not.toBe('₦25,000')
    expect(offer('Amount', { kind: 'money' })).toBe('₦50,000')
  })
})
