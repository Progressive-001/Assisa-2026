// Talking over Assisa, with simulated room audio (the staff app's bank-hall simulator; no service is
// called). The recorder is held while she talks (micRecorder `hold`): her own voice from the speaker
// never starts an answer; a customer's clear voice over her does, and quickly.
import { beforeEach, describe, expect, it } from 'vitest';
import { RATE } from '../../src/features/voice/focus/frames';
import { FocusSession } from '../../src/features/voice/focus/session';
import { clip, far, keyboard, listen, mix, resetNoise, secondsOf } from './room';

beforeEach(() => resetNoise(11));

describe('barge-in', () => {
  const assisa = far(clip('zira-assisa'), -16);
  const talking = 0.2 + secondsOf(assisa);

  it('her own voice heard back through the microphone never starts an answer', () => {
    const { events } = listen(mix(talking + 0.5, [assisa, 0.2]), { session: new FocusSession(), holdUntil: talking, waitMs: 3000 });
    expect(events.filter((e) => e.e === 'start')).toEqual([]);
  });

  it('a customer talking over her starts the answer while she is still talking, so she can stop at once', () => {
    const answer = clip('david-amount');
    const { events, result } = listen(mix(talking + 3, [assisa, 0.2], [answer, 1.2]), { session: new FocusSession(), holdUntil: talking });
    const start = events.find((e) => e.e === 'start');
    expect(start).toBeDefined();
    expect(start!.at).toBeGreaterThan(1.2);
    expect(start!.at).toBeLessThan(talking);
    expect(result?.audio.length).toBeGreaterThan(secondsOf(answer) * RATE * 0.6);
  });

  it('a knock or a single word does not cut her off', () => {
    const word = clip('david-amount').subarray(0, Math.round(0.3 * RATE));
    const { events } = listen(
      mix(talking + 0.5, [assisa, 0.2], [keyboard(talking * RATE, -14), 0.1], [word, 1.4], [keyboard(0.4 * RATE, -16), 2.6]),
      { session: new FocusSession(), holdUntil: talking, waitMs: 2000 }
    );
    expect(events.filter((e) => e.e === 'start')).toEqual([]);
  });

  it('the wait for an answer starts when she stops, not before', () => {
    const { events } = listen(mix(talking + 5, [assisa, 0.2]), { session: new FocusSession(), holdUntil: talking, waitMs: 3000 });
    const end = events.find((e) => e.e === 'end');
    expect(end).toBeDefined();
    // The turn ends by itself only once the wait has run out after she finished.
    expect(end!.at === -1 || end!.at >= talking + 2.5).toBe(true);
  });

  it('what was recorded while she talked is not kept as the start of an answer once she stops', () => {
    // Her voice is still coming back through the microphone when her line is over (hold drops at 2.7 s):
    // a turn may start from it, but not with the 0.5 s of her speech that was recorded before she stopped.
    const stops = 2.7;
    const { events, result } = listen(mix(talking + 2, [assisa, 0.2]), { session: new FocusSession(), holdUntil: stops, waitMs: 3000 });
    const start = events.find((e) => e.e === 'start');
    expect(start).toBeDefined();
    // Needs a fresh run of voice after she stopped: not the frames from before it.
    expect(start!.at).toBeGreaterThanOrEqual(stops + 0.07);
    // Without the clearing this kept 2.05 s of her; now 1.7.
    expect(result!.audio.length / RATE).toBeLessThan(1.9);
  });
});
