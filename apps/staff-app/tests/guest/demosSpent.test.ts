// The demo's pill and its first screen tell the truth about what is left.
//
// A visitor who had spent both demos and came back, or tapped Start over, was shown "2 free demos"
// and a Start button again, chose a situation, and only then found the typing box locked at the first
// question (audit, 25 Nov 2026). Now the pill says what is left from the first screen, and when
// nothing is left the welcome says so kindly, with when the demos are back and one next step.
//
// Found on the way: every answer was being counted twice while the conversation was on screen (once
// from the conversation, once from what had just been remembered about it), so "2 free demos" ended
// after about one.
import { readFileSync } from 'node:fs'
import { createElement, type ComponentProps, type ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { StoreProvider } from '../../src/app/store/StoreProvider'
import { FULL_DEMO_MESSAGES, GUEST_LIMITS, setGuest, setGuestDemo } from '../../src/features/guest/guest'
import { demoLimits } from '../../src/features/guest/kioskDemo'
import { demosBackAt, forgetSpent, keepSpent, noteSpent, RESET_HOURS, spentDemos, spentElsewhere } from '../../src/features/guest/spent'
import { EN } from '../../src/features/language/lines/en'
import { PCM } from '../../src/features/language/lines/pcm'
import { formatTime } from '../../src/lib/format'
import type { AssistedRequest } from '../../src/types'
import KioskB, { DemoClock } from '../../src/ui/screens/KioskB'
import KioskDemo from '../../src/ui/screens/KioskDemo'

const HOUR = RESET_HOURS * 60 * 60 * 1000
const ALL = GUEST_LIMITS.messages

beforeEach(() => forgetSpent())
afterEach(() => {
  forgetSpent()
  setGuest(false)
  setGuestDemo('')
})

const badge = (props: ComponentProps<typeof DemoClock>) => renderToStaticMarkup(createElement(DemoClock, props))
/** The demo's first screen, as a visitor opens it. */
const welcome = () => renderToStaticMarkup(createElement(StoreProvider, { guest: true, kiosk: true } as ComponentProps<typeof StoreProvider>, createElement(KioskDemo) as ReactNode))
/** A conversation in which the visitor has answered `n` times. */
const answered = (n: number, at = Date.now()) =>
  ({ id: 'AR-1', workflowId: 'txn-complaint', phase: 'ask', values: {}, chat: Array.from({ length: n }, (_, i) => ({ id: i, from: 'customer' as const, text: 'x', at })) }) as unknown as AssistedRequest

describe('the pill, before the visitor has answered anything', () => {
  it('says “2 free demos” only while that is true', () => {
    const fresh = badge({ messagesLeft: ALL, started: false })
    expect(fresh).toContain('<b>2</b>')
    expect(fresh).toContain('free demos')
  })

  it('back with both spent: “0 of 2 left”, not “2 free demos”', () => {
    const spent = badge({ messagesLeft: 0, started: false, backAt: new Date(2026, 10, 25, 15, 40).getTime() })
    expect(spent).not.toContain('free demos')
    expect(spent).toContain('<b>0</b>')
    expect(spent).toContain('of 2 left')
    expect(spent).toContain('is-done')
    // Its name (hover, and for a screen reader) says when they are back.
    expect(spent).toContain('Both demos are used for now. They are ready again at 15:40.')
  })

  it('back with one spent: “1 of 2 left”', () => {
    const half = badge({ messagesLeft: ALL - FULL_DEMO_MESSAGES, started: false })
    expect(half).not.toContain('free demos')
    expect(half).toContain('<b>1</b>')
    expect(half).toContain('of 2 left')
    expect(half).not.toContain('is-done')
  })

  it('nearly all spent: the last half, marked', () => {
    const last = badge({ messagesLeft: 2, started: false })
    expect(last).toContain('<b>½</b>')
    expect(last).toContain('is-low')
  })
})

describe('the first screen of the demo', () => {
  it('with nothing spent: Start, and “2 free demos”', () => {
    const html = welcome()
    expect(html).toContain(EN.kioskStartIn)
    expect(html).toContain('free demos')
    expect(html).not.toContain('kd-spent')
  })

  it('with both spent: it says so at once, kindly, with when they are back and one next step', () => {
    const at = Date.now()
    noteSpent(ALL, at)
    const html = welcome()
    // The truth, up front: no "2 free demos", and no Start that leads to a locked box.
    expect(html).not.toContain('free demos')
    expect(html).not.toContain(EN.kioskStartIn)
    expect(html).toContain('<b>0</b>')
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

  it('with one spent: Start as usual, and “1 of 2 left” on the pill', () => {
    noteSpent(FULL_DEMO_MESSAGES)
    const html = welcome()
    expect(html).toContain(EN.kioskStartIn)
    expect(html).not.toContain('free demos')
    expect(html).toContain('of 2 left')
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
    noteSpent(ALL, at)
    expect(demosBackAt(spentDemos(at))).toBe(at + HOUR)
    expect(demosBackAt({ messages: 0, at: 0 })).toBe(0)
  })

  it('starting over does not start the hour again (the time on the screen stays true)', () => {
    const at = new Date(2026, 10, 25, 14, 40).getTime()
    noteSpent(ALL, at)
    const later = at + HOUR / 2
    keepSpent(later)
    expect(spentDemos(later).messages).toBe(ALL)
    expect(demosBackAt(spentDemos(later))).toBe(at + HOUR)
    // And at that time they are back.
    expect(spentDemos(at + HOUR + 1000).messages).toBe(0)
  })
})

describe('each answer is counted once', () => {
  /** What the pill has left after `n` answers in this conversation, the way the demo works it out:
   *  each answer is noted as it is given, and what was noted is read back. */
  const leftAfter = (n: number, before = 0) => {
    const at = Date.now()
    if (before) noteSpent(before, at)
    for (let i = 1; i <= n; i++) noteSpent(before + i, at)
    return demoLimits(answered(n, at), at, undefined, spentElsewhere(before, spentDemos(at).messages, n)).messagesLeft
  }

  it('six answers leave nineteen of twenty-five, not thirteen', () => {
    expect(leftAfter(6)).toBe(ALL - 6)
  })

  it('one full demo leaves one full demo', () => {
    expect(leftAfter(FULL_DEMO_MESSAGES)).toBe(ALL - FULL_DEMO_MESSAGES)
    expect(leftAfter(FULL_DEMO_MESSAGES)).toBeGreaterThanOrEqual(FULL_DEMO_MESSAGES)
  })

  it('what earlier visits spent still counts, once', () => {
    expect(leftAfter(3, 12)).toBe(ALL - 15)
  })

  it('and what another tab spends meanwhile counts too', () => {
    // This conversation: 3 answers, nothing before it. Another tab has since spent up to 20.
    expect(spentElsewhere(0, 20, 3)).toBe(17)
    expect(spentElsewhere(0, 3, 3)).toBe(0)
    expect(spentElsewhere(12, 15, 3)).toBe(12)
    // Remembered spend put back (the hour is up) is never less than nothing.
    expect(spentElsewhere(0, 0, 4)).toBe(0)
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
    noteSpent(ALL)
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
    // Nothing is noted as spent, and nothing remembered is read, unless it counts.
    expect(hook).toMatch(/const counts = on && spends/)
    expect(hook).toMatch(/if \(!counts \|\| sentHere === 0\) return\s+noteSpent\(/)
    expect(hook).toMatch(/counts \? spentDemos\(now\) : NOTHING_SPENT/)
  })
})
