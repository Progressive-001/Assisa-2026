// Nigeria's states are written as the states spell themselves, however listening heard them.
import { describe, expect, it } from 'vitest'
import { asksForState, stateAnswer, STATES, statesInAddress } from '../../src/features/assistant/states'
import { understandFor } from '../../src/features/guest/formFirstUnderstand'

describe('the states', () => {
  it('there are 36, and each is already right', () => {
    expect(STATES).toHaveLength(36)
    for (const state of STATES) {
      expect(stateAnswer(state)).toBe(state)
      expect(stateAnswer(`${state.toLowerCase()} state`)).toBe(`${state} State`)
    }
  })

  it('a state written as it sounds is spelled right', () => {
    for (const [heard, right] of [
      ['Oshun State', 'Osun State'],
      ['Ocean State.', 'Osun State'],
      ['OSHUN', 'OSUN'],
      ["I'm from Oshun State", 'Osun State'],
      ['Nassarawa', 'Nasarawa'],
      ['Ebony State', 'Ebonyi State'],
      ['Aqua Ibom State', 'Akwa Ibom State'],
      ['Plato State', 'Plateau State'],
      ['Cross Rivers', 'Cross River'],
    ]) expect(stateAnswer(heard), heard).toBe(right)
  })

  it('what is not a state of Nigeria stays as it was said', () => {
    for (const said of ['Texas', 'Accra', 'Abuja', 'FCT', 'Ikeja, Lagos', 'Nigeria']) expect(stateAnswer(said)).toBe(said)
  })
})

describe('where it is used', () => {
  const read = understandFor(undefined)
  const box = (label: string, kind = 'text') => ({ id: 'box', type: 'text', label, kind })

  it('in a box that asks for a state', () => {
    for (const label of ['State of origin', 'State', 'STATE OF RESIDENCE', 'Home State']) {
      expect(asksForState(label), label).toBe(true)
      expect(read(box(label), 'Oshun State')?.value, label).toBe('Osun State')
    }
  })

  it('never in another box', () => {
    for (const label of ['State your reason', 'Bank statement', 'Occupation', 'Marital status']) {
      expect(asksForState(label), label).toBe(false)
      expect(read(box(label), 'Ocean')?.value, label).toBe('Ocean')
    }
  })

  it('in an address, only the name before "State"', () => {
    expect(statesInAddress('5 Ocean Street, Oshogbo, Oshun State')).toBe('5 Ocean Street, Oshogbo, Osun State')
    expect(statesInAddress('2 Marian Road, Calabar, Cross River State')).toBe('2 Marian Road, Calabar, Cross River State')
    expect(statesInAddress('4 State Road, Uyo, Aqua Ibom State')).toBe('4 State Road, Uyo, Akwa Ibom State')
    expect(read(box('Home address', 'address'), '12 Station Road, Osogbo, Oshun State')?.value).toContain('Osun State')
  })
})
