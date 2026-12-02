// @vitest-environment jsdom
// The font probe runs once, not on every keystroke, and jsdom (no canvas) is told apart once, quietly.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { realFontMeasure, resetRealFontMeasure } from '../ink'

/** A canvas stand-in: the handwriting font is 2x wider than the fallback, so the probe sees it. */
function fakeCanvas(fontThere: boolean) {
  const calls = { getContext: 0, measureText: 0 }
  const ctx = {
    font: '',
    measureText(text: string) {
      calls.measureText += 1
      const size = Number(/(\d+)px/.exec(this.font)?.[1] ?? 10)
      const wide = fontThere && this.font.includes('Caveat')
      return { width: text.length * size * (wide ? 0.8 : 0.6) }
    },
  }
  const original = document.createElement.bind(document)
  vi.spyOn(document, 'createElement').mockImplementation(((tag: string) => {
    if (tag !== 'canvas') return original(tag)
    return {
      getContext: () => {
        calls.getContext += 1
        return ctx
      },
    } as unknown as HTMLCanvasElement
  }) as typeof document.createElement)
  return calls
}

beforeEach(() => {
  resetRealFontMeasure()
  vi.stubGlobal('navigator', { userAgent: 'Mozilla/5.0 Chrome/130' })
})
afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('the real-font measure is looked at once', () => {
  it('probes the font on the first call only, and reuses one canvas context', () => {
    const calls = fakeCanvas(true)
    const first = realFontMeasure()
    expect(first).toBeTypeOf('function')
    const probes = calls.measureText
    expect(probes).toBe(2)
    for (let i = 0; i < 20; i += 1) expect(realFontMeasure()).toBe(first)
    expect(calls.measureText).toBe(probes)
    expect(calls.getContext).toBe(1)
  })

  it('a font that is not ready is not probed again on every render, but is after the fonts finish loading', () => {
    const calls = fakeCanvas(false)
    const listeners: Array<() => void> = []
    Object.defineProperty(document, 'fonts', { configurable: true, value: { addEventListener: (_: string, fn: () => void) => listeners.push(fn) } })
    expect(realFontMeasure()).toBeUndefined()
    const probes = calls.measureText
    for (let i = 0; i < 20; i += 1) expect(realFontMeasure()).toBeUndefined()
    expect(calls.measureText).toBe(probes)
    listeners.forEach((fn) => fn())
    realFontMeasure()
    expect(calls.measureText).toBe(probes + 2)
    Reflect.deleteProperty(document, 'fonts')
  })
})

describe('without a canvas (jsdom)', () => {
  it('falls back to the estimate without asking for a canvas or logging "Not implemented"', () => {
    vi.stubGlobal('navigator', { userAgent: 'Mozilla/5.0 (linux) AppleWebKit/537.36 (KHTML, like Gecko) jsdom/26.0.0' })
    const created = vi.spyOn(document, 'createElement')
    const logged = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    for (let i = 0; i < 5; i += 1) expect(realFontMeasure()).toBeUndefined()
    expect(created).not.toHaveBeenCalledWith('canvas')
    expect(logged).not.toHaveBeenCalled()
  })
})
