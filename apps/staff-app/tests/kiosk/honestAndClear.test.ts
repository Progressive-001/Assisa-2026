// Small faults of honesty and clarity on the customer's side (audit, 25 Nov 2026):
// - a two-part address was shown whole behind the "hidden" dots;
// - the kiosk's safety line left out the BVN and the NIN;
// - at the kiosk, where nobody is beside the customer, Assisa offered a staff member "to fill it in";
// - a customer who chose Pidgin was shown English when listening had trouble, and "The demo has ended";
// - the demo's browser tab was named "Assisa Staff (prototype)";
// - labels on the kiosk (the reference, the menu) were set at 11 to 12.5px.
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import type { AssistedRequest, FieldValue } from '../../src/types'
import { fieldDef } from '../../src/data/workflow'
import { respond } from '../../src/features/assistant/agent'
import { present } from '../../src/features/assistant/answers'
import { pointAt } from '../../src/features/assistant/pointAt'
import { saidOnScreen } from '../../src/features/kiosk/reveal'
import { speaking } from '../../src/features/language/lines'
import { EN } from '../../src/features/language/lines/en'
import { PCM } from '../../src/features/language/lines/pcm'
import { applyTurn } from '../../src/features/request/requestOps'
import { troubleSaid } from '../../src/features/voice/trouble'

const read = (path: string) => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8')

describe('a home address behind the dots', () => {
  const address = fieldDef('address')
  const shown = (value: string) => present(address, value).display

  it('two parts: only the town is shown, never the house and street', () => {
    expect(shown('12 Allen Avenue, Ikeja')).toBe('•••, Ikeja')
    expect(shown('12 Allen Avenue, Ikeja')).not.toMatch(/12|Allen/)
  })

  it('three parts or more: the area and the town, as before', () => {
    expect(shown('12 Allen Avenue, Ikeja, Lagos')).toBe('•••, Ikeja, Lagos')
    expect(shown('Flat 3, 12 Allen Avenue, Ikeja, Lagos')).toBe('•••, Ikeja, Lagos')
  })

  it('one part: all of it is hidden', () => {
    expect(shown('12 Allen Avenue Ikeja Lagos')).toBe('•••')
  })

  it('the value itself is never changed, only what the screen shows', () => {
    expect(present(address, '12 Allen Avenue, Ikeja').value).toBe('12 Allen Avenue, Ikeja')
  })

  it('the same in the customer’s own message on the kiosk’s screen', () => {
    const said = saidOnScreen('I live at 12 Allen Avenue, Ikeja', [{ def: address, value: '12 Allen Avenue, Ikeja' }], false)
    expect(said).toBe('I live at •••, Ikeja')
  })
})

describe('the kiosk’s safety line', () => {
  it('names everything the full one does: PIN, password, OTP, BVN and NIN, in both languages', () => {
    for (const lines of [EN, PCM]) {
      for (const secret of ['PIN', 'password', 'OTP', 'BVN', 'NIN']) {
        expect(lines.safety, secret).toContain(secret)
        expect(lines.kioskSafety, secret).toContain(secret)
      }
    }
  })

  it('is still said in a breath', () => {
    expect(EN.kioskSafety.length).toBeLessThanOrEqual(110)
  })
})

