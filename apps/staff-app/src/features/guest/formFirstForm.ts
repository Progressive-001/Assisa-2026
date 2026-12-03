// The form the visitor chose, in the form-first screen's own terms.
//
// The kiosk (apps/staff-app) already knows everything the screen needs for ANY form — the bank's
// drawn example, the second example, a form the bank published, or the visitor's own upload: each
// detail, its question and simple words, its Pidgin, where it is written on the page (`place`: the
// box, the letter cells, the tick box of every option, the gap to write in beside "Others"), and the
// page images themselves. The form-first screen (apps/form-first) draws a form at A4 and fills it in
// with Assisa's cursor and camera. This module is the one translation between the two, so that
// every form a visitor can pick is shown on that screen, not only the drawn Meridian one.
//
// It is a translation, never a second reading: nothing here guesses a box. A detail whose box the
// kiosk does not know is still asked — at the bottom of the page that holds it — exactly as the
// kiosk would have asked it beside the paper.

import type { FieldDef, Place, Workflow } from '../../types.ts'
import { formIntro, type FormIntro } from './formIntro.ts'

// ── What the screen accepts (apps/form-first/src/types/form.ts) ──
//
// Written out here rather than imported: the two apps are built separately (their own tsconfig, their
// own deployment), so this is the contract between them — the form as JSON over HTTP — and not a
// dependency of one on the other's source.

export type CellFormat = 'date' | 'bvn' | 'phone' | 'amount'

export type FieldType = 'text' | 'textarea' | 'cells' | 'tick' | 'signature'

/** A page of a form that is not the drawn bank form, as the picture the screen draws. */
export type PageDrawing =
  | { kind: 'svg'; svg: string }
  | { kind: 'image'; url: string }

export type ScreenField = {
  id: string
  type: FieldType
  page: number
  x: number
  y: number
  w: number
  h: number
  section: number
  label: string
  labelPidgin?: string
  cellFormat?: CellFormat
  cellCount?: number
  align?: 'left' | 'right'
  prefix?: string
  tickGroup?: string
  tickMode?: 'single' | 'multi'
  tickOptionLabel?: string
  sensitive?: boolean
  /** The form says this detail must be filled in. */
  required?: boolean
  /** For a tick box: the name of the whole detail it belongs to ("Gender"), not just its option. */
  groupLabel?: string
  /** What the form says the detail is (date, phone, money, account, email, name, choice, text…): a
   *  short answer is never written as a whole sentence. */
  kind?: string
  placeholderSuggestion?: string
}

export type ScreenStep = {
  id: string
  section: number
  promptEn: string
  promptPidgin: string
  suggestionEn: string
  suggestionPidgin: string
  fieldIds: string[]
  primaryFieldId: string
  sensitive?: boolean
  /** The detail's own name as printed ("Date of birth"), for the line that offers to carry on. */
  label?: string
  /** The same question in simpler words, asked again when an answer was not understood. */
  simplerEn?: string
  simplerPidgin?: string
  /** What the answer is written as. The screen turns this into the step's own parser
   *  (`parseAnswer`), which is the one part of a step that cannot travel as JSON. For a choice, each
   *  option's own tick box, so the answer ticks the square the option is printed beside. */
  answer:
    | { kind: 'text' }
    | { kind: 'choice'; multi: boolean; options: { label: string; fieldId: string }[] }
}

export type ScreenForm = {
  id: string
  title: string
  subtitle: string
  formCode: string
  kind: 'bank-drawn' | 'uploaded-pdf'
  pageWidth: number
  pageHeight: number
  pageCount: number
  fields: ScreenField[]
  steps: ScreenStep[]
  drawings?: PageDrawing[]
  /** What Assisa says before the first question: what the form is, what it is for, how long it takes.
   *  No customer words in it. Absent: she goes straight to the first question. */
  intro?: FormIntro
}


/** The screen's A4, in the screen's own points (data/bankForm.ts: A4_WIDTH / A4_HEIGHT). */
export const A4_WIDTH = 595
export const A4_HEIGHT = 842

type Box = { x: number; y: number; w: number; h: number }

/** The span of a row of letter cells: the first cell's left edge to the last cell's right edge, at the
 *  row's own top and height. Falls back to the whole box when the cells are not usable. */
export function cellSpan(cells: Box[], box: Box): Box {
  if (!cells.length) return box
  const left = Math.min(...cells.map((c) => c.x))
  const right = Math.max(...cells.map((c) => c.x + c.w))
  return right > left ? { x: left, y: box.y, w: right - left, h: box.h } : box
}

