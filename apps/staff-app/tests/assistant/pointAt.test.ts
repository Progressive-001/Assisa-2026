// Assisa points at what she talks about (src/features/assistant/pointAt.ts): each line that asks the
// customer to use something on the screen lights that thing up, in English and in Pidgin.
import { describe, expect, it } from 'vitest'
import { pointAt } from '../../src/features/assistant/pointAt'
import { linesFor } from '../../src/features/language/lines'

const EN = linesFor('en')
const PCM = linesFor('pcm')

describe('what she points at', () => {
  it('the microphone, when she explains it', () => {
    expect(pointAt(EN.choseVoice, EN)).toEqual(['mic'])
    expect(pointAt(PCM.choseVoice, PCM)).toEqual(['mic'])
  })

  it('the typing box, when she asks them to type', () => {
    expect(pointAt(EN.cantHear({ guest: true }), EN)).toEqual(['input'])
    expect(pointAt(EN.cantHear({ guest: false }), EN)).toEqual(['input'])
    expect(pointAt(EN.unclearOffer({ guest: false }), EN)).toEqual(['input'])
    expect(pointAt(PCM.unclearOffer({ guest: true }), PCM)).toEqual(['input'])
    expect(pointAt(EN.spellName, EN)).toEqual(['input'])
  })

  it('the box and then Send, when she has put their name in the box', () => {
    expect(pointAt(EN.nameInBox, EN)).toEqual(['input', 'send'])
  })

  it('lines with the customer’s own details are recognised by their fixed words', () => {
    expect(pointAt(EN.nameHeardBox({ name: 'Kehinde Ogundeyi' }), EN)).toEqual(['input'])
    expect(pointAt(EN.nameCheck({ name: 'Ada Eze' }), EN)).toEqual(['input'])
  })

  it('a spelled-back email points at the box only when she asks them to correct it there', () => {
    expect(pointAt(EN.spellBack({ spelled: 'A, D, A, at gmail dot com', box: true }), EN)).toEqual(['input'])
    expect(pointAt(EN.spellBack({ spelled: 'A, D, A, at gmail dot com', box: false }), EN)).toEqual([])
  })

  it('the answers to tap, when she offers them', () => {
    expect(pointAt(EN.troubleTap, EN)).toEqual(['replies'])
    expect(pointAt(EN.clashAgain, EN)).toEqual(['replies'])
    expect(pointAt(EN.whichToCorrectHow, EN)).toEqual(['replies'])
    expect(pointAt(PCM.sayYesOrNo, PCM)).toEqual(['replies'])
  })

  it('typing, or one she suggests: both, in the order she says them', () => {
    expect(pointAt(EN.choseText, EN)).toEqual(['input', 'replies'])
  })

  it('their picture, when listening has paused', () => {
    expect(pointAt(EN.listeningRested, EN)).toEqual(['you'])
    expect(pointAt(PCM.listeningRested, PCM)).toEqual(['you'])
  })

  it('a line in the middle of a longer message still counts', () => {
    expect(pointAt(`Okay. ${EN.troubleTap}`, EN)).toEqual(['replies'])
  })

  it('most of what she says points at nothing', () => {
    expect(pointAt(EN.askName, EN)).toEqual([])
    expect(pointAt(EN.safety, EN)).toEqual([])
    expect(pointAt('Thank you, that’s kind of you.', EN)).toEqual([])
  })
})
