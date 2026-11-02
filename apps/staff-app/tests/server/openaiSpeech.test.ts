// If OpenAI's speech service refuses the chosen voice, Assisa still speaks (in marin), and says so.
// A fake OpenAI here: no real call, no credit.
import { beforeEach, describe, expect, it } from 'vitest'
import { requestOpenAISpeech, resetRefusedVoices } from '../../server/voiceProxy.ts'

/** A pretend OpenAI that refuses the voices in `refuse`, and records which voices were asked for. */
function fakeOpenAI(refuse: string[], other400 = false) {
  const asked: string[] = []
  const send = (async (_url: string, init: RequestInit) => {
    const { voice } = JSON.parse(String(init.body)) as { voice: string }
    asked.push(voice)
    if (other400) return new Response('{"error":{"message":"input is too long"}}', { status: 400 })
    if (refuse.includes(voice)) return new Response(`{"error":{"message":"Invalid value for 'voice': '${voice}'."}}`, { status: 400 })
    return new Response(new Uint8Array([0, 0, 1, 0]), { status: 200 })
  }) as unknown as typeof fetch
  return { send, asked }
}

describe('OpenAI speech: a refused voice', () => {
  beforeEach(() => resetRefusedVoices())

  it('uses the chosen voice when OpenAI accepts it', async () => {
    const openai = fakeOpenAI([])
    const r = await requestOpenAISpeech('k', 'Hello', 'cedar', '', openai.send)
    expect(r.voice).toBe('cedar')
    expect(r.upstream?.ok).toBe(true)
    expect(openai.asked).toEqual(['cedar'])
  })

  it('says the line in marin when OpenAI refuses the voice (e.g. gleam), and says so', async () => {
    const openai = fakeOpenAI(['gleam'])
    const r = await requestOpenAISpeech('k', 'Hello', 'gleam', '', openai.send)
    expect(r.voice).toBe('marin')
    expect(r.upstream?.ok).toBe(true)
    expect(openai.asked).toEqual(['gleam', 'marin'])
  })

  it('remembers the refusal, so the next line goes straight to marin', async () => {
    const openai = fakeOpenAI(['gleam'])
    await requestOpenAISpeech('k', 'One', 'gleam', '', openai.send)
    await requestOpenAISpeech('k', 'Two', 'gleam', '', openai.send)
    expect(openai.asked).toEqual(['gleam', 'marin', 'marin'])
  })

  it('doesn’t swap voices for other problems (the error is passed on)', async () => {
    const openai = fakeOpenAI([], true)
    const r = await requestOpenAISpeech('k', 'Hello', 'gleam', '', openai.send)
    expect(r.voice).toBe('gleam')
    expect(r.upstream?.status).toBe(400)
    expect(openai.asked).toEqual(['gleam'])
  })
})
