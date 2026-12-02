import { describe, expect, it } from 'vitest'
import { AREA_INK, TEXT_INK, fitInk, inkWidth, inkWidthEm } from '../ink'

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
    const lines = Math.ceil(inkWidth(address, fit.fontSize) / ((260 - TEXT_INK.padX) * 0.92))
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

describe('capitals are wider than lowercase, and are measured as such', () => {
  const name = 'OLUWASEUN ADEBAYO-WILLIAMS';

  it('a name in capitals counts wider than the same name in lowercase, and digits and spaces have their own width', () => {
    expect(inkWidthEm(name)).toBeGreaterThan(inkWidthEm(name.toLowerCase()) * 1.2);
    // Caveat 600 capitals measure about 0.50-0.53 em each, so 24 capitals alone are over 12 em.
    expect(inkWidthEm('OLUWASEUN')).toBeGreaterThanOrEqual(9 * 0.5);
    expect(inkWidthEm('1234')).toBeCloseTo(4 * TEXT_INK.digitWidth, 5);
    expect(inkWidthEm('  ')).toBeCloseTo(2 * TEXT_INK.spaceWidth, 5);
  });

  it('a long name in capitals in a 250 px box is drawn small enough to fit its width', () => {
    const fit = fitInk(name, 250, 30, TEXT_INK);
    const room = (250 - TEXT_INK.padX) * 0.92;
    // On one line, its worst case (0.53 em a capital, 0.30 for the hyphen and space) still fits the box.
    expect(fit.wrap).toBe(false);
    const worst = (24 * 0.53 + 2 * 0.3) * fit.fontSize;
    expect(worst).toBeLessThanOrEqual(250 - TEXT_INK.padX);
    expect(inkWidth(name, fit.fontSize)).toBeLessThanOrEqual(room);
    // The old 0.42-em guess would have kept it at 22 px, 249 px wide against 234 px of room.
    expect(fit.fontSize).toBeLessThan(22);
  });

  it('the same name in lowercase keeps a bigger size than in capitals', () => {
    expect(fitInk(name.toLowerCase(), 250, 30, TEXT_INK).fontSize).toBeGreaterThan(fitInk(name, 250, 30, TEXT_INK).fontSize);
  });

  it('uses the measure of the real font when one is given, and the estimate when it is not usable', () => {
    const narrow = () => 10;
    expect(fitInk(name, 250, 30, TEXT_INK, narrow).fontSize).toBe(TEXT_INK.base);
    const broken = () => Number.NaN;
    expect(fitInk(name, 250, 30, TEXT_INK, broken)).toEqual(fitInk(name, 250, 30, TEXT_INK));
  });
});
