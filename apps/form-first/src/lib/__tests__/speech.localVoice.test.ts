// The browser's voice says the read-back ("I heard ..."). In Bank Privacy Mode only a voice that speaks on this device
// may be used; Chrome's "Google UK English Female" is an online one. The browser's speech service is a fake here.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

let localVoices: typeof import('../speech').localVoices;
let speakAsAssisa: typeof import('../speech').speakAsAssisa;

type Voice = { name: string; lang: string; voiceURI: string; localService: boolean };
const voice = (name: string, localService: boolean, lang = 'en-GB'): Voice => ({ name, lang, voiceURI: name, localService });
const ONLINE = voice('Google UK English Female', false);
const LOCAL = voice('Microsoft Hazel', true);

let voices: Voice[] = [];
const spoken: Array<{ text: string; voice?: Voice }> = [];
const fetchMock = vi.fn();

beforeEach(async () => {
  // A fresh module each time: it remembers the voice it chose.
  vi.resetModules();
  ({ localVoices, speakAsAssisa } = await import('../speech'));
  spoken.length = 0;
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
  vi.stubGlobal(
    'SpeechSynthesisUtterance',
    class {
      voice?: Voice;
      rate = 1;
      pitch = 1;
      onend?: () => void;
      onerror?: () => void;
      text: string;
      constructor(text: string) {
        this.text = text;
      }
    }
  );
  vi.stubGlobal('window', {
    speechSynthesis: {
      getVoices: () => voices,
      cancel: () => undefined,
      speak: (u: { text: string; voice?: Voice }) => spoken.push({ text: u.text, voice: u.voice }),
    },
  });
});
afterEach(() => vi.unstubAllGlobals());

describe('localVoices', () => {
  it('keeps only the voices that speak on this device', () => {
    expect(localVoices([ONLINE, LOCAL] as unknown as SpeechSynthesisVoice[]).map((v) => v.name)).toEqual(['Microsoft Hazel']);
  });
});

describe('the read-back on the device', () => {
  it('uses a local voice, never the preferred online one', () => {
    voices = [ONLINE, LOCAL];
    expect(speakAsAssisa('I heard seven June', undefined, 'en', false, undefined, true)).toBe(true);
    expect(spoken).toHaveLength(1);
    expect(spoken[0].voice?.name).toBe('Microsoft Hazel');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('with no local voice at all, says nothing aloud and ends at once (the caption is on the screen)', () => {
    voices = [ONLINE];
    const ended = vi.fn();
    expect(speakAsAssisa('I heard seven June', ended, 'en', false, undefined, true)).toBe(false);
    expect(spoken).toHaveLength(0);
    expect(ended).toHaveBeenCalledOnce();
  });

  it('with no voices listed yet, says nothing: it cannot be known that one is local', () => {
    voices = [];
    const ended = vi.fn();
    expect(speakAsAssisa('I heard seven June', ended, 'en', false, undefined, true)).toBe(false);
    expect(spoken).toHaveLength(0);
    expect(ended).toHaveBeenCalledOnce();
  });

  it('the cloud mode is what it was: the preferred voice, online or not', () => {
    voices = [LOCAL, ONLINE];
    speakAsAssisa('Hello', undefined, 'en', false);
    expect(spoken[0].voice?.name).toBe('Google UK English Female');
  });
});
