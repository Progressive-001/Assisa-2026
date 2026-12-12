// The form screen's numbers in her recorded voice (features/voice/readAloud/numbers.ts): the last four, or
// the whole of a BVN or NIN in three groups; only the pieces a number needs are fetched, ahead; saying one
// makes no request. The "files" are made-up tones, except in the last test, which checks the real ones.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { detailReading, GAP, wordsOf } from '../../src/features/voice/readAloud/join'
import { forgetNumbers, loadNumbers, NUMBER_PIECES, numbersSound } from '../../src/features/voice/readAloud/numbers'
import { pieceClipId, type PieceKey } from '../../src/features/voice/readAloud/pieces'
import { forgetShipped } from '../../src/features/voice/tts/shipped'
import { VOICE_VERSION } from '../../src/features/voice/tts/clipId'

const BVN = { kind: 'bvn', value: '22481905317' } as const
const tone = () => Int16Array.from({ length: 7200 }, (_, i) => Math.round(Math.sin(i / 8) * 12000)).buffer

function serve(recorded: readonly PieceKey[] = NUMBER_PIECES) {
  const ids = recorded.map((k) => pieceClipId(k, 'en', 'marin'))
  const fetch = vi.fn(async (url: string) =>
    url === '/voice/index.json'
      ? new Response(JSON.stringify({ version: VOICE_VERSION, ids }), { headers: { 'Content-Type': 'application/json' } })
      : new Response(tone(), { headers: { 'Content-Type': 'application/octet-stream' } }),
  )
  vi.stubGlobal('fetch', fetch)
  return fetch
}

beforeEach(() => {
  forgetShipped()
  forgetNumbers()
})
afterEach(() => {
  vi.unstubAllGlobals()
})

describe('what she says', () => {
  it('a BVN or NIN by its last four', () => {
    expect(wordsOf(detailReading(BVN).steps)).toBe('Your BVN ends in five three one seven')
    expect(wordsOf(detailReading({ kind: 'nin', value: '12345670045' }).steps, 'pcm')).toBe('Your NIN end with double zero four five')
  })

  it('the whole of it only when asked, digit by digit in three groups', () => {
    const { steps } = detailReading({ ...BVN, whole: true })
    expect(wordsOf(steps)).toBe('Your BVN is double two four eight one nine zero five three one seven')
    expect(steps.filter((s) => s.gap === GAP.group)).toHaveLength(2)
  })

  it('never a number that is not eleven digits', () => {
    expect(detailReading({ kind: 'bvn', value: '2248190' }).unsayable).toHaveLength(1)
    expect(detailReading({ kind: 'nin', value: '2248190', whole: true }).unsayable).toHaveLength(1)
  })
})

describe('on the tablet', () => {
  it('only the pieces a number needs are fetched, once; then a number makes no request', async () => {
    const fetch = serve()
    await Promise.all([loadNumbers('en'), loadNumbers('en')])
    expect(fetch).toHaveBeenCalledTimes(1 + NUMBER_PIECES.length)
    const quiet = vi.fn()
    vi.stubGlobal('fetch', quiet)
    expect(numbersSound([BVN, { kind: 'phone', value: '08031234567' }], 'en')!.length).toBeGreaterThan(24000)
    expect(quiet).not.toHaveBeenCalled()
  })

  it('a missing piece: nothing of it, not a number with a hole in it', async () => {
    serve(NUMBER_PIECES.filter((k) => k !== 'n3'))
    await loadNumbers('en')
    expect(numbersSound([BVN], 'en')).toBeNull()
    expect(numbersSound([{ kind: 'phone', value: '08012345678' }], 'en')).not.toBeNull()
  })

  it('before anything is loaded, nothing', () => {
    expect(numbersSound([BVN], 'en')).toBeNull()
  })
})

describe('the recordings that ship', () => {
  it('every piece a number needs is there in both languages, and is not silent', () => {
    const at = join(import.meta.dirname, '../../public/voice')
    const ids = new Set<string>(JSON.parse(readFileSync(join(at, 'index.json'), 'utf8')).ids)
    const bad = (['en', 'pcm'] as const).flatMap((language) =>
      NUMBER_PIECES.filter((key) => {
        const id = pieceClipId(key, language, 'marin')
        if (!ids.has(id)) return true
        const clip = readFileSync(join(at, `${id}.pcm`))
        let loudest = 0
        for (let i = 0; i + 1 < clip.length; i += 2) loudest = Math.max(loudest, Math.abs(clip.readInt16LE(i)))
        return loudest < 1500
      }).map((key) => `${language} ${key}`),
    )
    expect(bad).toEqual([])
  })
})
