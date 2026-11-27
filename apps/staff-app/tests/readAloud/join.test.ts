// "Read it to me" (features/voice/readAloud/join.ts): a customer's detail as a run of her recorded
// pieces, in English and Pidgin. Pure rules; nothing is played or sent. Synthetic details only.
import { describe, expect, it } from 'vitest'
import { detailReading, GAP, numberSteps, reading, wordsOf, type Detail } from '../../src/features/voice/readAloud/join'
import { PIECE_KEYS, piecesOf } from '../../src/features/voice/readAloud/pieces'

const TODAY = new Date(2026, 10, 27)
const say = (d: Detail, language: 'en' | 'pcm' = 'en') => {
  const r = detailReading(d, TODAY)
  expect(r.unsayable, `${d.kind} ${d.value}`).toEqual([])
  return wordsOf(r.steps, language)
}

describe('amounts, in words, the way a Nigerian bank reads them', () => {
  it('₦2,000,000, ₦250,500 and ₦18,500.50, in English and Pidgin', () => {
    expect(say({ kind: 'amount', value: '2000000' })).toBe('The amount is two million naira')
    expect(say({ kind: 'amount', value: '250500' })).toBe('The amount is two hundred and fifty thousand five hundred naira')
    expect(say({ kind: 'amount', value: '18500.50' })).toBe('The amount is eighteen thousand five hundred naira and fifty kobo')
    expect(say({ kind: 'amount', value: '2000000' }, 'pcm')).toBe('The money na two million naira')
    expect(say({ kind: 'amount', value: '250500' }, 'pcm')).toBe('The money na two hundred and fifty thousand five hundred naira')
    expect(say({ kind: 'amount', value: '18500.50' }, 'pcm')).toBe('The money na eighteen thousand five hundred naira and fifty kobo')
  })

  it('the British “and”, kobo alone, and the limits', () => {
    expect(wordsOf(numberSteps(1005)!)).toBe('one thousand and five')
    expect(wordsOf(numberSteps(2000050)!)).toBe('two million and fifty')
    expect(wordsOf(numberSteps(999999999999)!)).toBe('nine hundred and ninety nine billion nine hundred and ninety nine million nine hundred and ninety nine thousand nine hundred and ninety nine')
    expect(wordsOf(numberSteps(0)!)).toBe('zero')
    expect(numberSteps(1e12)).toBeNull()
    expect(say({ kind: 'amount', value: '0.5' })).toBe('The amount is fifty kobo')
    expect(detailReading({ kind: 'amount', value: '1000000000000' }).unsayable).toHaveLength(1)
    expect(detailReading({ kind: 'amount', value: 'about two million' }).unsayable).toHaveLength(1)
  })

  it('a comma’s pause after a thousand or a million, and none inside a number', () => {
    const steps = detailReading({ kind: 'amount', value: '250500' }).steps
    const five = steps.findIndex((s, i) => s.piece === 'n5' && steps[i - 1]?.piece === 'thousand')
    expect(steps[five].gap).toBe(GAP.comma)
    expect(steps.find((s) => s.piece === 'hundred')!.gap).toBe(GAP.word)
  })
})

describe('dates', () => {
  it('the day, the date and the month, across months; the year only when it isn’t this year', () => {
    expect(say({ kind: 'date', value: '2026-11-25' })).toBe('The date is Wednesday the twenty-fifth of November')
    expect(say({ kind: 'date', value: '2026-01-01' })).toBe('The date is Thursday the first of January')
    expect(say({ kind: 'date', value: '2026-02-28' })).toBe('The date is Saturday the twenty-eighth of February')
    expect(say({ kind: 'date', value: '2026-03-31' })).toBe('The date is Tuesday the thirty-first of March')
    expect(say({ kind: 'date', value: '2025-12-31' })).toBe('The date is Wednesday the thirty-first of December two thousand and twenty five')
    expect(say({ kind: 'date', value: '2026-11-25' }, 'pcm')).toBe('The date na Wednesday the twenty-fifth of November')
  })

  it('a date that isn’t one is not read', () => {
    expect(detailReading({ kind: 'date', value: '2026-02-30' }).unsayable).toEqual(['2026-02-30'])
    expect(detailReading({ kind: 'date', value: 'yesterday' }).unsayable).toEqual(['yesterday'])
  })
})

describe('numbers by their last four, as on the screen', () => {
  it('phone ending 5004: “five, double zero, four”', () => {
    expect(say({ kind: 'phone', value: '09020445004' })).toBe('Your phone number ends in five double zero four')
    expect(say({ kind: 'phone', value: '+234 902 044 5004' }, 'pcm')).toBe('Your phone number end with five double zero four')
  })

  it('account and reference endings; never more than four', () => {
    expect(say({ kind: 'account', value: '2059394884' })).toBe('Your account number ends in four double eight four')
    expect(say({ kind: 'account', value: '2059390000' }, 'pcm')).toBe('Your account number end with double zero double zero')
    expect(say({ kind: 'reference', value: 'FT26113AB777' })).toBe('Your transaction reference ends in B triple seven')
    expect(say({ kind: 'reference', value: 'ft-2611-x9q2' }, 'pcm')).toBe('Your transaction reference end with X nine Q two')
    for (const d of [{ kind: 'phone', value: '09020445004' }, { kind: 'account', value: '2059394884' }] as const) {
      const digits = detailReading(d).steps.filter((s) => /^n\d$/.test(s.piece))
      expect(digits.length).toBeLessThanOrEqual(4)
    }
  })
})

