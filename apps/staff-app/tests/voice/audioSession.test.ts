// An iPhone on silent still lets Assisa be heard: her voice is "playback" while she speaks, and the
// browser's own choice comes back while the microphone is open. Browsers without the setting are
// left alone.
import { describe, expect, it } from 'vitest'
import { setSoundUse } from '../../src/features/voice/audioSession'

describe('setSoundUse', () => {
  it('asks for playback while she speaks, and gives the choice back while listening', () => {
    const nav = { audioSession: { type: 'auto' } }
    expect(setSoundUse('speaking', nav)).toBe('playback')
    expect(nav.audioSession.type).toBe('playback')
    expect(setSoundUse('listening', nav)).toBe('auto')
    expect(nav.audioSession.type).toBe('auto')
    expect(setSoundUse('speaking', nav)).toBe('playback')
  })

  it('does nothing in a browser without the setting', () => {
    expect(setSoundUse('speaking', {})).toBeNull()
    expect(setSoundUse('speaking', undefined)).toBeNull()
  })

  it('leaves the setting alone when the browser refuses it', () => {
    const session = {
      get type() {
        return 'auto'
      },
      set type(_: string) {
        throw new TypeError('not supported')
      },
    }
    expect(setSoundUse('speaking', { audioSession: session })).toBeNull()
  })
})
