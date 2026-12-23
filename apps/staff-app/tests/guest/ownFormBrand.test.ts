// The upload box follows the brand (24 Nov 2026). It was first drawn in the kiosk's own teal — with a
// teal button, a teal wash and teal ticks — which breaks the design system's one hard rule:
// "acid-lime is the ONLY primary-action colour" (design-system/tokens.css). Teal is reserved for
// "pending / informational", and the kiosk's decorative teal is not the system's signal-teal at all.
// This keeps the box on the tokens, so a later pass can't quietly wander off them again.
//
// Since the /try redesign (Dec 2026) the step sits on the dark page with a white sheet, as the
// owner's design boards (Upload 1, 2 and 3): a done step is a quiet chip with a lime tick, and the
// neutrals are the system's own greys.
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const css = readFileSync(new URL('../../src/styles/kiosk/kiosk-demo.css', import.meta.url), 'utf8')
/** The upload box's own rules, and nothing else in the file. */
const block = css.slice(css.indexOf('/* "Upload your own form"'), css.indexOf('/* The welcome: the speaker'))

describe('the upload box follows the design system', () => {
  it('is there to check (the block was found)', () => {
    expect(block.length).toBeGreaterThan(2000)
    expect(block).toContain('.kdo-open')
  })

  it('uses the lime primary action for its button, with dark text on top', () => {
    const open = block.slice(block.indexOf('.kdo-open {'), block.indexOf('.kdo-open:hover'))
    expect(open).toContain('var(--cust-primary)')
    expect(open).toContain('var(--cust-primary-text)')
  })

  it('keeps lime as a mark, never as a large fill behind white text', () => {
    // Every place lime is a fill, it is small, and dark text sits on it: the button, the step that is
    // happening now (a small pill), or the thin line that passes over the page being read. Never a wide wash.
    const limeFills = block.match(/background(?:-color)?:\s*var\(--cust-primary\)/g) ?? []
    expect(limeFills).toHaveLength(3)
    const now = block.slice(block.indexOf('.kdo-steps li.is-now {'), block.indexOf('/* Done: the system'))
    expect(now).toContain('var(--cust-primary-text)')
  })

  it('does not use the kiosk’s decorative teal for anything', () => {
    expect(block).not.toMatch(/--kb-teal/)
    // Nor a hard-coded teal: the whole point of the pass.
    expect(block).not.toMatch(/#2bb5a3|#17806f|#e3f5f2|#02b8cc/i)
  })

  it('says "done" as the design does: a quiet chip with a lime tick, from the tokens', () => {
    const done = block.slice(block.indexOf('.kdo-steps li.is-done {'), block.indexOf('/* The two buttons'))
    expect(done).toContain('background: var(--color-graphite)')
    expect(done).toContain('color: var(--cust-primary)')
    expect(done).not.toMatch(/#[0-9a-f]{3,6}\b/i)
  })

  it('uses the system focus ring on light, never lime alone', () => {
    expect(block).toContain('var(--cust-focus)')
  })

  it('uses the system’s error colour for a problem, not a made-up one', () => {
    expect(block).not.toMatch(/#8a2b00|#eb5757/i)
    expect(block).toContain('var(--ink-red)')
  })

  it('takes its neutrals from the tokens: the customer text colours, and the system’s greys', () => {
    for (const token of ['--cust-text', '--cust-text-secondary', '--color-ash', '--color-fog', '--color-smoke', '--color-graphite']) expect(block).toContain(`var(${token})`)
  })
})