/** A `place` box (fractions of the page, from its top left) in the screen's points. */
const at = (b: Box, w: number, h: number) => ({
  x: Math.round(b.x * w),
  y: Math.round(b.y * h),
  w: Math.round(b.w * w),
  h: Math.round(b.h * h),
})

/** How the screen writes a detail: in a box, one letter to a cell, as a tick, or as a paragraph. */
function typeOf(f: FieldDef, place: Place | undefined): FieldType {
  if (place?.ticks && Object.keys(place.ticks).length) return 'tick'
  if (place?.cells?.length) return 'cells'
  if (f.kind === 'longtext' || f.kind === 'address') return 'textarea'
  return 'text'
}

function cellFormatOf(f: FieldDef): CellFormat | undefined {
  if (f.kind === 'date') return 'date'
  if (f.kind === 'phone') return 'phone'
  // An account number is plain digits, not naira; an amount is naira.
  if (f.kind === 'account') return 'bvn'
  if (f.kind === 'money') return 'amount'
  return undefined
}

/**
 * What the dock offers to press: the first option, or a made-up answer of the right shape. Never
 * empty — the dock's only way forward for a visitor who does not want to type is that button, so a
 * question with nothing to suggest is a dead end. The values are the demo's own (synthetic, the same
 * person the kiosk answers with), and a visitor can always type or say something else instead.
 */
function suggestionOf(f: FieldDef, step: number, taken: ReadonlySet<string> = new Set()): string {
  if (f.options?.length) return f.options[0]
  const words = `${f.key.replace(/([a-z])([A-Z])/g, '$1 $2')} ${f.label}`.toLowerCase()
  // A box about someone else (the next of kin, a guarantor, a spouse) is never offered the customer's
  // own details; and no box is offered a value that already fills another one.
  const other = /next of kin|\bkin\b|\bnok\b|guarantor|referee|spouse|beneficiary/.test(words)
  const pick = (...choices: string[]) => choices.find((c) => !taken.has(c.toLowerCase())) ?? choices[choices.length - 1]
  // A date of birth is a long time ago; any other date (a transaction's) is a day or two back.
  if (f.kind === 'date') return /birth|dob|born/i.test(`${f.key} ${f.label}`) ? '14 March 1991' : 'Yesterday'
  if (f.kind === 'phone') return other ? pick('0805 217 6643', '0902 335 1180') : pick('0803 412 8891', '0813 774 2206')
  if (f.kind === 'email') return other ? pick('ifeoma.okafor@mail.ng') : pick('adaeze.okafor@mail.ng', 'adaeze.o@mail.ng')
  if (f.kind === 'money') return '₦50,000'
  if (f.kind === 'account') return pick('0123456789', '0234567891')
  if (f.kind === 'address') return other ? pick('7 Adeola Odeku St, Victoria Island, Lagos') : pick('18 Bode Thomas St, Surulere, Lagos', '24 Allen Ave, Ikeja, Lagos')
  if (f.kind === 'reference') return `MTB-${String(step + 1).padStart(4, '0')}`
  if (f.kind === 'longtext') return 'Money left my account yesterday, but I did not make the payment.'
  // A question with no shape of its own: answer it in its own words, never with a "Yes" that would be
  // written into a box meant for a place or a name. An employer is a place of work, not a job.
  if (/employer|company|business|organi[sz]ation|workplace/.test(words)) return pick('Greenfield Pharmacy', 'Lagos Island Clinic')
  if (/state|origin|place|city|town|lga/.test(words)) return pick('Lagos', 'Ogun State', 'Enugu')
  if (/date|dob|born/.test(words)) return /dob|born|birth/.test(words) ? '14 March 1991' : 'Yesterday'
  if (/name/.test(words)) return other ? pick('Ifeoma Okafor', 'Obinna Okafor') : pick('Adaeze Okafor', 'Adaeze Chidinma Okafor')
  if (/relationship|kin/.test(words)) return 'Sister'
  if (/occupation|job|work|employ/.test(words)) return pick('Clinical Pharmacist', 'Pharmacy Technician')
  if (/gender|sex/.test(words)) return 'Female'
  if (/marital/.test(words)) return 'Single'
  if (/pin|password/.test(words)) return '••••'
  // Never a placeholder ("Answer 12"): a believable place, which suits the boxes left (a branch, a town).
  return pick('Ikeja, Lagos', 'Yaba, Lagos', 'Lekki, Lagos', 'Abuja')
}

