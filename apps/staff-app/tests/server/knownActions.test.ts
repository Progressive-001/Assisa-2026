// The customer's spoken words are not kept in a second place. A staff check (`staffChecks`) keeps what was
// checked, never what the customer said (`said`); an audit line a screen sends says what it did only in one of the
// known action names, never free text. `values.description.value` is the form's own "what happened" box, filled with
// the customer's confirmed answer: that is form data and stays. All details are synthetic.
import { createServer, type Server } from 'node:http'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { knownAction, KNOWN_ACTIONS, OTHER_ACTION, SERVER_ACTIONS, withoutConversation } from '../../server/conversation.ts'
import { memoryRequestStore, type RequestStore, type SavedRequest } from '../../server/requestStore.ts'
import { addAuditLines } from '../../server/requests.ts'
import { apiHandler, keysFromEnv } from '../../server/voiceProxy.ts'
import { WORKFLOW } from '../../src/data/workflow.ts'

const realFetch = globalThis.fetch
afterEach(() => vi.restoreAllMocks())

const SAID_NAME = 'Adaeze Okafor-Synthetic, that is how I spell it'
const PIN_TALK = 'my pin is 1234 and I want a loan for my sister'
const AJ = { 'X-Assisa-Staff-Id': 'aj', 'Content-Type': 'application/json' }

async function serve(store: RequestStore) {
  const handle = apiHandler({ ...keysFromEnv({ VOICE_MOCK: '1' }), requestStore: store })
  const server: Server = createServer((req, res) => handle(req, res, () => { res.statusCode = 404; res.end() }))
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done))
  const address = server.address()
  const base = `http://127.0.0.1:${typeof address === 'object' && address ? address.port : 0}`
  return { server, call: (path: string, init: RequestInit = {}) => realFetch(`${base}/api/requests${path}`, { ...init, headers: AJ }) }
}

function request(over: Record<string, unknown> = {}) {
  const at = Date.now() - 1000
  const value = (v: string) => ({ value: v, source: 'customer', at })
  return {
    id: 'AR-KA0001', workflowId: 'txn-complaint', branch: 'Ikoyi Branch', staffName: 'A. Johnson', createdAt: at, status: 'draft', phase: 'story', asking: null, chat: [],
    notice: { choice: 'voice-or-text', at }, identity: { state: 'needs-review', disputedName: 'Adaeze Okafor', disputes: 1 }, narrative: '', quarantined: 0,
    values: { customerName: value('Adaeze Okafor'), description: value('I sent 45,250 naira and it never arrived') },
    version: 2, confirmedVersion: null, handoff: 'sandbox', idempotencyKey: 'known-actions', audit: [{ at, actor: 'A. Johnson', action: 'Request started' }],
    staffChecks: [{ key: 'customerName', said: SAID_NAME, at }],
    ...over,
  }
}

describe('a staff check keeps what was checked, never what the customer said', () => {
  it('is saved without `said`, on a new request and on a change, and the form’s own "what happened" box stays', async () => {
    const store = memoryRequestStore()
    const api = await serve(store)
    try {
      vi.spyOn(console, 'info').mockImplementation(() => {})
      const r = request()
      expect((await api.call('', { method: 'POST', body: JSON.stringify({ request: r }) })).status).toBe(201)
      const made = ((await (await api.call(`/${r.id}`)).json()) as { request: SavedRequest }).request
      expect(made.staffChecks).toEqual([{ key: 'customerName', at: r.staffChecks[0].at }])
      expect(JSON.stringify(await store.get(r.id))).not.toContain(SAID_NAME)
      // The form's own box is form data and stays.
      expect((made.values as Record<string, { value: string }>).description.value).toBe('I sent 45,250 naira and it never arrived')

      const at = Date.now()
      const patch = await api.call(`/${r.id}`, { method: 'PATCH', body: JSON.stringify({ change: { staffChecks: [...r.staffChecks, { key: 'phone', said: '0803 123 4567 maybe', at }] } }) })
      expect(patch.status).toBe(200)
      const now = (await store.get(r.id))!
      expect(now.staffChecks).toEqual([{ key: 'customerName', at: r.staffChecks[0].at }, { key: 'phone', at }])
      expect(JSON.stringify(now)).not.toMatch(/Okafor-Synthetic|0803 123/)
    } finally {
      api.server.close()
    }
  })

  it('old records are cleaned of it when read', () => {
    const old = request() as unknown as SavedRequest
    const clean = withoutConversation(old)
    expect(clean.staffChecks).toEqual([{ key: 'customerName', at: (old.staffChecks as { at: number }[])[0].at }])
    expect(withoutConversation(clean)).toBe(clean)
  })
})

