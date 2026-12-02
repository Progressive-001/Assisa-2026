// On the branch kiosk the form screen's cloud calls are not the demo's: the guest marker is never set, so what the
// kiosk sends afterwards (saving the form) does not go out as a guest's and is not refused with a 403.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { BANK_FORM_DEFINITION } from '../../data/bankForm';

// A signed-in tablet that the server said is not in Bank Privacy Mode: its voice may go to the cloud.
vi.mock('../../../../staff-app/src/features/privacy/bankMode', () => ({ mustStayOnDevice: () => false }));

afterEach(() => vi.unstubAllGlobals());

async function onPage(pathname: string) {
  vi.resetModules();
  vi.stubGlobal('window', { location: { pathname } });
  const sent: Array<{ url: string; headers: Record<string, string> }> = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      sent.push({ url: String(input), headers: (init?.headers ?? {}) as Record<string, string> });
      return new Response(JSON.stringify({ text: 'seven june', ai: null }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    })
  );
  const engine = await import('../voiceEngine');
  const guest = await import('../../../../staff-app/src/features/guest/guest');
  return { engine, guest, sent };
}

describe('the kiosk is never marked as a guest by the form screen', () => {
  it('a spoken answer and a typed one leave later requests without the guest marker', async () => {
    const { engine, guest, sent } = await onPage('/kiosk');
    await engine.transcribeFormAudio(new Float32Array(16_000).fill(0.1), 'general');
    const city = BANK_FORM_DEFINITION.steps.find((step) => step.id === 'step_city')!;
    await engine.understandFormAnswer('I live in Abeokuta', BANK_FORM_DEFINITION, city, 'en');
    expect(sent.length).toBeGreaterThanOrEqual(2);
    for (const call of sent) expect(call.headers['X-Assisa-Guest']).toBeUndefined();
    // What the kiosk's own save sends afterwards (features/request/saved.ts uses guestHeaders()).
    expect(guest.guestHeaders()['X-Assisa-Guest']).toBeUndefined();
    expect(guest.isGuest()).toBe(false);
  });

  it('on the demo\'s own address the marker is sent, as before', async () => {
    const { engine, sent } = await onPage('/try');
    await engine.transcribeFormAudio(new Float32Array(16_000).fill(0.1), 'general');
    expect(sent[0].headers['X-Assisa-Guest']).toBe('1');
  });
});