/** A long answer ("What happened, in the customer's words") is asked as a real question; the form
 *  keeps its own label on the paper. */
function storyQuestion(f: FieldDef): { en: string; pcm: string } | undefined {
  if (f.kind !== 'longtext') return undefined
  return f.key === 'description'
    ? { en: 'Tell me what happened, in your own words.', pcm: 'Tell me wetin happen, for your own words.' }
    : { en: 'Tell me about this, in your own words.', pcm: 'Tell me about am, for your own words.' }
}

/** The page of a detail (counted from 0), inside the pages the form actually has. */
const pageOf = (place: Place | undefined, pageCount: number) =>
  Math.max(0, Math.min(pageCount - 1, (place?.page ?? 1) - 1))

/**
 * The chosen form as the screen draws it.
 *
 * `pages` draws it: the demo's SVGs (the bank's examples, or the practice form) or the pictures of
 * the visitor's own pages, each fitted to the page's own size, which is where `place` puts the
 * answers.
 */
export interface FormFirstDefinitionOptions {
  /** Include the customer's name question when no kiosk conversation has already greeted them. */
  includeCustomerName?: boolean
  /** Ask the name in the parts the form prints (surname, first name, other names), each written in its
   *  own box, instead of as one full name. Only for a name whose parts the reading found. */
  nameInParts?: boolean
  /** What to offer as the tap-to-answer, by the detail's key, in place of the form's made-up ones: a
   *  chosen situation's own details. Each is what a visitor would say (a date as they say it). */
  suggestions?: Record<string, { en: string; pcm?: string }>
  /** Offer no tap-to-answer on any question (the visitor makes up their own situation). */
  noSuggestions?: boolean
}

/** The parts of a name as a form prints them, and how each is asked. Other names may be left empty. */
const NAME_PARTS = {
  surname: { label: 'Surname', en: 'What is your surname?', pcm: 'Wetin be your surname?', suggestion: 'Okafor', required: true },
  first: { label: 'First name', en: 'What is your first name?', pcm: 'Wetin be your first name?', suggestion: 'Adaeze', required: true },
  other: { label: 'Other names', en: 'Do you have other names? It’s fine to skip this one.', pcm: 'You get other names? If you no get, no wahala.', suggestion: 'Chidinma', required: false },
} as const

