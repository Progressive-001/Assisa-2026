import { afterEach, describe, expect, it, vi } from 'vitest';
import { BANK_FORM_DEFINITION } from '../../data/bankForm';
import { transcribeFormAudio, understandFormAnswer } from '../voiceEngine';

afterEach(() => vi.unstubAllGlobals());

describe('form-first shared voice engine', () => {
  it('sends the focused recording through the staff OpenAI transcription service', async () => {
    let requestedUrl = '';
    let requestHeaders: Record<string, string> = {};
    vi.stubGlobal('window', { location: { pathname: '/try' } });
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      requestedUrl = String(input);
      requestHeaders = init?.headers as Record<string, string>;
      return new Response(JSON.stringify({ text: 'adaeze@example.ng' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }));

    const transcript = await transcribeFormAudio(new Float32Array(16_000).fill(0.1), 'email');

    expect(transcript).toBe('adaeze@example.ng');
    expect(requestedUrl).toContain('/api/stt?');
    expect(requestedUrl).toContain('topic=form');
    expect(requestedUrl).toContain('expect=email');
    expect(requestHeaders['X-Assisa-Guest']).toBe('1');
    expect(requestHeaders['Content-Type']).toBe('audio/wav');
  });

  it('uses the staff app interpretation endpoint and guest limits for ordinary answers', async () => {
    let request: RequestInit | undefined;
    vi.stubGlobal('fetch', vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
      request = init;
      return new Response(JSON.stringify({
        ai: { intent: 'answer', details: [{ field: 'answer', value: 'Abeokuta' }] },
      }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    }));

    const cityStep = BANK_FORM_DEFINITION.steps.find((step) => step.id === 'step_city')!;
    const answer = await understandFormAnswer('I live in Abeokuta', BANK_FORM_DEFINITION, cityStep, 'en');

    expect(answer).toBe('Abeokuta');
    expect((request?.headers as Record<string, string>)['X-Assisa-Guest']).toBe('1');
    expect(JSON.parse(String(request?.body)).context.asking).toEqual({ key: 'answer', mode: 'answer' });
  });

  it('uses the question options to interpret a single-choice response', async () => {
    let payload: Record<string, unknown> | undefined;
    vi.stubGlobal('fetch', vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
      payload = JSON.parse(String(init?.body)) as Record<string, unknown>;
      return new Response(JSON.stringify({
        ai: { intent: 'answer', details: [{ field: 'answer', value: '₦500k – ₦1.5M' }] },
      }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    }));
    const incomeStep = BANK_FORM_DEFINITION.steps.find((step) => step.id === 'step_income_band')!;

    expect(await understandFormAnswer('About seven hundred thousand naira', BANK_FORM_DEFINITION, incomeStep, 'en'))
      .toBe('₦500k – ₦1.5M');
    const context = payload?.context as { fields: Array<{ options?: string[] }> };
    expect(context.fields[0].options).toContain('₦500k – ₦1.5M');
  });

  it('never sends BVN or ID numbers to the understanding endpoint', async () => {
    const fetch = vi.fn();
    vi.stubGlobal('fetch', fetch);
    const bvnStep = BANK_FORM_DEFINITION.steps.find((step) => step.id === 'step_bvn')!;
    const idStep = BANK_FORM_DEFINITION.steps.find((step) => step.id === 'step_id_number')!;

    expect(await understandFormAnswer('22481905317', BANK_FORM_DEFINITION, bvnStep, 'en')).toBe('22481905317');
    expect(await understandFormAnswer('58492013764', BANK_FORM_DEFINITION, idStep, 'en')).toBe('58492013764');
    expect(fetch).not.toHaveBeenCalled();
  });

  it('keeps multi-select answers on the deterministic local parser', async () => {
    const fetch = vi.fn();
    vi.stubGlobal('fetch', fetch);
    const servicesStep = BANK_FORM_DEFINITION.steps.find((step) => step.id === 'step_services')!;

    expect(await understandFormAnswer('Debit card and mobile banking', BANK_FORM_DEFINITION, servicesStep, 'en'))
      .toBe('Debit card and mobile banking');
    expect(fetch).not.toHaveBeenCalled();
  });

  it('falls back to the local parser if the understanding endpoint is unavailable', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('', { status: 503 })));
    const cityStep = BANK_FORM_DEFINITION.steps.find((step) => step.id === 'step_city')!;

    expect(await understandFormAnswer('Surulere', BANK_FORM_DEFINITION, cityStep, 'en')).toBe('Surulere');
  });
});
