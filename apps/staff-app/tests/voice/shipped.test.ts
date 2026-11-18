// Recordings that ship with the app: the welcome never changes, so it is played from its file and
// never asked of the voice service. Runs in Node; the files are stand-ins and nothing is called.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { everyWelcomeLine, PARTS_OF_DAY, welcomeSaid } from '../../src/features/kiosk/welcomeSaid'
import { linesFor } from '../../src/features/language/lines'
import { encodeFloat } from '../../src/features/voice/codecs'
import { clipId, LANGUAGE_VOICE, VOICE_VERSION, voiceVersion } from '../../src/features/voice/tts/clipId'
import { forgetShipped, isShipped, shippedClip, shippedIds } from '../../src/features/voice/tts/shipped'
import { fixedLine } from '../../server/voiceProxy.ts'

/** What the app's own files answer with, by address; anything else is "not found" as the hosting
 *  gives it: the app's page. */
function files(served: Record<string, { body: BodyInit; type: string }>) {
  const asked: string[] = []
  vi.stubGlobal('fetch', async (url: string) => {
    asked.push(url)
    const file = served[url]
    return file ? new Response(file.body, { headers: { 'Content-Type': file.type } }) : new Response('<!doctype html><title>Assisa</title>', { headers: { 'Content-Type': 'text/html' } })
  })
  return asked
}
const list = (ids: string[], version = VOICE_VERSION) => ({ body: JSON.stringify({ version, ids }), type: 'application/json' })
/** Half a second of a tone, as the voice service sends it (16-bit, 24 kHz). */
const tone = () => {
  const samples = new Float32Array(12000)
  for (let i = 0; i < samples.length; i++) samples[i] = Math.sin(i / 8) * 0.4
  return samples
}
const sound = (codec: 'pcm' | 'adpcm') => ({ body: encodeFloat(tone(), codec) as BodyInit, type: 'application/octet-stream' })

beforeEach(() => forgetShipped())
afterEach(() => vi.unstubAllGlobals())

describe('a line’s id', () => {
  it('is the same every time, and different for another voice, delivery, language or wording', () => {
    const id = clipId('openai', 'marin', 'warm', '', '', 'Need to fill a form?')
    expect(clipId('openai', 'marin', 'warm', '', '', 'Need to fill a form?')).toBe(id)
    expect(id).toMatch(/^[a-z0-9]+$/)
    for (const other of [
      clipId('gemini', 'marin', 'warm', '', '', 'Need to fill a form?'),
      clipId('openai', 'cedar', 'warm', '', '', 'Need to fill a form?'),
      clipId('openai', 'marin', 'calm', '', '', 'Need to fill a form?'),
      clipId('openai', 'marin', 'warm', '', 'pcm', 'Need to fill a form?'),
      clipId('openai', 'marin', 'warm', '', '', 'You wan fill form?'),
    ])
      expect(other).not.toBe(id)
  })

  it('keeps the ids English lines always had, so audio saved on a device earlier still plays', () => {
    // The id as it was made before recordings shipped: "provider|voice|style|pronounce|text", hashed
    // (FNV-1a, then the length), with nothing added for English.
    const before = (s: string) => {
      let h = 0x811c9dc5
      for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193)
      return (h >>> 0).toString(36) + s.length.toString(36)
    }
    expect(clipId('openai', 'marin', 'warm and clear', '', '', 'Need to fill a form?')).toBe(before('openai|marin|warm and clear||Need to fill a form?'))
    // Pidgin lines carry their language, and the version of Pidgin's own delivery: when only that
    // changes, only the Pidgin ids change (so old Pidgin audio is never played), never the English ones.
    expect(clipId('openai', 'marin', 'warm and clear', '', 'pcm', 'You wan fill form?')).toBe(before(`openai|marin|warm and clear||pcm|${LANGUAGE_VOICE.pcm}|You wan fill form?`))
    expect(clipId('openai', 'marin', 'warm and clear', '', 'pcm', 'You wan fill form?')).not.toBe(before('openai|marin|warm and clear||pcm|You wan fill form?'))
  })

  it('asks for a Pidgin line under its own version, so the CDN never gives back old Pidgin audio', () => {
    expect(voiceVersion('')).toBe(VOICE_VERSION)
    expect(voiceVersion('pcm')).toBe(`${VOICE_VERSION}.${LANGUAGE_VOICE.pcm}`)
  })
})

