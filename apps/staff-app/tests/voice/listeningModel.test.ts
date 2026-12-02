// Where on-device listening gets its model (features/voice/stt/listeningModel.ts): our own server
// first, else Hugging Face once, every file checked against its pin; nothing usable and listening
// stays off. All fetches here are stand-ins: nothing is downloaded.
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { cacheKeyFor, HF_MODEL, NOT_AVAILABLE, OWN_MODEL, PINNED, REVISION, pinnedFile, pinnedFileOf, pinnedReader, sourcesFor, type Deps, type PinnedFile } from '../../src/features/voice/stt/listeningModel'
import { LISTENING_POLICY, LISTENING_WORKER, MODEL_HOSTS } from '../../scripts/listening-policy.mjs'

const sha256 = async (b: Uint8Array) => createHash('sha256').update(b).digest('hex')
/** A small made-up file, pinned as if it were one of the model's. */
const bytes = new TextEncoder().encode('{"made":"up"}')
const pin: PinnedFile = { path: 'config.json', size: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex') }

function server(files: Record<string, Uint8Array | 'html' | 'down'>) {
  const asked: string[] = []
  const fetch = async (url: string) => {
    asked.push(url)
    const f = files[url]
    if (f === 'down' || f === undefined) {
      if (f === 'down') throw new TypeError('offline')
      return new Response('not found', { status: 404 })
    }
    if (f === 'html') return new Response('<!doctype html>', { headers: { 'Content-Type': 'text/html' } })
    return new Response(f as Uint8Array<ArrayBuffer>)
  }
  return { fetch, asked }
}

function memoryCache() {
  const kept = new Map<string, Uint8Array>()
  return {
    kept,
    match: async (key: string) => (kept.has(key) ? new Response(kept.get(key) as Uint8Array<ArrayBuffer>) : undefined),
    put: async (key: string, res: Response) => void kept.set(key, new Uint8Array(await res.arrayBuffer())),
  }
}

describe('the listening model: where it comes from', () => {
  it('looks on our own server first, then Hugging Face at the pinned revision', () => {
    expect(sourcesFor('config.json')).toEqual([`${OWN_MODEL}config.json`, `${HF_MODEL}config.json`])
    expect(HF_MODEL).toMatch(/^https:\/\/huggingface\.co\/Xenova\/whisper-base\.en\/resolve\/[^/]+\/$/)
  })

  it('pins the model to one exact commit, and every remote address and the tablet copy name it', () => {
    expect(REVISION).toMatch(/^[0-9a-f]{40}$/)
    expect(HF_MODEL).toBe(`https://huggingface.co/Xenova/whisper-base.en/resolve/${REVISION}/`)
    for (const p of PINNED) {
      expect(sourcesFor(p.path, false, true)).toEqual([`${HF_MODEL}${p.path}`])
      expect(sourcesFor(p.path)[1]).toBe(`${HF_MODEL}${p.path}`)
      expect(cacheKeyFor(p)).toContain(`/resolve/${REVISION}/`)
    }
    // The fetch script reads the same file.
    expect(readFileSync(new URL('../../scripts/fetch-listening-model.mjs', import.meta.url), 'utf8')).toContain('encodeURIComponent(PINS.revision)')
  })

  it('pins every file the model needs, with its size and SHA-256', () => {
    expect(PINNED.map((p) => p.path)).toEqual(expect.arrayContaining(['config.json', 'tokenizer.json', 'preprocessor_config.json', 'onnx/encoder_model_quantized.onnx', 'onnx/decoder_model_merged_quantized.onnx']))
    for (const p of PINNED) {
      expect(p.size).toBeGreaterThan(0)
      expect(p.sha256).toMatch(/^[0-9a-f]{64}$/)
    }
  })

  it('knows which pinned file the library is asking for, by path or address', () => {
    expect(pinnedFileOf('/models/Xenova/whisper-base.en/config.json')?.path).toBe('config.json')
    expect(pinnedFileOf('https://huggingface.co/Xenova/whisper-base.en/resolve/95bf40a508535962c6483ead40270b2e32267508/onnx/encoder_model_quantized.onnx')?.path).toBe('onnx/encoder_model_quantized.onnx')
    expect(pinnedFileOf('/models/Xenova/whisper-base.en/onnx/encoder_model.onnx')).toBeUndefined()
    expect(pinnedFileOf('/models/Other/model/config.json')).toBeUndefined()
  })

  it('uses our own server when it has the file, and asks nobody else', async () => {
    const s = server({ [`${OWN_MODEL}config.json`]: bytes })
    const cache = memoryCache()
    expect(await pinnedFile(pin, { fetch: s.fetch, sha256, cache })).toEqual(bytes)
    expect(s.asked).toEqual([`${OWN_MODEL}config.json`])
    expect(cache.kept.has(cacheKeyFor(pin))).toBe(true)
  })

  it('without it on our server (a build straight from GitHub), fetches it from Hugging Face once and keeps it', async () => {
    const s = server({ [`${OWN_MODEL}config.json`]: 'html', [`${HF_MODEL}config.json`]: bytes })
    const cache = memoryCache()
    const deps: Deps = { fetch: s.fetch, sha256, cache }
    expect(await pinnedFile(pin, deps)).toEqual(bytes)
    expect(s.asked).toEqual([`${OWN_MODEL}config.json`, `${HF_MODEL}config.json`])
    // The next visit: the tablet's copy, no fetch at all.
    s.asked.length = 0
    expect(await pinnedFile(pin, deps)).toEqual(bytes)
    expect(s.asked).toEqual([])
  })

  it('never uses a file that is not the pinned one, from anywhere', async () => {
    const changed = new TextEncoder().encode('{"made":"UP"}')
    const s = server({ [`${OWN_MODEL}config.json`]: changed, [`${HF_MODEL}config.json`]: changed })
    const cache = memoryCache()
    cache.kept.set(cacheKeyFor(pin), changed)
    await expect(pinnedFile(pin, { fetch: s.fetch, sha256, cache })).rejects.toThrow(NOT_AVAILABLE)
  })

  it('fails closed when nothing can be had (offline on the first visit): listening stays off', async () => {
    const s = server({ [`${OWN_MODEL}config.json`]: 'down', [`${HF_MODEL}config.json`]: 'down' })
    await expect(pinnedFile(pin, { fetch: s.fetch, sha256 })).rejects.toThrow(NOT_AVAILABLE)
    const reader = pinnedReader({ fetch: s.fetch, sha256 })
    await expect(reader.preload()).rejects.toThrow(NOT_AVAILABLE)
  })

  it('the requests carry nothing but the file name: no audio, no words', async () => {
    const s = server({})
    await pinnedFile(pin, { fetch: s.fetch, sha256 }).catch(() => undefined)
    for (const url of s.asked) expect(url).toMatch(/^(\/models\/|https:\/\/huggingface\.co\/)Xenova\/whisper-base\.en\/(resolve\/[^/]+\/)?config\.json$/)
  })
})

describe('what the listening thread may reach (deployed build)', () => {
  it('this app and Hugging Face only', () => {
    expect(MODEL_HOSTS.every((h) => /^https:\/\/(\*\.)?(huggingface\.co|hf\.co)$/.test(h))).toBe(true)
    expect(LISTENING_POLICY).toContain("default-src 'none'")
    const connect = LISTENING_POLICY.split('; ').find((d) => d.startsWith('connect-src'))!
    expect(connect.split(' ').slice(1)).toEqual(["'self'", ...MODEL_HOSTS])
    expect(LISTENING_POLICY).not.toMatch(/jsdelivr|unpkg|openai|google/i)
    expect(new RegExp(LISTENING_WORKER).test('/assets/whisper.worker-AVsWuQml.js')).toBe(true)
    expect(new RegExp(LISTENING_WORKER).test('/assets/index-0FP7QOl4.js')).toBe(false)
  })
})