describe('names, spelled letter by letter', () => {
  it('a Nigerian name, a pause between names, doubled letters as “double”', () => {
    expect(say({ kind: 'name', value: 'Oyerinde Emmanuel' })).toBe('Your name is spelled O Y E R I N D E E double M A N U E L')
    const steps = detailReading({ kind: 'name', value: 'Oyerinde Emmanuel' }).steps
    expect(steps.filter((s) => s.gap === GAP.name)).toHaveLength(1)
    expect(say({ kind: 'name', value: 'Oyerinde Emmanuel' }, 'pcm')).toBe('Make I spell your name: O Y E R I N D E E double M A N U E L')
  })

  it('uncommon letters, hyphens and apostrophes', () => {
    expect(say({ kind: 'name', value: 'Ọláolúwa Adé-Ẹ̀kọ́' })).toBe('Your name is spelled O L A O L U W A A D E hyphen E K O')
    expect(say({ kind: 'name', value: 'Ngozi O’Neil-Xavier' })).toBe('Your name is spelled N G O zed I O apostrophe N E I L hyphen X A V I E R')
    expect(say({ kind: 'name', value: "D'Souza Zoë" }, 'pcm')).toBe('Make I spell your name: D apostrophe S O U zed A zed O E')
    expect(say({ kind: 'name', value: 'Aaron Saalim' })).toBe('Your name is spelled double A R O N S double A L I M')
  })

  it('a letter no piece says is not guessed: the name is not read', () => {
    expect(detailReading({ kind: 'name', value: 'Søren Ade' }).unsayable).toEqual(['ø'])
    expect(detailReading({ kind: 'name', value: 'محمد' }).unsayable.length).toBeGreaterThan(0)
  })
})

describe('email and address: only what the screen shows', () => {
  it('the email’s first letters and the part after the @, never the hidden letters', () => {
    expect(say({ kind: 'email', value: 'emmanuel.tosin@gmail.com', shown: 'emmanuel.t••••@gmail.com' })).toBe('Your email address starts with E double M A N U E L dot T and ends at gmail dot com')
    expect(say({ kind: 'email', value: 'ade@unilag.edu.ng', shown: 'a••@unilag.edu.ng' }, 'pcm')).toBe('Your email start with A and e end at U N I L A G dot E D U dot N G')
    const said = detailReading({ kind: 'email', value: 'emmanuel.tosin@gmail.com', shown: 'emmanuel.t••••@gmail.com' }).steps.map((s) => s.piece)
    expect(said).not.toContain('S')
  })

  it('the home address is never read: ask a member of staff', () => {
    expect(say({ kind: 'address', value: '12 Allen Avenue, Ikeja, Lagos' })).toBe('For your home address, please ask a member of staff.')
    expect(say({ kind: 'address', value: '12 Allen Avenue, Ikeja, Lagos' }, 'pcm')).toBe('For your house address, please ask the staff.')
  })
})

describe('a whole read-back', () => {
  it('each detail in turn, a breath between them, and “Is that right?” at the end', () => {
    const r = reading(
      [
        { kind: 'name', value: 'Ada Eze' },
        { kind: 'phone', value: '09020445004' },
        { kind: 'amount', value: '2000000' },
      ],
      { ask: true, today: TODAY },
    )
    expect(r.unsayable).toEqual([])
    expect(wordsOf(r.steps)).toBe('Your name is spelled A D A E zed E Your phone number ends in five double zero four The amount is two million naira Is that right?')
    expect(wordsOf(r.steps, 'pcm')).toMatch(/E correct\?$/)
    expect(r.steps.filter((s) => s.gap === GAP.detail)).toHaveLength(3)
    expect(r.steps[0].gap).toBe(0)
  })

  it('uses only pieces in the set, in both languages', () => {
    const r = reading(
      [
        { kind: 'name', value: 'Zainab Ọ̀ṣun-Bello' },
        { kind: 'email', value: 'x', shown: 'z_b+1.ade••••@yahoo.co.uk' },
        { kind: 'date', value: '2024-07-04' },
        { kind: 'amount', value: '987654321.99' },
        { kind: 'reference', value: 'AB12' },
      ],
      { ask: true, today: TODAY },
    )
    expect(r.unsayable).toEqual([])
    for (const s of r.steps) expect(PIECE_KEYS).toContain(s.piece)
    for (const language of ['en', 'pcm'] as const) for (const k of PIECE_KEYS) expect(piecesOf(language)[k], `${language} ${k}`).toBeTruthy()
  })
})
