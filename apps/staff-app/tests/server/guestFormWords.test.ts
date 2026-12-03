// What a visitor is told when their own form can't be read — never a developer's line.
// Seen on /try, 24 Nov 2026: the upload box printed
// "Reading forms needs OPENAI_API_KEY in apps/staff-app/.env.local" straight onto the kiosk screen,
// a raw deployment note in the middle of the conversation.
import { describe, expect, it } from 'vitest'
import { handleGuestForm } from '../../server/guestForms.ts'
import { memoryCounters } from '../../server/counters.ts'
import { createServer } from 'node:http'

const pdf = () => ({ name: 'my-form.pdf', type: 'application/pdf', data: Buffer.from(`%PDF-1.4\n1 0 obj << /Type /Page >> endobj\n${'%'.repeat(120)}`, 'latin1').toString('base64') })

/** Run one request through the handler, and give back what it said. */
async function ask(deps: Partial<Parameters<typeof handleGuestForm>[0]>): Promise<{ status: number; body: { error?: string } }> {
  const server = createServer((req, res) =>
    void handleGuestForm({ model: 'test', mock: false, counters: memoryCounters(), dailyLimit: 500, ...deps } as Parameters<typeof handleGuestForm>[0], req, res, '/api/demo/form/read'),
  )
  await new Promise<void>((done) => server.listen(0, done))
  const address = server.address()
  const port = typeof address === 'object' && address ? address.port : 0
  try {
    const res = await fetch(`http://127.0.0.1:${port}/api/demo/form/read`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': '10.9.9.9' },
      body: JSON.stringify({ files: [pdf()] }),
    })
    return { status: res.status, body: (await res.json()) as { error?: string } }
  } finally {
    server.close()
  }
}

describe('a visitor is told about their form in their own words', () => {
  it('never shows the name of an environment variable or a file path', async () => {
    const got = await ask({ key: undefined })
    const said = got.body.error ?? ''
    expect(said).not.toMatch(/OPENAI|API_KEY|\.env|apps\/staff-app|localhost|503/i)
    // A sentence they can act on: the example still works.
    expect(said).toMatch(/example/i)
  })

  it('says so plainly when the reading isn’t switched on', async () => {
    const got = await ask({ key: undefined })
    expect(got.status).toBe(503)
    expect(got.body.error).toMatch(/isn’t switched on/)
  })

  it('still lets the rest of the demo work: nothing here blocks the example form', async () => {
    // The refusal is about this one upload, and says what does still work.
    const got = await ask({ key: undefined })
    expect(got.body.error).toMatch(/money problem|example/i)
  })
})

describe('the owner’s daily count', () => {
  it('reads nothing when the shared count can’t be reached, and says so in plain words', async () => {
    const down = { ...memoryCounters(), addSure: () => Promise.reject(new Error('store down')) }
    const got = await ask({ isOwner: true, mock: true, counters: down })
    expect(got.status).toBe(503)
    expect(got.body.error).toBe('Today’s count can’t be checked just now. Please try again in a minute.')
  })
})
