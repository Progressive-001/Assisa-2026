// "Read it to me", on the tablet (features/voice/readAloud/clips.ts, readOut.ts): her pieces are
// loaded ahead from the app's own files; a reading joins them in memory and plays them, with NO
// network request of any kind; a missing piece means her staff-read line, never another voice.
// The "files" are made-up tones; nothing calls a service.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { forgetPieces, heldPieces, joinSound, loadPieces, PIECE_RATE, readAloudReady, staffLineId, trimmed } from '../../src/features/voice/readAloud/clips'
import { readOut } from '../../src/features/voice/readAloud/readOut'
import { PIECE_KEYS, pieceClipId, type PieceKey } from '../../src/features/voice/readAloud/pieces'
import { forgetShipped } from '../../src/features/voice/tts/shipped'
import { VOICE_VERSION } from '../../src/features/voice/tts/clipId'
import type { Detail } from '../../src/features/voice/readAloud/join'

const VOICE = 'marin'
const TODAY = new Date(2026, 10, 27)

/** A recording as the files hold it (24 kHz, 16-bit): silence, a tone, silence. */
function recording(seconds = 0.3, pad = 0.15): ArrayBuffer {
  const n = Math.round((seconds + 2 * pad) * PIECE_RATE)
  const out = new Int16Array(n)
  const from = Math.round(pad * PIECE_RATE)
  for (let i = from; i < n - from; i++) out[i] = Math.round(Math.sin(i / 8) * 12000)
  return out.buffer
}

/** The app's own files: these pieces recorded (and her staff-read line, unless `staff` is false). */
function serve(language: 'en' | 'pcm', recorded: readonly PieceKey[] = PIECE_KEYS, staff = true) {
  const ids = recorded.map((k) => pieceClipId(k, language, VOICE))
  if (staff) ids.push(staffLineId(language, VOICE))
  const fetch = vi.fn(async (url: string) => {
    if (url === '/voice/index.json') return new Response(JSON.stringify({ version: VOICE_VERSION, ids }), { headers: { 'Content-Type': 'application/json' } })
    const id = url.match(/^\/voice\/(\w+)\.pcm$/)?.[1]
    if (id && ids.includes(id)) return new Response(recording(), { headers: { 'Content-Type': 'application/octet-stream' } })
    return new Response('<html></html>', { status: 404, headers: { 'Content-Type': 'text/html' } })
  })
  vi.stubGlobal('fetch', fetch)
  return fetch
}

/** Every way a page could reach the network, watched (none may be used while she reads). */
function watchNetwork() {
  const fetch = vi.fn(() => Promise.reject(new Error('no network while reading')))
  const beacon = vi.fn(() => false)
  const xhr = vi.fn()
  const socket = vi.fn()
  vi.stubGlobal('fetch', fetch)
  vi.stubGlobal('navigator', { sendBeacon: beacon })
  vi.stubGlobal('XMLHttpRequest', xhr)
  vi.stubGlobal('WebSocket', socket)
  vi.stubGlobal('EventSource', socket)
  return () => [fetch, beacon, xhr, socket].reduce((n, f) => n + f.mock.calls.length, 0)
}

const DETAILS: Detail[] = [
  { kind: 'name', value: 'Oyerinde Emmanuel' },
  { kind: 'phone', value: '09020445004' },
  { kind: 'email', value: 'emmanuel.tosin@gmail.com', shown: 'emmanuel.t••••@gmail.com' },
  { kind: 'address', value: '12 Allen Avenue, Ikeja' },
  { kind: 'amount', value: '250500' },
  { kind: 'date', value: '2026-11-25' },
]

beforeEach(() => {
  forgetShipped()
  forgetPieces()
})
afterEach(() => {
  vi.unstubAllGlobals()
})

describe('her pieces, loaded ahead', () => {
  it('only the recorded ones are asked for, from the app’s own files; the set is ready when whole', async () => {
    const fetch = serve('en')
    expect(readAloudReady('en', VOICE)).toBe(false)
    await loadPieces('en', VOICE)
    expect(readAloudReady('en', VOICE)).toBe(true)
    expect(readAloudReady('pcm', VOICE)).toBe(false)
    const urls = fetch.mock.calls.map(([u]) => u)
    expect(urls.every((u) => u === '/voice/index.json' || /^\/voice\/\w+\.pcm$/.test(u))).toBe(true)
    expect(urls).toHaveLength(1 + PIECE_KEYS.length + 1)
    // Loading again asks nothing more.
    await loadPieces('en', VOICE)
    expect(fetch.mock.calls).toHaveLength(urls.length)
  })

  it('a set with a piece missing is not offered', async () => {
    serve('pcm', PIECE_KEYS.filter((k) => k !== 'n7'))
    await loadPieces('pcm', VOICE)
    expect(readAloudReady('pcm', VOICE)).toBe(false)
  })
})

