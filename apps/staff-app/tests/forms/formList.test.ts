// The Forms pages' small words: counts, the last change, the found line, section titles.
import { describe, expect, it } from 'vitest'
import { askedOf, count, foundLine, lastChange, sentenceCase } from '../../src/features/forms/formList'
import type { FieldDef } from '../../src/types'

const by = { id: 's1', name: 'A. Johnson' }

describe('the Forms pages’ words', () => {
  it('counts in words', () => {
    expect(count(1, 'question')).toBe('1 question')
    expect(count(14, 'question')).toBe('14 questions')
  })

  it('only the questions Assisa asks are counted', () => {
    const fields = [{ key: 'a' }, { key: 'b', route: 'staff-only' }, { key: 'c' }] as FieldDef[]
    expect(askedOf(fields).map((f) => f.key)).toEqual(['a', 'c'])
  })

  it('the last change is the latest of uploaded, published, retired', () => {
    expect(lastChange({ uploadedAt: 1, uploadedBy: by })).toEqual({ what: 'Uploaded', at: 1, by: 'A. Johnson' })
    expect(lastChange({ uploadedAt: 1, uploadedBy: by, publishedAt: 5, publishedBy: { id: 's2', name: 'B. Okafor' } })).toEqual({ what: 'Published', at: 5, by: 'B. Okafor' })
    expect(lastChange({ uploadedAt: 1, uploadedBy: by, publishedAt: 5, retiredAt: 9 })).toEqual({ what: 'Retired', at: 9 })
  })

  it('says what Assisa found in one line', () => {
    expect(foundLine(14, 2)).toBe('Assisa found 14 questions · 2 left out')
    expect(foundLine(1, 0)).toBe('Assisa found 1 question')
  })

  it('puts shouted section titles in sentence case, keeping short acronyms', () => {
    expect(sentenceCase('PERSONAL DETAILS')).toBe('Personal details')
    expect(sentenceCase('BVN AND NIN')).toBe('BVN and NIN')
    expect(sentenceCase('Next of kin')).toBe('Next of kin')
    expect(sentenceCase('  The account ')).toBe('The account')
  })
})
