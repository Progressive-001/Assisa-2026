// Telling a failed load of a screen's code (a new version went live) from any other error. Runs in Node.
import { describe, expect, it } from 'vitest'
import { isFailedLoad, loadingCode } from '../../src/lib/failedLoad'

describe('a failed load of a screen’s code', () => {
  it('is known by what the browser says', () => {
    expect(isFailedLoad(new TypeError('Failed to fetch dynamically imported module: https://x.test/a.js'))).toBe(true)
    expect(isFailedLoad(new TypeError('Importing a module script failed.'))).toBe(true)
    expect(isFailedLoad(new Error('IMPORTING A MODULE SCRIPT FAILED'))).toBe(true)
    expect(isFailedLoad(new Error('Unable to preload CSS for /assets/TryPage-abc.css'))).toBe(true)
  })

  it('is known by its name', () => {
    const e = new Error('Loading chunk 7 failed.')
    e.name = 'ChunkLoadError'
    expect(isFailedLoad(e)).toBe(true)
  })

  it('is not an ordinary error, a string or nothing', () => {
    expect(isFailedLoad(new Error('x is not a function'))).toBe(false)
    expect(isFailedLoad('dynamically imported module')).toBe(false)
    expect(isFailedLoad(undefined)).toBe(false)
  })
})

describe('code loaded when it is needed', () => {
  it('passes on what was loaded', async () => {
    await expect(loadingCode(async () => 'the screen')()).resolves.toBe('the screen')
  })

  it('marks any failure as a failed load, whatever the browser called it', async () => {
    const failed = await loadingCode(async () => {
      throw new Error('some words no browser has used yet')
    })().catch((e: unknown) => e)
    expect(isFailedLoad(failed)).toBe(true)
    const notAnError = await loadingCode(() => Promise.reject('gone'))().catch((e: unknown) => e)
    expect(isFailedLoad(notAnError)).toBe(true)
  })
})
