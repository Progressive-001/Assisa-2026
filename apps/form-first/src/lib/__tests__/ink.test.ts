import { describe, expect, it } from 'vitest'
import { AREA_INK, TEXT_INK, fitInk } from '../ink'

const address = '14 Adeola Odeku Street, Victoria Island, Lagos State, Nigeria'

describe('handwriting fits its box', () => {
  it('a short answer keeps the normal size on one line', () => {
    expect(fitInk('Amina Bello', 200, 24, TEXT_INK)).toEqual({ fontSize: 22, wrap: false })
  })

  it('a long answer in a short single-line box is drawn smaller, still on one line when that fits', () => {
    const fit = fitInk('14 Adeola Odeku Street, Lagos', 220, 24, TEXT_INK)
    expect(fit.fontSize).toBeLessThan(22)
    expect(fit.fontSize).toBeGreaterThanOrEqual(TEXT_INK.min)
  })

  it('a home address that cannot fit one line wraps onto more, inside the box height', () => {
    const fit = fitInk(address, 260, 52, TEXT_INK)
    expect(fit.wrap).toBe(true)
    const lines = Math.ceil((address.length * TEXT_INK.letterWidth * fit.fontSize) / ((260 - TEXT_INK.padX) * 0.92))
    expect(lines * fit.fontSize * TEXT_INK.lineHeight).toBeLessThanOrEqual(52 - TEXT_INK.padY)
  })

  it('a many-line box takes a long address at a good size', () => {
    const fit = fitInk(address, 527, 64, AREA_INK)
    expect(fit.wrap).toBe(true)
    expect(fit.fontSize).toBeGreaterThanOrEqual(18)
  })

  it('an address far too long for its box is written at the smallest size, never larger than the box allows', () => {
    const fit = fitInk(address.repeat(4), 150, 24, TEXT_INK)
    expect(fit.fontSize).toBe(TEXT_INK.min)
  })

  it('never writes larger than normal, and a taller box allows a larger size than a short one', () => {
    expect(fitInk('a', 100, 100, TEXT_INK).fontSize).toBe(TEXT_INK.base)
    expect(fitInk(address, 260, 80, TEXT_INK).fontSize).toBeGreaterThanOrEqual(fitInk(address, 260, 40, TEXT_INK).fontSize)
  })
})
