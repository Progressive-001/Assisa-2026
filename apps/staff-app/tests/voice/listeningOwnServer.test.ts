// The form screen in Bank Privacy Mode gets the listening model from this app's own server only (never
// Hugging Face or any other address). All fetches here are stand-ins: nothing is downloaded.
import { createHash } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { cleanTranscript } from '../../src/features/voice/stt/onDevice'
import { HF_MODEL, NOT_AVAILABLE, OWN_MODEL, RUN, pinnedFile, sourcesFor, type PinnedFile } from '../../src/features/voice/stt/listeningModel'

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
    expect(RUN).toEqual({ task: 'automatic-speech-recognition', dtype: 'q8', gpuDtype: 'fp32', chunkLengthS: 30 })
  })

  it('takes sound effects out of what was heard', () => {
    expect(cleanTranscript(' [BLANK_AUDIO] (music) seven   june ')).toBe('seven june')
  })
})
