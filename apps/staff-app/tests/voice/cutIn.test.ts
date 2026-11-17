// The customer cuts in while Assisa is talking: she stops, and leaves unsaid only her question (they
// have answered it). Everything else she had to tell them is still said.
import { describe, expect, it } from 'vitest'
import { cutInOn } from '../../src/features/voice/cutIn'

// Her opening at the kiosk: hello (1), the safety notice (2), "May I know your name?" (3).
const OPENING = [1, 2, 3]

describe('a cut-in', () => {
  it('during her first line: only her question is dropped; the safety notice is still said, and the line they talked over is said again', () => {
    // She is saying line 1 (it is on the screen); 2 and 3 are still to come.
    expect(cutInOn(OPENING, 1, 1)).toEqual({ answered: 3, again: 1 })
  })

  it('during the safety notice: it is said again, whole; her question is dropped', () => {
    expect(cutInOn(OPENING, 2, 2)).toEqual({ answered: 3, again: 2 })
  })

  it('during her question itself: she just stops (they are answering it)', () => {
    expect(cutInOn(OPENING, 3, 3)).toEqual({})
  })

  it('when she has said everything: nothing is dropped and nothing is said again', () => {
    expect(cutInOn(OPENING, 3, 0)).toEqual({})
  })

  it('between two lines (she is taking a breath): her question is dropped, nothing was talked over', () => {
    expect(cutInOn(OPENING, 1, 0)).toEqual({ answered: 3 })
  })

  it('a turn of one line (only a question): nothing else is touched', () => {
    expect(cutInOn([7], 6, 0)).toEqual({ answered: 7 })
    expect(cutInOn([7], 7, 7)).toEqual({})
  })

  it('before she has said anything at all', () => {
    expect(cutInOn([], 0, 0)).toEqual({})
  })

  it('never drops more than one line, however long her turn', () => {
    const turn = [10, 11, 12, 13, 14, 15]
    const result = cutInOn(turn, 10, 10)
    expect(result).toEqual({ answered: 15, again: 10 })
    // 11 to 14 are neither dropped nor repeated: they are simply said, in order.
  })
})