describe('an audit line from a screen says what it did only in a known action name', () => {
  const labels = new Set(WORKFLOW.fields.map((f) => f.label))
  const writer = { name: 'A. Johnson', labels }

  it('known names pass; a line naming one of the form’s own details passes; anything else is cut down', () => {
    for (const name of ['Request started', 'Confirmed the read-back', 'Printed the form', 'Identity: Verified', 'Found the account']) expect(knownAction(name, labels)).toBe(name)
    const label = WORKFLOW.fields[0].label
    for (const name of [`Set ${label}`, `Changed ${label}`, `Corrected ${label}`, `Checked ${label} with the customer`, `Left ${label} for staff`]) expect(knownAction(name, labels), name).toBe(name)
    // Not one of this form's labels: only the verb.
    expect(knownAction(`Set ${PIN_TALK}`, labels)).toBe('Set a detail')
    expect(knownAction(`Changed ${PIN_TALK}`, labels)).toBe('Changed a detail')
    expect(knownAction(`Corrected ${PIN_TALK}`, labels)).toBe('Corrected a detail')
    expect(knownAction(`Checked ${PIN_TALK} with the customer`, labels)).toBe('Checked a detail with the customer')
    expect(knownAction(`Left ${PIN_TALK} for staff`, labels)).toBe('Left a detail for staff')
    // With no labels known, none is named.
    expect(knownAction(`Set ${label}`)).toBe('Set a detail')
    // Free text.
    expect(knownAction(PIN_TALK, labels)).toBe(OTHER_ACTION)
    expect(knownAction('', labels)).toBe(OTHER_ACTION)
    // What it is cut down to is itself known, so it never changes again.
    for (const cut of ['Set a detail', 'Changed a detail', 'Corrected a detail', 'Checked a detail with the customer', 'Left a detail for staff', 'Request started']) expect(knownAction(cut, labels)).toBe(cut)
    expect(KNOWN_ACTIONS.has(OTHER_ACTION)).toBe(false)
    expect(knownAction(OTHER_ACTION, labels)).toBe(OTHER_ACTION)
    // The server's own names are never changed.
    for (const name of SERVER_ACTIONS) expect(knownAction(name)).toBe(name)
  })

  it('addAuditLines saves the known name, never the free text, and the same line is never saved twice', () => {
    const sent = [
      { at: 5, actor: 'Customer', action: PIN_TALK, detail: 'x' },
      { at: 6, actor: 'Customer', action: `Set ${WORKFLOW.fields[0].label}` },
    ]
    const first = addAuditLines([], sent, writer, 99)
    expect(first.map((l) => l.action)).toEqual([OTHER_ACTION, `Set ${WORKFLOW.fields[0].label}`])
    expect(JSON.stringify(first)).not.toContain('pin')
    // Sent again (the screen has the original text): it is the same line.
    expect(addAuditLines(first, sent, writer, 100)).toBe(first)
  })

  it('over HTTP: a line with free text for its action is saved as "Updated the request"', async () => {
    const store = memoryRequestStore()
    const api = await serve(store)
    try {
      vi.spyOn(console, 'info').mockImplementation(() => {})
      const r = request({ id: 'AR-KA0002', staffChecks: undefined, audit: [{ at: 5, actor: 'A. Johnson', action: 'Request started' }, { at: 6, actor: 'Customer', action: PIN_TALK }] })
      expect((await api.call('', { method: 'POST', body: JSON.stringify({ request: r }) })).status).toBe(201)
      const patch = await api.call(`/${r.id}`, { method: 'PATCH', body: JSON.stringify({ change: { audit: [...r.audit, { at: 7, actor: 'Customer', action: `Changed ${PIN_TALK}` }, { at: 8, actor: 'Customer', action: `Set ${WORKFLOW.fields[0].label}` }] } }) })
      expect(patch.status).toBe(200)
      const saved = (await store.get(r.id))!
      expect((saved.audit as { action: string }[]).map((l) => l.action)).toEqual(['Request started', OTHER_ACTION, 'Changed a detail', `Set ${WORKFLOW.fields[0].label}`])
      expect(JSON.stringify(saved)).not.toMatch(/pin is|loan/)
      // Saving the same lines again adds nothing.
      const before = JSON.stringify(saved.audit)
      await api.call(`/${r.id}`, { method: 'PATCH', body: JSON.stringify({ change: { audit: [...r.audit, { at: 7, actor: 'Customer', action: `Changed ${PIN_TALK}` }] } }) })
      expect(JSON.stringify((await store.get(r.id))!.audit)).toBe(before)
    } finally {
      api.server.close()
    }
  })
})
