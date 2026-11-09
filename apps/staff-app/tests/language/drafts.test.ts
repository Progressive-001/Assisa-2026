// Yorùbá, Igbo and Hausa are being written by native speakers, and none is on yet. These tests say
// how many lines each still needs (never failing just for that), keep the drafts out of every
// conversation, and check that no line written so far drops a name, amount or date the English says.
import { describe, expect, it } from 'vitest'
import { DRAFTS, missingLines } from '../../src/features/language/lines/drafts'
import { EN } from '../../src/features/language/lines/en'
import { PCM } from '../../src/features/language/lines/pcm'
import { LANGUAGES, lines, linesFor, speaking, type Language, type Lines } from '../../src/features/language/lines'
import { LANGUAGES_SOON } from '../../src/features/guest/scenarios'
import { WORKFLOW } from '../../src/data/workflow'
import { checkChange } from '../../server/requests'

/** The values a line with values uses: "name", "amount"… (from `${v.name}` and friends). */
const valuesOf = (line: unknown) => [...new Set([...String(line).matchAll(/\bv\.(\w+)/g)].map((m) => m[1]))].sort()

/** What a language's lines get wrong against English: a value dropped, a line of the wrong kind, a
 *  complaint type or question the English doesn't have. Empty when all is well. */
function problems(draft: Partial<Lines>): string[] {
  const wrong: string[] = []
  for (const [key, line] of Object.entries(draft) as [keyof Lines, unknown][]) {
    const en: unknown = EN[key]
    if (typeof en === 'function') {
      if (typeof line !== 'function') wrong.push(`${key}: should be a small function, like the English`)
      else {
        const dropped = valuesOf(en).filter((v) => !valuesOf(line).includes(v))
        if (dropped.length) wrong.push(`${key}: drops ${dropped.map((v) => `\${v.${v}}`).join(', ')}`)
      }
    } else if (typeof en === 'string') {
      if (typeof line !== 'string') wrong.push(`${key}: should be a fixed line, like the English`)
      else if (/\$\{|\bv\./.test(line)) wrong.push(`${key}: a fixed line can't hold a value`)
    } else if (key === 'means') {
      for (const type of Object.keys(line as object)) if (!(type in EN.means)) wrong.push(`means: "${type}" isn't a complaint type`)
    } else if (key === 'complaintQuestions') {
      for (const field of Object.keys(line as object)) if (!WORKFLOW.fields.some((f) => f.key === field)) wrong.push(`complaintQuestions: "${field}" isn't on the form`)
    }
  }
  return wrong
}

const ALL = missingLines({}).length

describe('the languages still being written', () => {
  for (const draft of DRAFTS) {
    const missing = missingLines(draft.lines)
    it(`${draft.name}: ${missing.length} of ${ALL} lines still to write (${draft.status})`, () => {
      // A report, not a failure: native speakers fill these in over time.
      console.info(`${draft.name}: ${missing.length} of ${ALL} lines still to write`)
      expect(missing.length).toBeLessThanOrEqual(ALL)
      expect(draft.status).toMatch(/not live/)
    })
  }

  it('counts every line, the complaint types and the form’s questions too', () => {
    expect(ALL).toBeGreaterThan(Object.keys(EN).length)
    expect(missingLines({})).toContain('means: Debited twice')
    expect(missingLines({})).toContain('complaintQuestions: amount.simpler')
    // Pidgin, which is live, has them all.
    expect(missingLines(PCM)).toEqual([])
  })
})

describe('none of them is on', () => {
  for (const draft of DRAFTS) {
    const id = draft.id as unknown as Language
    it(`${draft.name} can't be chosen: a conversation in it is in English`, () => {
      expect(LANGUAGES).not.toContain(id)
      expect(linesFor(id)).toBe(EN)
      expect(speaking(id, () => lines.askName)).toBe(EN.askName)
      expect(speaking(id, () => lines.greeting({ partOfDay: 'morning', guest: true }))).toBe(EN.greeting({ partOfDay: 'morning', guest: true }))
      // The server keeps a conversation in English or Pidgin only.
      expect(checkChange({ language: draft.id }).ok).toBe(false)
    })
  }

  it('the guest demo still shows them as coming soon', () => {
    expect(LANGUAGES_SOON.map((l) => l.label)).toEqual(['Yorùbá', 'Igbo', 'Hausa'])
  })
})

describe('a line keeps every value the English says', () => {
  for (const draft of DRAFTS) {
    it(`${draft.name}: no name, amount or date dropped`, () => {
      expect(problems(draft.lines)).toEqual([])
    })
  }

  it('Pidgin keeps them all', () => {
    expect(problems(PCM)).toEqual([])
  })

  it('a line that drops a value is caught', () => {
    expect(problems({ nameCheck: () => 'Thank you. Is that correct?' })).toEqual(['nameCheck: drops ${v.name}'])
    expect(problems({ complaintReadback: (v) => `${v.type}: ${v.amount}. Is everything correct?` })[0]).toMatch(/^complaintReadback: drops .*\$\{v\.date\}/)
    expect(problems({ askName: 'Your name is v.name' })).toEqual(["askName: a fixed line can't hold a value"])
    expect(problems({ means: { 'Money lost': 'x' } })).toEqual(['means: "Money lost" isn\'t a complaint type'])
  })
})