describe('at the kiosk nobody is beside the customer', () => {
  const v = (value: string): FieldValue => ({ value, source: 'customer', at: 1 })
  const at = (channel: 'kiosk' | undefined, asking: AssistedRequest['asking'], language?: 'pcm', phase: AssistedRequest['phase'] = 'ask') =>
    ({ phase, values: { customerName: v('Ada Eze') }, asking, chat: [], audit: [], quarantined: 0, version: 1, confirmedVersion: null, identity: { state: 'verified' }, ...(channel ? { channel } : {}), ...(language ? { language } : {}) }) as unknown as AssistedRequest
  /** Everything Assisa says while a question can't be answered, three times over, and after. */
  function stuck(request: AssistedRequest, said: string): string[] {
    let r = request
    const lines: string[] = []
    for (let i = 0; i < 4 && r.phase !== 'readback'; i++) {
      const before = r.chat.length
      r = speaking(r.language, () => applyTurn(r, respond(r, said)))
      lines.push(...r.chat.slice(before).filter((m) => m.from === 'assistant').map((m) => m.text))
    }
    return lines
  }
  /** A staff member beside them, or anyone filling it in for them. */
  const BESIDE = /staff member|fill it in for you|staff fit fill am for you|the staff (?:go|fit) (?!.*desk)/i

  /** Each way a question can go wrong: what was asked, and what the customer says. */
  const TROUBLE: [string, AssistedRequest['asking'], string][] = [
    ['an answer she cannot read, typed', { key: 'address', mode: 'ask' }, 'Enugu'],
    ['an answer she cannot read, with answers to tap', { key: 'channel', mode: 'ask' }, 'the usual place'],
    ['“I don’t know”', { key: 'accountNumber', mode: 'ask' }, 'I don’t know'],
    ['what happened stays unclear', { key: 'complaintType', mode: 'ask' }, 'it is still pending'],
  ]

  it.each(TROUBLE)('%s: no staff member is offered to fill it in (English)', (_name, asking, said) => {
    const lines = stuck(at('kiosk', asking), said)
    expect(lines.length).toBeGreaterThan(0)
    for (const line of lines) expect(line).not.toMatch(BESIDE)
  })

  it.each(TROUBLE)('%s: the same in Pidgin', (_name, asking, said) => {
    const lines = stuck(at('kiosk', asking, 'pcm'), said)
    for (const line of lines) expect(line).not.toMatch(BESIDE)
  })

  it('what she cannot read is left for the staff at the desk, and the form moves on', () => {
    const lines = stuck(at('kiosk', { key: 'address', mode: 'ask' }), 'Enugu')
    expect(lines).toContain(EN.kioskTroubleType)
    expect(lines).toContain(EN.kioskStaffAddsMissing)
    expect(EN.kioskStaffAddsMissing).toMatch(/at the desk/)
    expect(PCM.kioskStaffAddsMissing).toMatch(/for the desk/)
  })

  it('“I don’t know”: the staff at the desk can help find it', () => {
    const turn = respond(at('kiosk', { key: 'accountNumber', mode: 'ask' }), 'I don’t know')
    expect(turn.say.join(' ')).toContain('the staff at the desk can help you find it')
    const pidgin = speaking('pcm', () => respond(at('kiosk', { key: 'accountNumber', mode: 'ask' }, 'pcm'), 'I no know'))
    expect(pidgin.say.join(' ')).toContain('the staff for the desk fit help you find am')
  })

  it('another service: “ask at the desk”, not “the staff member will help you now”', () => {
    const offer = respond(at('kiosk', null, undefined, 'story'), 'I want to open an account')
    expect(offer.say.join(' ')).toContain('the staff at the desk will help you with that')
    expect(offer.say.join(' ')).not.toMatch(/staff member/)
    const no = respond({ ...at('kiosk', null, undefined, 'other') }, 'No, that’s all')
    expect(no.say.join(' ')).toBe(EN.kioskStaffHelpsOther({ to: ', Ada' }))
    expect(no.say.join(' ')).not.toMatch(/staff member/)
  })

  it('what she points at still lights up: the typing box, the answers to tap', () => {
    expect(pointAt(EN.kioskTroubleType, EN)).toEqual(['input'])
    expect(pointAt(EN.kioskTroubleTap, EN)).toEqual(['replies'])
    expect(pointAt(PCM.kioskTroubleTap, PCM)).toEqual(['replies'])
  })

  it('in the console, with the staff member beside the customer, the lines are as they were', () => {
    const lines = stuck(at(undefined, { key: 'address', mode: 'ask' }), 'Enugu')
    expect(lines).toContain(EN.troubleType)
    expect(lines).toContain(EN.staffAddsMissing)
    expect(respond(at(undefined, { key: 'accountNumber', mode: 'ask' }), 'I don’t know').say.join(' ')).toContain('the staff member can help you find it')
  })
})

