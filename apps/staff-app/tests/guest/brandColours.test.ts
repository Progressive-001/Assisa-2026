// The kiosk and the demo follow the design system's colour rules (24 Nov 2026).
//
// design-system/tokens.css states the one hard rule:
//   "Accent discipline: acid-lime is the ONLY primary-action colour."
// and gives the rest specific jobs: signal-teal for "pending / informational", pulse-green for
// "submitted / verified", coral-red for "failed / error", amber for "needs attention".
//
// The demo had grown its own decorative palette alongside that: a kiosk teal (#2bb5a3, #17806f,
// #e3f5f2) used for a primary button, for the demos pill, for the settings menu's switches, and for
// hand-picked browns and ambers. None of it is in the system. This holds the two kiosk stylesheets to
// the tokens, so a later pass can't reintroduce a second palette.
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const read = (p: string) =>
  readFileSync(new URL(p, import.meta.url), 'utf8')
    // Comments explain the history (and name the colours that used to be here); they are not colour
    // use. Strip them before checking.
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, '')
const demo = read('../../src/styles/kiosk/kiosk-demo.css')
const kiosk = read('../../src/styles/kiosk/kiosk-b.css')
const tokens = read('../../../../design-system/tokens.css')

describe('the demo’s colours', () => {
  it('does not use the kiosk’s own teal anywhere', () => {
    for (const [name, css] of [['kiosk-demo.css', demo], ['kiosk-b.css', kiosk]] as const) {
      expect(css, name).not.toMatch(/--kb-teal\b/)
      expect(css, name).not.toMatch(/#2bb5a3|#17806f|#e3f5f2/i)
    }
  })

  it('does not invent a second signal-teal either', () => {
    // The system's is the only one: #02b8cc. Anything else that looks like teal is a new palette.
    expect(demo).not.toMatch(/#02b8cc/i)
    expect(kiosk).not.toMatch(/#02b8cc/i)
  })

  it('leaves the colour tokens in the design system, where they are defined', () => {
    // The colours it uses are the system's, named as variables.
    expect(tokens).toContain('--color-acid-lime: #e4f222')
    expect(tokens).toContain('--color-signal-teal: #02b8cc')
    expect(tokens).toContain('--color-pulse-green: #27a644')
    expect(tokens).toContain('--color-amber: #e8a13a')
  })

  it('keeps lime to actions, never as a large decorative fill', () => {
    // Where lime fills a shape in the demo: the demos bar and its dot, the primary buttons, the tick
    // and the bank's mark at the end, and on "Upload your own form" the step being done now and the
    // 3px line that passes down the page while it is read (the /try design, Dec 2026).
    const limeFills = [...demo.matchAll(/background:\s*(?:var\(--cust-primary\)|var\(--color-acid-lime\))/g)]
    const limeBars = [...kiosk.matchAll(/background:\s*(?:var\(--cust-primary\)|var\(--color-acid-lime\))/g)]
    // A handful, each a control — not a palette sprayed over the screen.
    expect(limeFills.length).toBeLessThanOrEqual(8)
    expect(limeBars.length).toBeLessThanOrEqual(8)
  })

  it('says "nearly spent" in the system’s amber, not a hand-picked one', () => {
    expect(demo).not.toMatch(/#c98a00|#e0b877|#fffaf0/i)
    expect(demo).toContain('var(--color-amber)')
  })

  it('says "error" in the system’s error colour', () => {
    expect(demo).not.toMatch(/#8a2b00/i)
    expect(demo).toContain('var(--ink-red)')
  })

  it('uses the system focus ring on light, never an accent alone', () => {
    // Every :focus-visible in the demo rings with --cust-focus.
    const rings = [...demo.matchAll(/:focus-visible\s*{[^}]*outline:\s*([^;]+);/g)].map((m) => m[1].trim())
    expect(rings.length).toBeGreaterThan(0)
    for (const ring of rings) expect(ring).toContain('var(--cust-focus)')
  })
})
