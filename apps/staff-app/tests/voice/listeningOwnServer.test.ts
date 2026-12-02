// The form screen in Bank Privacy Mode gets the listening model from this app's own server only (never
// Hugging Face or any other address). All fetches here are stand-ins: nothing is downloaded.
import { createHash } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { cleanTranscript } from '../../src/features/voice/stt/onDevice'
import { HF_MODEL, NOT_AVAILABLE, OWN_MODEL, RUN, backendsFor, ownOnlyLatch, pinnedFile, sourcesFor, type PinnedFile } from '../../src/features/voice/stt/listeningModel'

const sha256 = async (b: Uint8Array) => createHash('sha256').update(b).digest('hex')
const bytes = new TextEncoder().encode('{"made":"up"}')
const pin: PinnedFile = { path: 'config.json', size: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex') }

describe('own server only', () => {
  it('names our own server and nothing else', () => {
    expect(sourcesFor('config.json', true)).toEqual([`${OWN_MODEL}config.json`])
    // The default is what it was: Hugging Face as the second place.
    expect(sourcesFor('config.json')).toEqual([`${OWN_MODEL}config.json`, `${HF_MODEL}config.json`])
  })

  it('does not ask Hugging Face when our server has not got the file: listening stays off', async () => {
    const asked: string[] = []
    const fetch = async (url: string) => {
      asked.push(url)
      return url.startsWith('https://') ? new Response(bytes as Uint8Array<ArrayBuffer>) : new Response('not found', { status: 404 })
    }
    await expect(pinnedFile(pin, { fetch, sha256, ownOnly: true })).rejects.toThrow(NOT_AVAILABLE)
    expect(asked).toEqual([`${OWN_MODEL}config.json`])
    // Without the flag the same server would have been tried, and found.
    asked.length = 0
    expect(await pinnedFile(pin, { fetch, sha256 })).toEqual(bytes)
    expect(asked).toEqual([`${OWN_MODEL}config.json`, `${HF_MODEL}config.json`])
  })

  it('runs the model one way, written in one place for the browser and the measuring script', () => {
    expect(RUN).toEqual({ task: 'automatic-speech-recognition', dtype: 'q8', chunkLengthS: 30 })
  })

  it('takes sound effects out of what was heard', () => {
    expect(cleanTranscript(' [BLANK_AUDIO] (music) seven   june ')).toBe('seven june')
  })
})

describe('own server only is sticky', () => {
  it('once any loader in Bank Privacy Mode has asked for it, it stays on, whatever asks later', () => {
    const latch = ownOnlyLatch()
    expect(latch.on).toBe(false)
    // A loader that did not yet know the mode asks first: nothing changes.
    expect(latch.ask(false)).toBe(false)
    expect(latch.ask()).toBe(false)
    expect(latch.ask(true)).toBe(true)
    // Later loaders cannot turn it off.
    expect(latch.ask(false)).toBe(true)
    expect(latch.ask()).toBe(true)
    expect(latch.on).toBe(true)
  })

  it('a reader whose flag is read at each fetch goes to our own server only from the moment the latch turns on', async () => {
    const latch = ownOnlyLatch()
    const asked: string[] = []
    const fetch = async (url: string) => {
      asked.push(url)
      return new Response('not found', { status: 404 })
    }
    const deps = { fetch, sha256, get ownOnly() { return latch.on } }
    await expect(pinnedFile(pin, deps)).rejects.toThrow(NOT_AVAILABLE)
    expect(asked).toEqual([`${OWN_MODEL}config.json`, `${HF_MODEL}config.json`])
    asked.length = 0
    latch.ask(true)
    await expect(pinnedFile(pin, deps)).rejects.toThrow(NOT_AVAILABLE)
    expect(asked).toEqual([`${OWN_MODEL}config.json`])
  })
})

describe('the speed: the graphics card when there is one, else the processor', () => {
  it('no usable card: the processor only, with the pinned files', () => {
    expect(backendsFor(false)).toEqual([{ device: 'wasm', dtype: 'q8' }])
  })

  it('a usable card: the card first, and the processor if the card cannot run it, both with the measured pinned form', () => {
    expect(backendsFor(true)).toEqual([{ device: 'webgpu', dtype: 'q8' }, { device: 'wasm', dtype: 'q8' }])
  })
})

describe('a file in flight', () => {
  it('does not go on to Hugging Face when our own server answers badly and own-only turns on meanwhile', async () => {
    const latch = ownOnlyLatch()
    const asked: string[] = []
    const fetch = async (url: string) => {
      asked.push(url)
      // Our own server is slow and then has nothing; in the meantime a Bank-mode loader asks for own-only.
      latch.ask(true)
      return new Response('not found', { status: 404 })
    }
    await expect(pinnedFile(pin, { fetch, sha256, get ownOnly() { return latch.on } })).rejects.toThrow(NOT_AVAILABLE)
    expect(asked).toEqual([`${OWN_MODEL}config.json`])
  })
})

describe('the public demo ("on-device if capable") loads from Hugging Face, not from our own server', () => {
  it('names Hugging Face only, at the pinned revision, and never /models/', () => {
    expect(sourcesFor('config.json', false, true)).toEqual([`${HF_MODEL}config.json`])
    expect(HF_MODEL).toMatch(/^https:\/\/huggingface\.co\/Xenova\/whisper-base\.en\/resolve\/[0-9a-f]{40}\/$/)
    expect(sourcesFor('config.json', false, true).some((u) => u.includes('/models/'))).toBe(false)
  })

  it('own server only always wins: the bank never reaches Hugging Face, whatever else is asked', () => {
    expect(sourcesFor('config.json', true, true)).toEqual([`${OWN_MODEL}config.json`])
  })

  it('a file is fetched from Hugging Face first and only, checked against its pin, and our own server is not asked', async () => {
    const asked: string[] = []
    const fetch = async (url: string) => {
      asked.push(url)
      return new Response(bytes as Uint8Array<ArrayBuffer>)
    }
    expect(await pinnedFile(pin, { fetch, sha256, remote: true })).toEqual(bytes)
    expect(asked).toEqual([`${HF_MODEL}config.json`])
  })

  it('a changed file from Hugging Face is refused, and our own server is still not asked', async () => {
    const asked: string[] = []
    const fetch = async (url: string) => {
      asked.push(url)
      return new Response(new TextEncoder().encode('{"other":"file"}'))
    }
    await expect(pinnedFile(pin, { fetch, sha256, remote: true })).rejects.toThrow(NOT_AVAILABLE)
    expect(asked).toEqual([`${HF_MODEL}config.json`])
  })

  it('once own-only is on (the bank), a remote reader asks nobody: the latch is stronger', async () => {
    const latch = ownOnlyLatch()
    latch.ask(true)
    const asked: string[] = []
    const fetch = async (url: string) => {
      asked.push(url)
      return new Response(bytes as Uint8Array<ArrayBuffer>)
    }
    await expect(pinnedFile(pin, { fetch, sha256, remote: true, get ownOnly() { return latch.on } })).rejects.toThrow(NOT_AVAILABLE)
    expect(asked).toEqual([])
  })

  it('without the demo flag the default is what it was: our own server, then Hugging Face', () => {
    expect(sourcesFor('config.json')).toEqual([`${OWN_MODEL}config.json`, `${HF_MODEL}config.json`])
  })
})
