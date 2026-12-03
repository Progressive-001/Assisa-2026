// "Read it to me" keeps the customer's details on the tablet: the code that turns them into sound
// can't reach the network at all, the spoken request is handled on the tablet (never sent to be
// understood), and only her generic recordings may be kept by the browser. Reads the code; runs nothing.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const src = (...path: string[]) => readFileSync(join(__dirname, '..', '..', ...path), 'utf8')
const NETWORK = /\bfetch\s*\(|XMLHttpRequest|WebSocket|EventSource|sendBeacon|navigator\.|import\s*\(/

describe('the reading path reaches no network', () => {
  it('joining (join.ts) and reading out (readOut.ts) use no network API and import only the tablet’s own pieces', () => {
    for (const file of ['join.ts', 'readOut.ts']) {
      const code = src('src', 'features', 'voice', 'readAloud', file)
      expect(code.replace(/^\s*\/\/.*$/gm, ''), file).not.toMatch(NETWORK)
      const imports = [...code.matchAll(/from '([^']+)'/g)].map((m) => m[1])
      for (const from of imports) expect(from, `${file} imports ${from}`).toMatch(/^\.\/(clips|join|pieces)(\.ts)?$/)
    }
  })

  it('in clips.ts, the only request is the loading of her recordings ahead, never a reading', () => {
    const code = src('src', 'features', 'voice', 'readAloud', 'clips.ts').replace(/^\s*\/\/.*$/gm, '')
    expect(code.match(/\bfetch\s*\(/g)).toHaveLength(1)
    expect(code).toMatch(/fetch\(`\/voice\/\$\{id\}\.pcm`\)/)
    // joinSound and the held sounds are plain memory.
    const join = code.slice(code.indexOf('export function joinSound'), code.indexOf('export const heldPieces'))
    expect(join).not.toMatch(NETWORK)
  })
})

describe('the spoken request stays on the tablet', () => {
  it('“read it to me” (said or typed) is handled before anything is sent to be understood', () => {
    const chat = src('src', 'ui', 'organisms', 'ChatPanel.tsx')
    const heard = chat.slice(chat.indexOf('const heard: OnHeard'), chat.indexOf('const listenNow ='))
    expect(heard.indexOf('askedToHear(said)')).toBeGreaterThan(0)
    expect(heard.indexOf('askedToHear(said)')).toBeLessThan(heard.indexOf('converse('))
    const send = chat.slice(chat.indexOf('const send = (value: string)'), chat.indexOf('converse(request.id, clean)'))
    expect(send).toMatch(/askedToHear\(clean\)[\s\S]*return void readItToMe\(\)/)
    // The pieces are loaded ahead (on the screen's first show, by language), not when she reads.
    const read = chat.slice(chat.indexOf('const readItToMe = async'), chat.indexOf('const reveal = (id: number)'))
    expect(read).not.toMatch(/loadPieces|fetch\(/)
  })
})

describe('only her generic recordings may be kept', () => {
  it('the deployment lets a tablet keep /voice files for a day, and checks their list every time', () => {
    const out = src('scripts', 'vercel-routes.mjs')
    expect(out).toContain(String.raw`src: '^/voice/\\w+\\.(pcm|adpcm)$', headers: { 'Cache-Control': 'public, max-age=86400`)
    expect(out).toContain(String.raw`src: '^/voice/index\\.json$', headers: { 'Cache-Control': 'no-cache' }`)
  })
})
