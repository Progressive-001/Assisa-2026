// The kiosk's top bar, and the menu that holds everything else.
//
// The bar used to carry a language chip, a sound button, the three dots, "Start over" and "Exit" —
// five outlined controls in a row, which at arm's length on a tablet read as a control panel. It is
// now two facts (what this is, how many demos are left) and one place to go: the three dots. This
// test is here so the row cannot quietly grow back.
//
// The menu is the customer's: the sound, the language, help from a staff member, and starting over.
// It used to open the staff's voice settings too (which voice service speaks, which one listens, how
// she understands, with prices and set-up instructions), and what a customer chose there stayed for
// everyone after them (audit, 25 Nov 2026). Those settings are the staff console's alone.
import { readFileSync } from 'node:fs'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import KioskMenu, { Panel } from '../../src/ui/molecules/KioskMenu'
import { linesFor } from '../../src/features/language/lines'
import { EN } from '../../src/features/language/lines/en'
import { PCM } from '../../src/features/language/lines/pcm'

const menu = (props: Partial<Parameters<typeof KioskMenu>[0]> = {}) =>
  renderToStaticMarkup(createElement(KioskMenu, { lang: 'en' as const, sound: true, sure: false, ...props }))

const panel = (props: Partial<Parameters<typeof Panel>[0]> = {}) =>
  renderToStaticMarkup(
    createElement(Panel, {
      lang: 'en' as const,
      sound: true,
      sure: false,
      onClose: () => {},
      ...props,
    }),
  )

/** Everything the menu can show at once. */
const full = (lang: 'en' | 'pcm' = 'en') => panel({ lang, onLang: () => {}, onHelp: () => {}, onStartOver: () => {} })

describe('the kiosk menu', () => {
  it('is one button on the bar, closed until it is opened', () => {
    const html = menu()
    // Nothing but the trigger: the panel is drawn only once it is asked for.
    expect(html.match(/<button/g)?.length).toBe(1)
    expect(html).toContain('aria-haspopup="true"')
    expect(html).toContain('aria-expanded="false"')
    expect(html).not.toContain('kb-menu"')
  })

  it('is named for what it is, and says what is in it', () => {
    const T = linesFor('en')
    expect(menu()).toContain(`aria-label="${T.kioskMenuBar}"`)
    expect(T.kioskMenuBarTip).toMatch(/language/i)
    // What it says is in it, is in it: no voice or understanding any more.
    for (const lines of [EN, PCM]) expect(lines.kioskMenuBarTip).not.toMatch(/voice|understand/i)
  })

  it('takes the language only when the kiosk offers it, and shows which one is on', () => {
    const without = panel()
    expect(without).not.toContain('Pidgin')
    const withLang = panel({ onLang: () => {} })
    expect(withLang).toContain('English')
    expect(withLang).toContain('Pidgin')
    expect(withLang).toContain('role="menuitemradio"')
    // Two choices, side by side, with the one on now marked — not a third full-width row.
    expect(withLang).toContain('kb-seg')
    expect(withLang).toContain('is-on')
  })

  it('puts starting over at the foot of the menu, asking twice', () => {
    const once = panel({ onStartOver: () => {} })
    expect(once).toContain(linesFor('en').kioskStartOver)
    expect(once).toContain('kb-set is-start')
    // …and says what it will do before it is tapped, not only after.
    expect(once).toContain(linesFor('en').kioskMenuStartOverHint)
    expect(once).not.toContain('is-sure')
    // The second tap says what it will do, and looks like a question rather than a choice.
    expect(panel({ onStartOver: () => {}, sure: true })).toContain('is-sure')
    expect(panel({ onStartOver: () => {}, sure: true })).toContain(linesFor('en').kioskStartOverSure)
    // And it is not there at all when there is nothing to start over from (the welcome).
    expect(panel()).not.toContain('is-start')
  })

  it('says the sound in Pidgin too, when Pidgin is chosen', () => {
    expect(menu({ lang: 'pcm' })).toContain(linesFor('pcm').kioskMenuBar)
  })
})

describe('the menu is the customer’s, not the staff’s', () => {
  it('holds what a customer needs: the sound, the language, help, and starting over', () => {
    const html = full()
    expect(html).toContain(EN.kioskMenuSound)
    expect(html).toContain(EN.kioskMenuLanguage)
    expect(html).toContain(EN.kioskMenuHelp)
    expect(html).toContain(EN.kioskStartOver)
    // The sound is a switch, the two languages a pair, help and starting over a row each: nothing else.
    expect(html.match(/<button/g)?.length).toBe(5)
    expect(full('pcm')).toContain(PCM.kioskMenuHelp)
  })

  it('offers help only where there is a staff member to get (never in the public demo)', () => {
    expect(panel({ onHelp: () => {} })).toContain(EN.kioskMenuHelp)
    expect(panel()).not.toContain(EN.kioskMenuHelp)
  })

  it('shows nothing of the voice service, the listening, the understanding, their prices or their set-up', () => {
    for (const html of [full(), full('pcm'), panel(), menu()]) {
      expect(html).not.toMatch(/OpenAI|Gemini|Google|Whisper|voice settings|her voice|understand|API|\.env|cent|paid|free tier|provider/i)
      expect(html).not.toContain('kb-set-go')
    }
  })

  it('cannot open the staff’s voice settings: the menu does not know them', () => {
    const source = readFileSync(new URL('../../src/ui/molecules/KioskMenu.tsx', import.meta.url), 'utf8')
    // (`setVoiceSettings`, for the sound, is not the settings panel.)
    expect(source).not.toMatch(/(?<![a-z])VoiceSettings\b/)
    expect(source).not.toMatch(/organisms\/VoiceSettings|useVoice\(|provider|understand/i)
    // The one setting it changes is the sound, which each new customer gets back on (KioskScreen).
    expect(source.match(/setVoiceSettings\(\{[^}]*\}\)/g)).toEqual(['setVoiceSettings({ sound: !sound })'])
    const kiosk = readFileSync(new URL('../../src/ui/screens/KioskScreen.tsx', import.meta.url), 'utf8')
    expect(kiosk).toContain('setVoiceSettings({ sound: true })')
  })

  it('the lines for those settings are gone from both languages, so nothing can show them again', () => {
    for (const lines of [EN, PCM] as Record<string, unknown>[]) {
      for (const key of ['kioskMenu', 'kioskMenuTip', 'kioskMenuVoice', 'kioskMenuUnderstand', 'kioskMenuChange', 'kioskMenuSmart', 'kioskMenuRules']) expect(lines[key], key).toBeUndefined()
    }
  })
})
