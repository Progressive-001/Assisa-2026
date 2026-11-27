// Asking for "Read it to me": the spoken and typed requests her rules know (assistant/readItAsk.ts),
// the speaker control on the read-back card (ui/molecules/ReadItToMe.tsx), and her first "on the
// screen" line offering it (voice/tts/oneVoice.ts). Rules and markup only; nothing is played or sent.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { asksToHear, asksToStop } from '../../src/features/assistant/readItAsk'
import ReadItToMe from '../../src/ui/molecules/ReadItToMe'
import { oneVoiceSpeech } from '../../src/features/voice/tts/oneVoice'
import { isApprovedLine } from '../../src/features/privacy/approvedLines'
import { speakable } from '../../src/features/voice/speakable'
import { linesFor } from '../../src/features/language/lines'
import { WORKFLOW } from '../../src/data/workflow'
import { phraseList } from '../../src/features/voice/phrases'

describe('the spoken request', () => {
  it('“read it”, “read it to me”, “read am for me” and close variants', () => {
    for (const said of [
      'read it',
      'Read it to me.',
      'read am for me',
      'Read am',
      'Abeg read am for me',
      'Please read it to me',
      'Can you read it out for me, please?',
      'Could you read it out loud',
      'Assisa, read it to me',
      'read them to me',
      'read my details',
      'Read it again',
      "Read 'em for me",
      'read for me',
      'I can’t read',
      'I cannot read it',
      'I no fit read',
      'I no sabi read am',
      'I don’t know how to read',
      'I want to hear it',
      'Make I hear am',
      'read am make I hear',
    ])
      expect(asksToHear(said), said).toBe(true)
  })

  it('an answer that only mentions reading is an answer, not a request', () => {
    for (const said of ['I read it on the receipt', 'FT2345678', 'My name is Reading', 'yes', 'read it is correct', 'I can read', 'The reference is RF678910', 'Can you read the reference on my receipt from the alert I got yesterday?', 'already read it'])
      expect(asksToHear(said), said).toBe(false)
  })

  it('“stop” while she reads', () => {
    for (const said of ['stop', 'Stop it', 'Okay stop', 'please stop reading', 'that’s enough', 'stop am', 'e don do', 'thank you']) expect(asksToStop(said), said).toBe(true)
    for (const said of ['yes', 'no, the amount is wrong', 'stop the transfer']) expect(asksToStop(said), said).toBe(false)
  })
})

describe('the speaker control', () => {
  const html = (reading: boolean, lang?: 'en' | 'pcm') => renderToStaticMarkup(createElement(ReadItToMe, { reading, onToggle: () => {}, lang }))

  it('is a real button, named for screen readers, with its name as its tooltip', () => {
    const idle = html(false)
    expect(idle).toMatch(/^<div class="read-it"><button type="button"/)
    expect(idle).toContain('aria-label="Read it to me"')
    expect(idle).toContain('aria-pressed="false"')
    expect(idle).toContain('data-tip="Read it to me"')
    // An icon only: no words beside it, and the picture hidden from screen readers.
    expect(idle.replace(/<[^>]+>/g, '')).toBe('')
    expect(idle).toMatch(/<svg[^>]*aria-hidden="true"/)
  })

  it('while she reads: pressed, a stop square, its tooltip says it stops her; the name stays the same', () => {
    const on = html(true)
    expect(on).toContain('aria-pressed="true"')
    expect(on).toContain('aria-label="Read it to me"')
    expect(on).toContain('data-tip="Stop reading"')
    expect(on).toContain('read-it-ring')
    expect(on).toContain('<rect')
  })

  it('in Pidgin', () => {
    expect(html(false, 'pcm')).toContain('aria-label="Read am for me"')
    expect(html(true, 'pcm')).toContain('data-tip="Stop am"')
  })

  it('is finger-sized, centred, focusable (a button, no tabindex taken away), and its tooltip shows on keyboard focus', () => {
    const css = readFileSync(join(__dirname, '..', '..', 'src', 'styles', 'request', 'conversation.css'), 'utf8')
    const rule = (selector: string) => css.match(new RegExp(`\\n${selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')} \\{([^}]*)\\}`))?.[1] ?? ''
    expect(rule('.read-it')).toMatch(/justify-content: center/)
    expect(Number(rule('.read-it-btn').match(/width: (\d+)px/)?.[1])).toBeGreaterThanOrEqual(48)
    expect(Number(rule('.read-it-btn').match(/height: (\d+)px/)?.[1])).toBeGreaterThanOrEqual(48)
    expect(css).toMatch(/\.read-it-btn:focus-visible::after/)
    expect(html(false)).not.toContain('tabindex')
  })
})

describe('her first “on the screen” line of a visit offers it, once', () => {
  const NAME = 'Oyerinde Emmanuel Oluwatosin'
  const message = (L: ReturnType<typeof linesFor>) => speakable(L.notedField({ opener: 'Thank you.', label: 'phone number', shown: 'ending in 5004' }))

  it('with her pieces on the tablet: “just say read it to me”; without them: ask a member of staff', () => {
    for (const language of ['en', 'pcm'] as const) {
      const L = linesFor(language)
      const offered = oneVoiceSpeech(message(L), { forms: [WORKFLOW], names: [NAME], language, firstOfVisit: true, readAloud: true }).text
      expect(offered).toContain(L.readItOffer)
      expect(offered).not.toContain(L.staffReadsDetails)
      expect(isApprovedLine(offered, [WORKFLOW]), offered).toBe(true)
      expect(oneVoiceSpeech(message(L), { forms: [WORKFLOW], names: [NAME], language, firstOfVisit: true }).text).toContain(L.staffReadsDetails)
      // Not again later in the visit.
      expect(oneVoiceSpeech(message(L), { forms: [WORKFLOW], names: [NAME], language, firstOfVisit: false, readAloud: true }).text).not.toContain(L.readItOffer)
    }
    expect(linesFor('en').readItOffer).toMatch(/read it to me/)
    expect(linesFor('pcm').readItOffer).toMatch(/read am for me/)
  })

  it('is a fixed line, recorded first, in both languages, and never says “AI”', () => {
    for (const language of ['en', 'pcm'] as const) {
      const L = linesFor(language)
      expect(phraseList().find((p) => p.language === language && p.text === L.readItOffer)?.frequent).toBe(true)
      for (const words of [L.readItOffer, L.readItToMe, L.readItStop, ...Object.values(L.pieces)]) expect(words).not.toMatch(/\bAI\b/)
    }
  })
})
