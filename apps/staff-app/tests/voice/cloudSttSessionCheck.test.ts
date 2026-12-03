// A 503 from /api/stt means "OpenAI listening isn't set up" (a long rest), except the one the server sends
// when it can't check the staff sign-in just now: that is a plain temporary error (retry, no rest, no
// "not set up"). Nothing is sent anywhere: fetch is replaced.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ListeningUnavailable, transcribeCloud } from '../../src/features/voice/stt/cloudStt'

afterEach(() => vi.unstubAllGlobals())
const answer = (status: number, body: unknown) => vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })))
const audio = new Float32Array(1600)

describe('listening and a 503', () => {
  it('the session check not available is a plain temporary error, not "not set up"', async () => {
    answer(503, { error: 'Assisa can’t check your sign-in right now. Please wait a moment.', code: 'session-check-unavailable', status: 503 })
    const error = await transcribeCloud(audio).catch((e: unknown) => e)
    expect(error).toBeInstanceOf(Error)
    expect(error).not.toBeInstanceOf(ListeningUnavailable)
  })

  it('a key that is not set is still "not set up"', async () => {
    answer(503, { error: 'OPENAI_API_KEY is not set in apps/staff-app/.env.local' })
    const error = await transcribeCloud(audio).catch((e: unknown) => e)
    expect(error).toBeInstanceOf(ListeningUnavailable)
    expect((error as ListeningUnavailable).why).toBe('not-set-up')
  })
})