describe('nothing is left in English for a customer who chose Pidgin', () => {
  /** What the listening code reports, in English (useVoice.ts, stt/browserStt.ts). */
  const TROUBLE = [
    'I couldn’t hear that just now. Tap the microphone to try again, or type your answer.',
    'Sorry, I didn’t catch that. Please try again, or type.',
    'Listening isn’t available on this device. Please type your answer.',
    'Listening is getting ready (42%). Please type for now.',
    'Listening is getting ready. Please type for now, or try the microphone again in a moment.',
    'Something nobody has seen before',
  ]

  it('trouble with listening is said in Pidgin', () => {
    const english = new Set([...TROUBLE, EN.voiceNotCaught, EN.voiceCouldntHear, EN.voiceGettingReady, EN.liveMicOff])
    for (const error of TROUBLE) {
      const said = troubleSaid(error, PCM)
      expect(english.has(said), error).toBe(false)
      expect([PCM.voiceNotCaught, PCM.voiceCouldntHear, PCM.voiceGettingReady, PCM.liveMicOff]).toContain(said)
    }
  })

  it('and in English it says what it said before', () => {
    expect(troubleSaid(TROUBLE[0], EN)).toBe(TROUBLE[0])
    expect(troubleSaid(TROUBLE[1], EN)).toBe(TROUBLE[1])
    expect(troubleSaid(TROUBLE[2], EN)).toBe(EN.liveMicOff)
    expect(troubleSaid(TROUBLE[4], EN)).toBe(TROUBLE[4])
  })

  it('each kind of trouble has its own line', () => {
    expect(troubleSaid(TROUBLE[0], PCM)).toBe(PCM.voiceCouldntHear)
    expect(troubleSaid(TROUBLE[1], PCM)).toBe(PCM.voiceNotCaught)
    expect(troubleSaid(TROUBLE[2], PCM)).toBe(PCM.liveMicOff)
    expect(troubleSaid(TROUBLE[3], PCM)).toBe(PCM.voiceGettingReady)
  })

  it('the conversation shows trouble through those lines, and has no English of its own in the typing box', () => {
    const chat = read('src/ui/organisms/ChatPanel.tsx')
    expect(chat).toContain('troubleSaid(voice.error, T)')
    expect(chat).not.toMatch(/\? T\.voiceNotCaught : voice\.error/)
    expect(chat).not.toContain("'The demo has ended'")
    expect(chat).toContain('T.demoEnded')
    expect(PCM.demoEnded).not.toBe(EN.demoEnded)
    // At the kiosk the box never says "Waiting for the staff member…": nobody is.
    expect(chat).toMatch(/isKiosk\(\) \? T\.liveWaiting : 'Waiting for the staff member…'/)
  })

  it('none of the new lines says “AI”', () => {
    for (const lines of [EN, PCM]) {
      const said = [lines.voiceCouldntHear, lines.voiceGettingReady, lines.demoEnded, lines.kioskTroubleTap, lines.kioskTroubleType, lines.kioskStaffAddsMissing, lines.kioskStaffShortens, lines.kioskStaffWritesIn, lines.kioskStaffHelpsOther({ to: '' }), lines.kioskSafety]
      for (const line of said) expect(line).not.toMatch(/\bAI\b|artificial/i)
    }
  })
})

describe('the browser tab', () => {
  const html = read('index.html')

  it('“Try the demo” is not named for the staff', () => {
    // What is in the file (and what a link preview reads) names nobody's role.
    expect(html).toMatch(/<title>Assisa<\/title>/)
    expect(html.match(/<title>/g)).toHaveLength(1)
    // Before the page draws, each page is named for who is looking at it.
    const title = html.match(/document\.title = b === 'try' \? '([^']+)' : b === 'kiosk' \? '([^']+)' : '([^']+)'/)
    expect(title).not.toBeNull()
    const [, demo, kiosk, staff] = title!
    expect(demo).toMatch(/Assisa/)
    expect(demo).not.toMatch(/staff|prototype|\bAI\b/i)
    expect(kiosk).not.toMatch(/staff|prototype/i)
    expect(staff).toBe('Assisa Staff (prototype)')
  })
})

describe('text on the kiosk is large enough to read', () => {
  const css = read('src/styles/kiosk/kiosk-b.css').replace(/\r\n/g, '\n')
  /** The font size a rule sets, in px. */
  const sizeOf = (selector: string) => {
    const at = css.indexOf(`\n${selector} {\n`)
    expect(at, selector).toBeGreaterThanOrEqual(0)
    const size = css.slice(at, css.indexOf('}', at)).match(/font-size: ([\d.]+)px/)
    expect(size, selector).not.toBeNull()
    return Number(size![1])
  }

  it.each(['.kb-ref-label', '.kb-menu-title', '.kb-menu-k', '.kb-set-body small', '.kb-form-head > span', '.yd-open small', '.yd-hint'])('%s is at least 14px', (selector) => {
    expect(sizeOf(selector)).toBeGreaterThanOrEqual(14)
  })

  it('nothing in the kiosk’s own stylesheet is set at 11 to 12.5px any more', () => {
    const small = [...css.matchAll(/font-size: ([\d.]+)px/g)].map((m) => Number(m[1])).filter((px) => px < 13)
    expect(small).toEqual([])
  })
})