describe('joining, in memory', () => {
  it('takes the silence off each clip’s ends and puts her gaps between them', () => {
    const clip = Float32Array.from(new Int16Array(recording(0.3, 0.15)), (v) => v / 32768)
    const cut = trimmed(clip)
    expect(cut.length).toBeLessThan(clip.length * 0.7)
    expect(cut.length).toBeGreaterThan(0.3 * PIECE_RATE)
    expect(Math.abs(cut[0])).toBeLessThan(0.01)
    const sounds = new Map<PieceKey, Float32Array>([
      ['n5', cut],
      ['double', cut],
    ])
    const joined = joinSound(
      [
        { piece: 'n5', gap: 0 },
        { piece: 'double', gap: 0.5 },
      ],
      sounds,
    )
    expect(joined.sound!.length).toBe(cut.length * 2 + 0.5 * PIECE_RATE)
    expect(joinSound([{ piece: 'n6', gap: 0 }], sounds)).toEqual({ missing: ['n6'] })
  })
})

describe('a reading makes no network request', () => {
  it('in English and in Pidgin: the whole read-back is joined and played from memory', async () => {
    for (const language of ['en', 'pcm'] as const) {
      forgetShipped()
      serve(language)
      await loadPieces(language, VOICE)
      const reached = watchNetwork()
      const play = vi.fn(async (sound: Float32Array) => sound.length)
      const sayStaffLine = vi.fn(async () => {})
      expect(await readOut(DETAILS, { language, voice: VOICE, ask: true, today: TODAY }, { play, sayStaffLine })).toBe('read')
      expect(play).toHaveBeenCalledOnce()
      // Seconds of her voice: a long read-back, not a short line.
      expect(play.mock.calls[0][0].length / PIECE_RATE).toBeGreaterThan(10)
      expect(sayStaffLine).not.toHaveBeenCalled()
      expect(reached()).toBe(0)
      vi.unstubAllGlobals()
    }
  })
})

describe('a piece missing on the tablet: her staff-read line, never another voice', () => {
  it('a digit not recorded: the staff-read line from its recording, still with no request', async () => {
    serve('en', PIECE_KEYS.filter((k) => k !== 'n4'))
    await loadPieces('en', VOICE)
    expect(heldPieces('en', VOICE).has('n4')).toBe(false)
    const reached = watchNetwork()
    const play = vi.fn(async () => {})
    const sayStaffLine = vi.fn(async () => {})
    expect(await readOut([{ kind: 'phone', value: '09020445004' }], { language: 'en', voice: VOICE, today: TODAY }, { play, sayStaffLine })).toBe('staff')
    // One sound: her staff line (about 0.6 s here), not a reading with a hole in it.
    expect(play).toHaveBeenCalledOnce()
    expect((play.mock.calls[0] as unknown as [Float32Array])[0].length).toBe(recording().byteLength / 2)
    expect(sayStaffLine).not.toHaveBeenCalled()
    expect(reached()).toBe(0)
  })

  it('the staff-read line not recorded either: said by her usual voice (a fixed line, nothing of the customer’s)', async () => {
    serve('en', PIECE_KEYS.filter((k) => k !== 'n4'), false)
    await loadPieces('en', VOICE)
    const play = vi.fn(async () => {})
    const sayStaffLine = vi.fn(async () => {})
    expect(await readOut([{ kind: 'phone', value: '09020445004' }], { language: 'en', voice: VOICE }, { play, sayStaffLine })).toBe('staff')
    expect(play).not.toHaveBeenCalled()
    expect(sayStaffLine).toHaveBeenCalledOnce()
  })

  it('a letter no piece says, nothing loaded, or another voice: the staff-read line', async () => {
    serve('en')
    await loadPieces('en', VOICE)
    const run = async (details: Detail[], voice: string | undefined, language: 'en' | 'pcm' = 'en') => {
      const play = vi.fn(async () => {})
      const sayStaffLine = vi.fn(async () => {})
      const result = await readOut(details, { language, voice }, { play, sayStaffLine })
      return { result, played: play.mock.calls.length, staff: sayStaffLine.mock.calls.length }
    }
    expect(await run([{ kind: 'name', value: 'Søren Ade' }], VOICE)).toEqual({ result: 'staff', played: 1, staff: 0 })
    expect(await run([{ kind: 'phone', value: '09020445004' }], VOICE, 'pcm')).toEqual({ result: 'staff', played: 0, staff: 1 })
    expect(await run([{ kind: 'phone', value: '09020445004' }], 'cedar')).toEqual({ result: 'staff', played: 0, staff: 1 })
    expect(await run([{ kind: 'phone', value: '09020445004' }], undefined)).toEqual({ result: 'staff', played: 0, staff: 1 })
  })
})
