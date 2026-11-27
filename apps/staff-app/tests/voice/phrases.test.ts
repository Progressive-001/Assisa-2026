// The owner's voice kit: the phrase list (src/features/voice/phrases.ts, docs/voice/phrases.csv) and
// the evaluation's sentences (src/features/voice/evaluation.ts). Nothing here calls a service.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { phraseList, phrasesCsv } from '../../src/features/voice/phrases'
import { EVAL_SENTENCES } from '../../src/features/voice/evaluation'
import { isApprovedLine } from '../../src/features/privacy/approvedLines'
import { speakable } from '../../src/features/voice/speakable'
import { linesFor } from '../../src/features/language/lines'
import { openaiInstructions } from '../../src/features/voice/instructions'
// @ts-expect-error: a plain script module, without types
import { previousInstructions } from '../../scripts/voice-eval/previous-instructions.mjs'

describe('the phrase list', () => {
  const list = phraseList()

  it('holds her fixed lines in English and Pidgin, every one approved for her own voice', () => {
    expect(list.filter((p) => p.language === 'en').length).toBeGreaterThan(200)
    expect(list.filter((p) => p.language === 'pcm').length).toBeGreaterThan(200)
    for (const p of list.filter((p) => !p.piece)) expect(isApprovedLine(p.text), p.text).toBe(true)
  })

  it('lists her pieces for “Read it to me” last, in both languages, and none of them is a line for the outside voice', () => {
    const pieces = list.filter((p) => p.piece)
    expect(pieces.filter((p) => p.language === 'en')).toHaveLength(Object.keys(linesFor('en').pieces).length)
    expect(pieces.filter((p) => p.language === 'pcm')).toHaveLength(Object.keys(linesFor('pcm').pieces).length)
    expect(list.findIndex((p) => p.piece)).toBe(list.length - pieces.length)
    for (const p of pieces) expect(p.frequent).toBe(false)
    // Single words like "five" or "A" are not approved, so a number or a name said as words is never sent.
    for (const word of ['five', 'double', 'zero', 'A', 'naira', 'the twenty-fifth', 'of November', 'Your name is spelled']) expect(isApprovedLine(word), word).toBe(false)
    expect(isApprovedLine('zero eight zero three one two three four five six seven')).toBe(false)
    expect(isApprovedLine('Your name is spelled O, Y, E, R, I, N, D, E')).toBe(false)
  })

  it('includes every conversational pool line and the staff-read line, marked to record first', () => {
    for (const language of ['en', 'pcm'] as const) {
      const L = linesFor(language)
      const pools = [...L.natural.noted, ...L.natural.declined, ...L.natural.empathy, ...L.natural.understood, ...L.natural.clarify, ...L.natural.transition, L.staffReadsDetails]
      for (const line of pools) expect(list.find((p) => p.language === language && p.text === line)?.frequent, line).toBe(true)
    }
  })

  it('never holds a line with a place left broken, or anyone’s details', () => {
    for (const p of list) {
      expect(p.text).not.toMatch(/\s[.,:;?!]|“\s*”/)
      expect(p.text).not.toMatch(/\bEmmanuel\b|\d{8,}/)
    }
  })

  it('docs/voice/phrases.csv is current (npm run voice:phrases writes it)', () => {
    const file = readFileSync(join(__dirname, '..', '..', '..', '..', 'docs', 'voice', 'phrases.csv'), 'utf8').replace(/\r\n/g, '\n')
    expect(file).toBe(phrasesCsv())
  })
})

describe('the evaluation’s sentences', () => {
  it('are her approved lines, except the few with made-up details (marked so)', () => {
    expect(EVAL_SENTENCES.length).toBeGreaterThanOrEqual(15)
    for (const s of EVAL_SENTENCES) expect(isApprovedLine(speakable(s.text)), s.id).toBe(!s.synthetic)
    // All six scenarios, and Pidgin.
    for (const scenario of ['A.', 'B.', 'C.', 'D.', 'E.', 'F.']) expect(EVAL_SENTENCES.some((s) => s.scenario.startsWith(scenario)), scenario).toBe(true)
    expect(EVAL_SENTENCES.some((s) => s.language === 'pcm')).toBe(true)
  })

  it('the old and new instructions differ, so the comparison compares something', () => {
    expect(previousInstructions('warm')).not.toBe(openaiInstructions('warm'))
    expect(previousInstructions('warm')).not.toMatch(/Listening sounds/)
    expect(openaiInstructions('warm')).toMatch(/Listening sounds/)
  })
})
