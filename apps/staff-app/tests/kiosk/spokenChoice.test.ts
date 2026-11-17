// At the kiosk the customer can say their choice instead of tapping it, in English or Pidgin: the
// form ("complaint", "the first one", "open an account") and who is attending to them ("Bello",
// "anyone"). Anything unclear is not an answer: they say it again, or tap.
import { describe, expect, it } from 'vitest'
import { ANYONE_WORDS, COMPLAINT_WORDS, pickSpoken } from '../../src/features/kiosk/spokenChoice'
import { EN } from '../../src/features/language/lines/en'
import { PCM } from '../../src/features/language/lines/pcm'

const FORMS = [{ label: 'Transaction complaint', words: COMPLAINT_WORDS }, { label: 'Account opening' }, { label: 'Debit card request' }]
const STAFF = [{ label: 'T. Bello' }, { label: 'A. Johnson' }, { label: EN.kioskAnyoneTitle, words: ANYONE_WORDS }]

describe('saying the form', () => {
  it('by its name, or the words people use for it', () => {
    expect(pickSpoken('Complaint', FORMS)).toBe(0)
    expect(pickSpoken('I want to complain, please', FORMS)).toBe(0)
    expect(pickSpoken('My transfer failed', FORMS)).toBe(0)
    expect(pickSpoken('I want to open an account', FORMS)).toBe(1)
    expect(pickSpoken('Debit card.', FORMS)).toBe(2)
    expect(pickSpoken('a card', FORMS)).toBe(2)
  })
  it('by its place on the screen', () => {
    expect(pickSpoken('The first one', FORMS)).toBe(0)
    expect(pickSpoken('second', FORMS)).toBe(1)
    expect(pickSpoken('Number three', FORMS)).toBe(2)
    expect(pickSpoken('two', FORMS)).toBe(1)
    expect(pickSpoken('the last one', FORMS)).toBe(2)
    expect(pickSpoken('the fifth one', FORMS)).toBeUndefined()
  })
  it('in Pidgin', () => {
    expect(pickSpoken('Na complain I wan make', FORMS)).toBe(0)
    expect(pickSpoken('I wan open account', FORMS)).toBe(1)
    expect(pickSpoken('Na the first one', FORMS)).toBe(0)
    expect(pickSpoken('Abeg, card', FORMS)).toBe(2)
  })
  it('nothing clear is not an answer', () => {
    expect(pickSpoken('', FORMS)).toBeUndefined()
    expect(pickSpoken('Hello?', FORMS)).toBeUndefined()
    expect(pickSpoken('I want to fill the form', FORMS)).toBeUndefined()
    // Two forms named at once.
    expect(pickSpoken('account opening or debit card', FORMS)).toBeUndefined()
  })
})

describe('saying who is attending', () => {
  it('a name, or anyone', () => {
    expect(pickSpoken('Bello', STAFF)).toBe(0)
    expect(pickSpoken('Mr Johnson', STAFF)).toBe(1)
    expect(pickSpoken('Anyone', STAFF)).toBe(2)
    expect(pickSpoken('anybody wey free', STAFF)).toBe(2)
    expect(pickSpoken(PCM.kioskAnyoneTitle, STAFF)).toBe(2)
    expect(pickSpoken('the first one', STAFF)).toBe(0)
  })
})

describe('the kiosk’s screens, read aloud', () => {
  it('every new line is in English and Pidgin, and Pidgin keeps the house rules', () => {
    const keys = ['kioskStartIn', 'kioskOrType', 'kioskSayIt', 'kioskListening', 'kioskNotCaught', 'kioskStarting', 'kioskRefSaidDesk', 'kioskSoundOnTip', 'kioskSoundOffTip'] as const
    for (const key of keys) {
      expect(EN[key]).toBeTruthy()
      expect(PCM[key]).toBeTruthy()
      expect(PCM[key]).not.toMatch(/\b(oya|omo|how far)\b|\bo\.?$/i)
    }
    expect(EN.kioskStartIn).toBe('Start in English')
    expect(PCM.kioskStartIn).toBe('Make we start for Pidgin')
  })
  it('the last screen says where to go, never the reference', () => {
    expect(EN.kioskRefSaid({ staff: 'T. Bello' })).toBe('Your reference number is on the screen. Please go to T. Bello with your ID.')
    expect(PCM.kioskRefSaid({ staff: 'T. Bello' })).toBe('Your reference number dey the screen. Please go meet T. Bello with your ID.')
  })
})

describe('reading a kiosk screen aloud', () => {
  it('waits for a slow voice: a line is only passed over if it has gone on far longer than any line takes', async () => {
    const { stallFor } = await import('../../src/features/kiosk/useReadAloud')
    // A voice that arrives 7, or 20, seconds late is waited for (it used to be given up on after 6).
    expect(stallFor('Good morning. I’m Assisa.')).toBeGreaterThan(40000)
    // Longer lines get longer, and none is held for ever.
    expect(stallFor('I’ll ask you each question and write your answers on it. You can watch it fill in as you go.')).toBeGreaterThan(stallFor('Good morning. I’m Assisa.'))
    expect(stallFor('x'.repeat(400))).toBeLessThan(120000)
  })
})