describe('the welcome’s lines', () => {
  it('are her hello, what she is for, and that this is a demo, in the language asked for', () => {
    const EN = linesFor('en')
    expect(welcomeSaid('en', 'morning')).toEqual([`${EN.kioskGood({ partOfDay: 'morning' })} ${EN.kioskIAm}`, EN.kioskWelcome, EN.demoWelcomeSaid])
    expect(welcomeSaid('pcm', 'evening')[0]).toBe(`${linesFor('pcm').kioskGood({ partOfDay: 'evening' })} ${linesFor('pcm').kioskIAm}`)
  })

  it('are ten in all: a hello for each time of day and two lines that don’t change, in English and Pidgin', () => {
    const lines = everyWelcomeLine()
    expect(lines).toHaveLength(10)
    expect(lines.filter((l) => l.language === 'en')).toHaveLength(5)
    expect(lines.filter((l) => l.language === 'pcm')).toHaveLength(5)
    // Everything she can say on the welcome is among them, whatever the time.
    for (const language of ['en', 'pcm'] as const) for (const part of PARTS_OF_DAY) for (const text of welcomeSaid(language, part)) expect(lines).toContainEqual({ text, language })
  })

  it('hold nothing personal and nothing that changes: no number, no name to pronounce', () => {
    for (const { text } of everyWelcomeLine()) expect(fixedLine(text, '')).toBe(true)
  })
})

describe('recordings that ship with the app', () => {
  it('are found from the list, for this version of the voice', async () => {
    files({ '/voice/index.json': list(['abc', 'def']) })
    expect([...(await shippedIds())]).toEqual(['abc', 'def'])
    expect(await isShipped('abc')).toBe(true)
    expect(await isShipped('xyz')).toBe(false)
  })

  it('are read once, however many lines ask', async () => {
    const asked = files({ '/voice/index.json': list(['abc']) })
    await Promise.all([isShipped('abc'), isShipped('def'), shippedIds()])
    expect(asked).toEqual(['/voice/index.json'])
  })

  it('are ignored when they were made for an older voice', async () => {
    files({ '/voice/index.json': list(['abc'], 'assisa-voice-v4') })
    expect(await isShipped('abc')).toBe(false)
  })

  it('are none when there is no list (the hosting answers with the app’s page), or it can’t be read', async () => {
    files({})
    expect((await shippedIds()).size).toBe(0)
    forgetShipped()
    vi.stubGlobal('fetch', async () => {
      throw new Error('offline')
    })
    expect((await shippedIds()).size).toBe(0)
  })

  it('give a recorded line’s sound from its file, and never ask for a line that isn’t recorded', async () => {
    const asked = files({ '/voice/index.json': list(['abc']), '/voice/abc.pcm': sound('pcm') })
    const samples = await shippedClip('abc', 'pcm')
    expect(samples).toHaveLength(12000)
    expect(Math.abs(samples![100] - Math.sin(100 / 8) * 0.4)).toBeLessThan(0.001)
    // Not recorded: no file is asked for (the voice service says it, as before).
    expect(await shippedClip('other', 'pcm')).toBeNull()
    expect(asked).toEqual(['/voice/index.json', '/voice/abc.pcm'])
  })

  it('use the smaller file only on the slowest connections', async () => {
    const asked = files({ '/voice/index.json': list(['abc']), '/voice/abc.pcm': sound('pcm'), '/voice/abc.adpcm': sound('adpcm') })
    expect(await shippedClip('abc', 'mulaw')).toHaveLength(12000)
    const small = await shippedClip('abc', 'adpcm')
    expect(small!.length).toBeGreaterThan(11000)
    expect(asked.slice(1)).toEqual(['/voice/abc.pcm', '/voice/abc.adpcm'])
  })

  it('give nothing when a listed file is missing (the app’s page comes back), so the line is still said', async () => {
    files({ '/voice/index.json': list(['abc']) })
    expect(await shippedClip('abc', 'pcm')).toBeNull()
  })
})
