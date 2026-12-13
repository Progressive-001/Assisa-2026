// The voice bars move when somebody talks and stop when they stop.
import { describe, expect, it } from 'vitest';
import { barScale, createVoiceMeter, REST, type VoiceMeter } from '../voiceMeter';

const FRAME = 1 / 60;
/** Feed a loudness for some seconds; the heights shown. */
const run = (meter: VoiceMeter, loudness: number | ((i: number) => number), seconds: number) =>
  Array.from({ length: Math.round(seconds / FRAME) }, (_, i) => meter.next(typeof loudness === 'number' ? loudness : loudness(i), FRAME));
/** Talking: loud syllables with short gaps. */
const talking = (i: number) => (i % 20 < 14 ? 0.35 : 0.02);

describe('the voice meter', () => {
  it('silence is still', () => {
    expect(Math.max(...run(createVoiceMeter(), 0, 2))).toBe(0);
    expect(Math.max(...run(createVoiceMeter(), 0.02, 2))).toBe(0);
  });

  it('a voice moves it at once, and it is still again within a second of the last word', () => {
    const meter = createVoiceMeter();
    run(meter, 0.01, 1);
    expect(run(meter, 0.35, 0.1).at(-1)).toBeGreaterThan(0.4);
    run(meter, talking, 3);
    expect(run(meter, 0.01, 1).at(-1)).toBe(0);
  });

  it('a quiet voice still shows', () => {
    const meter = createVoiceMeter();
    run(meter, 0.01, 1);
    expect(Math.max(...run(meter, 0.08, 0.5))).toBeGreaterThan(0.2);
  });

  it('a long answer keeps moving to the end', () => {
    const meter = createVoiceMeter();
    run(meter, talking, 20);
    expect(Math.max(...run(meter, talking, 1))).toBeGreaterThan(0.4);
  });

  it('a steady hum settles to still, and a voice over it shows', () => {
    const meter = createVoiceMeter();
    run(meter, 0.06, 8);
    expect(run(meter, 0.06, 1).at(-1)).toBe(0);
    expect(Math.max(...run(meter, 0.35, 0.3))).toBeGreaterThan(0.4);
  });
});

describe('a bar', () => {
  it('rests at the same height whatever the time, and never grows past its full height', () => {
    for (const at of [0, 1.3, 77]) for (const bar of [0, 1, 2, 3, 4]) {
      expect(barScale(0, bar, at)).toBe(REST);
      expect(barScale(1, bar, at)).toBeLessThanOrEqual(1);
      expect(barScale(1, bar, at)).toBeGreaterThan(REST);
    }
  });
});
