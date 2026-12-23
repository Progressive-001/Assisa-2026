// The demo's pill and its first screen tell the truth about what is left.
//
// A visitor who had spent both demos and came back, or tapped Start over, was shown "2 free demos"
// and a Start button again, chose a situation, and only then found the typing box locked at the first
// question (audit, 25 Nov 2026). Now the pill says what is left from the first screen, and when
// nothing is left the welcome says so kindly, with when the demos are back and one next step.
//
// One demo is one form started (features/guest/spent.ts), so the pill counts forms, two of them.
import { readFileSync } from 'node:fs'
import { createElement, type ComponentProps, type ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { StoreProvider } from '../../src/app/store/StoreProvider'
import { setGuest, setGuestDemo } from '../../src/features/guest/guest'
import { DEMOS_ALLOWED, demosBackAt, forgetSpent, keepSpent, noteDemoStarted, RESET_HOURS, spentDemos } from '../../src/features/guest/spent'
import { EN } from '../../src/features/language/lines/en'
import { PCM } from '../../src/features/language/lines/pcm'
import { formatTime } from '../../src/lib/format'
import KioskB, { DemoClock } from '../../src/ui/screens/KioskB'
import KioskDemo from '../../src/ui/screens/KioskDemo'

const HOUR = RESET_HOURS * 60 * 60 * 1000

beforeEach(() => forgetSpent())
afterEach(() => {
  forgetSpent()
  setGuest(false)
  setGuestDemo('')
})

const badge = (props: ComponentProps<typeof DemoClock>) => renderToStaticMarkup(createElement(DemoClock, props))
/** The demo's first screen, as a visitor opens it. */
const welcome = () => renderToStaticMarkup(createElement(StoreProvider, { guest: true, kiosk: true } as ComponentProps<typeof StoreProvider>, createElement(KioskDemo) as ReactNode))
/** `n` forms have been started in this browser. */
const startedForms = (n: number, at = Date.now()) => {
  for (let i = 0; i < n; i++) noteDemoStarted(at)
}

describe('the pill', () => {
  it('says “2 free demos” only while that is true', () => {
    const fresh = badge({ demosLeft: DEMOS_ALLOWED })
    expect(fresh).toContain('<b>2</b>')
    expect(fresh).toContain('free demos')
  })

  it('with both spent: “0 of 2 left”, not “2 free demos”', () => {
    const spent = badge({ demosLeft: 0, backAt: new Date(2026, 10, 25, 15, 40).getTime() })
    expect(spent).not.toContain('free demos')
    expect(spent).toContain('<b>0</b>')
    expect(spent).toContain('of 2 left')
    expect(spent).toContain('is-done')
    // Its name (hover, and for a screen reader) says when they are back.
    expect(spent).toContain('Both demos are used for now. They are ready again at 15:40.')
  })

  it('with one spent: “1 of 2 left”, and it says a demo is one form', () => {
    const half = badge({ demosLeft: 1 })
    expect(half).not.toContain('free demos')
    expect(half).toContain('<b>1</b>')
    expect(half).toContain('of 2 left')
    expect(half).not.toContain('is-done')
    expect(half).toContain('Each demo is one form.')
  })
})

describe('the first screen of the demo', () => {
  it('with nothing spent: the pills (no Start), and “2 of 2 demos left”', () => {
    const html = welcome()
    expect(html).toContain(EN.demoMoneyTitle)
    expect(html).not.toContain(EN.kioskStartIn)
    expect(html).toContain('2 of 2 demos left')
    expect(html).not.toContain('kd-spent')
  })

  it('with both spent: it says so at once, kindly, with when they are back and one next step', () => {
    const at = Date.now()
    startedForms(2, at)
    const html = welcome()
    // The truth, up front: no "2 free demos", and no Start that leads to a locked box.
    expect(html).not.toContain('free demos')
    expect(html).not.toContain(EN.kioskStartIn)
    expect(html).toContain('0 of 2 demos left')
    // Said in a sentence, with the time (an hour after their last answer).
    expect(html).toContain(EN.demoSpent({ time: formatTime(at + HOUR) }))
    // Not a dead end: one button on, and the way out is still in the bar.
    expect(html.match(/class="kb-start"/g)).toHaveLength(1)
    expect(html).toContain(EN.demoSpentNext)
    expect(html).toContain('kd-exit')
    // Nothing that invites them to begin: her recorded hello ("You get two demos. Tap Start"),
    // the steps of the demo, the made-up-details note.
    expect(html).not.toContain('kd-hear')
    expect(html).not.toContain('kd-wdemo')
    expect(html).not.toContain('Use made-up details only')
    // The notice can still be read in Pidgin.
    expect(html).toContain('>Pidgin</button>')
  })

  it('with one spent: the pills as usual, and “1 of 2 demos left” on the pill', () => {
    startedForms(1)
    const html = welcome()
    expect(html).toContain(EN.demoMoneyTitle)
    expect(html).not.toContain('free demos')
    expect(html).toContain('1 of 2 demos left')
    expect(html).not.toContain('kd-spent')
  })

  it('her recorded welcome is not played over the notice', () => {
    const kioskB = readFileSync(new URL('../../src/ui/screens/KioskB.tsx', import.meta.url), 'utf8')
    expect(kioskB).toMatch(/if \(!demo \|\| stage !== 'welcome' \|\| hear \|\| spentOut\) return/)
  })

  it('the notice is plain and warm in both languages, with the time in it', () => {
    for (const lines of [EN, PCM]) {
      const said = lines.demoSpent({ time: '15:40' })
      expect(said).toContain('15:40')
      expect(said).toMatch(/thank you/i)
      expect(`${said} ${lines.demoSpentNext}`).not.toMatch(/\bAI\b|sorry|error|limit|locked/i)
      expect(lines.demoSpentNext.length).toBeGreaterThan(0)
    }
    expect(PCM.demoSpent({ time: '15:40' })).not.toBe(EN.demoSpent({ time: '15:40' }))
  })
})

describe('when the demos are back', () => {
  it('an hour after the last answer', () => {
    const at = new Date(2026, 10, 25, 14, 40).getTime()
    startedForms(2, at)
    expect(demosBackAt(spentDemos(at))).toBe(at + HOUR)
    expect(demosBackAt({ demos: 0, at: 0 })).toBe(0)
  })

  it('starting over does not start the hour again (the time on the screen stays true)', () => {
    const at = new Date(2026, 10, 25, 14, 40).getTime()
    startedForms(2, at)
    const later = at + HOUR / 2
    keepSpent(later)
    expect(spentDemos(later).demos).toBe(2)
    expect(demosBackAt(spentDemos(later))).toBe(at + HOUR)
    // And at that time they are back.
    expect(spentDemos(at + HOUR + 1000).demos).toBe(0)
  })
})

describe('the website’s walkthrough is not a visitor’s demo', () => {
  // "Watch it fill the form" on the website is this same screen, playing itself in a loop, with no
  // paid call behind it. It used to spend the allowance like a visitor, and lock itself part-way
  // through a later loop; with the notice above it would have stopped at the welcome instead.
  const walkthrough = () =>
    renderToStaticMarkup(
      createElement(StoreProvider, { guest: true, kiosk: true } as ComponentProps<typeof StoreProvider>, createElement(KioskB, { demo: { onGetStarted: () => {}, selfPlaying: true }, onNext: () => {}, onLeave: () => {} }) as ReactNode),
    )

  it('it starts as new however much was spent on this browser', () => {
    startedForms(2)
    const html = walkthrough()
    expect(html).toContain(EN.kioskStartIn)
    expect(html).toContain('free demos')
    expect(html).not.toContain('kd-spent')
  })

  it('keeps the /try welcome and form picker before handing the choice to the silent form screen', () => {
    const site = readFileSync(new URL('../../../landing/src/ui/organisms/kiosk/KioskReal.tsx', import.meta.url), 'utf8')
    expect(site).toContain('<KioskB')
    expect(site).toContain('selfPlaying: true')
    expect(site).toContain('onOpenForm=')
    expect(site).toContain('<TryPage')
    expect(site).toContain('localOnly')
    const hook = readFileSync(new URL('../../src/features/guest/useKioskDemo.ts', import.meta.url), 'utf8')
    // Nothing remembered is read unless it counts, and the hook spends nothing itself.
    expect(hook).toMatch(/const counts = on && spends/)
    expect(hook).toMatch(/counts \? spentDemos\(now\) : NOTHING_SPENT/)
    expect(hook).not.toMatch(/noteDemoStarted|noteSpent/)
  })
})