export function formFirstDefinition(
  form: Workflow,
  pages: PageDrawing[] = [],
  pageSize?: { w: number; h: number },
  options: FormFirstDefinitionOptions = {},
): ScreenForm {
  const pageW = Math.round(pageSize?.w ?? A4_WIDTH)
  const pageH = Math.round(pageSize?.h ?? A4_HEIGHT)
  const pageCount = Math.max(1, pages.length || form.pages?.length || 1)

  const fields: ScreenField[] = []
  const steps: ScreenStep[] = []
  // What the questions so far offer to be tapped: a box is never offered what already fills another.
  const taken = new Set<string>()

  // Asked in the order the kiosk asks it, in the kiosk's own words — the form's own question first,
  // then its simple words, then the Pidgin the form was read into.
  form.fields
    .filter((f) => f.route !== 'staff-only' && (options.includeCustomerName || f.key !== 'customerName'))
    .forEach((f, i) => {
      const place = f.place
      // The name printed in parts (surname, first name, other names): each part is asked, in the order
      // the form prints them, and written in its own box. One question for all three would leave the
      // form's first boxes unasked.
      if (f.key === 'customerName' && options.nameInParts && place?.parts && place.parts.length > 1) {
        for (const { part, box: partBox } of place.parts) {
          const words = NAME_PARTS[part]
          taken.add(words.suggestion.toLowerCase())
          const partId = `${f.key}:${part}`
          fields.push({
            id: partId,
            type: 'text',
            page: pageOf(place, pageCount),
            ...at(partBox, pageW, pageH),
            section: i,
            label: words.label,
            labelPidgin: words.label,
            required: words.required,
            kind: 'name',
            placeholderSuggestion: words.en,
          })
          steps.push({
            id: `${partId}-step`,
            section: i,
            promptEn: words.en,
            promptPidgin: words.pcm,
            suggestionEn: options.noSuggestions ? '' : words.suggestion,
            suggestionPidgin: options.noSuggestions ? '' : words.suggestion,
            fieldIds: [partId],
            primaryFieldId: partId,
            label: words.label,
            answer: { kind: 'text' },
          })
        }
        return
      }
      const page = pageOf(place, pageCount)
      const type = typeOf(f, place)
      const sensitive = f.spoken === 'omit' || f.shown === 'masked'
      // The squares printed beside the options, if this detail has any.
      const tickOptions = Object.keys(place?.ticks ?? {})
      // A detail the kiosk has no box for goes at the foot of its page: still asked, still written.
      const fallback = { x: 48, y: 120 + (i % 14) * 34, w: pageW - 96, h: 28 }
      const box = place ? at(place.box, pageW, pageH) : fallback
      const id = f.key
      const tickFieldIds = tickOptions.map((option) => `${id}:${option}`)

      if (type === 'tick' && place?.ticks && tickOptions.length) {
        // One tick box per option, at the box the kiosk knows for it — the same squares the kiosk
        // ticks beside the paper. A single-choice group clears the other options; a multi group permits several.
        const ticks = place.ticks
        tickOptions.forEach((option) => {
          const tickId = `${id}:${option}`
          fields.push({
            id: tickId,
            type: 'tick',
            page,
            ...at(ticks[option], pageW, pageH),
            section: i,
            label: option,
            labelPidgin: option,
            tickGroup: id,
            tickMode: f.kind === 'choice' ? 'single' : 'multi',
            tickOptionLabel: option,
            sensitive,
            required: f.required,
            groupLabel: f.label,
            kind: f.kind,
            placeholderSuggestion: f.question,
          })
        })
      } else if (type === 'cells' && place?.cells?.length) {
        // The row of cells only, from the first cell's left edge to the last cell's right edge: the
        // screen divides this into `cellCount` equal cells, one letter each. Not `box`, which can also
        // hold a printed sign before the cells (₦) and would push every letter onto the cell lines.
        fields.push({
          id,
          type: 'cells',
          page,
          ...at(cellSpan(place.cells, place.box), pageW, pageH),
          section: i,
          label: f.label,
          labelPidgin: f.pcm?.question,
          cellFormat: cellFormatOf(f),
          cellCount: Math.max(1, Math.min(24, place.cells.length)),
          sensitive,
          required: f.required,
          kind: f.kind,
          placeholderSuggestion: f.question,
        })
      } else {
        fields.push({
          id,
          type,
          page,
          ...box,
          section: i,
          label: f.label,
          labelPidgin: f.pcm?.question,
          sensitive,
          required: f.required,
          kind: f.key === 'customerName' ? 'name' : f.kind,
          placeholderSuggestion: f.question,
        })
      }
      const offered = options.suggestions?.[f.key]
      const suggested = options.noSuggestions ? '' : offered?.en ?? tickOptions[0] ?? suggestionOf(f, i, taken)
      taken.add(suggested.toLowerCase())

      steps.push({
        id: `${id}-step`,
        section: i,
        promptEn: f.question ?? storyQuestion(f)?.en ?? f.label,
        promptPidgin: f.pcm?.question ?? (f.question ? undefined : storyQuestion(f)?.pcm) ?? f.question ?? f.label,
        suggestionEn: suggested,
        suggestionPidgin: options.noSuggestions ? '' : offered?.pcm ?? suggested,
        simplerEn: f.simpler,
        simplerPidgin: f.pcm?.simpler,
        fieldIds: tickFieldIds.length ? tickFieldIds : [id],
        primaryFieldId: tickOptions.length ? `${id}:${tickOptions[0]}` : id,
        sensitive: f.spoken === 'omit',
        label: f.label,
        // A detail with tick boxes is answered by ticking them — one for a choice (a radio group),
        // any number for a group the form says "tick all that apply" (read as a text answer with
        // boxes, so "debit card and SMS alerts" ticks two). Only a detail with no boxes is written.
        answer: tickOptions.length
          ? {
              kind: 'choice',
              multi: f.kind !== 'choice',
              options: tickOptions.map((option) => ({ label: option, fieldId: `${id}:${option}` })),
            }
          : { kind: 'text' },
      })
    })

  // The pages travel with the definition: the screen draws them where it draws any page.
  return {
    id: form.id,
    title: form.name,
    subtitle: [form.institution, form.summary].filter(Boolean).join(' · ') || 'Your form',
    formCode: form.id.slice(0, 20).toUpperCase(),
    kind: 'uploaded-pdf',
    pageWidth: pageW,
    pageHeight: pageH,
    pageCount,
    fields,
    steps,
    drawings: pages,
    // Counted from the questions the customer will really be asked (steps), never staff-only boxes.
    intro: formIntro({ id: form.id, title: form.name, institution: form.institution, summary: form.summary }, steps.length),
  } as ScreenForm
}
