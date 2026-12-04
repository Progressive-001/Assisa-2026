import type { Act, AskWhen, FormDefinition, FormStep } from '../types/form';

/** Must match the kiosk's session-only form-first handover key in staff-app/features/guest/formFirst. */
export const FORM_FIRST_HANDOFF_PREFIX = 'assisa.form-first.handoff.v1:';

export function fromStoredHandoff(
  formId: string,
  storage?: Pick<Storage, 'getItem'>,
): FormDefinition | null {
  try {
    const raw = (storage ?? window.sessionStorage).getItem(`${FORM_FIRST_HANDOFF_PREFIX}${formId}`);
    if (!raw) return null;
    const form = fromHandedForm(JSON.parse(raw));
    return form?.id === formId ? form : null;
  } catch {
    return null;
  }
}

/** Remove the one-navigation handoff after TryPage has initialized from it. */
export function clearStoredHandoff(formId: string): void {
  try {
    window.sessionStorage.removeItem(`${FORM_FIRST_HANDOFF_PREFIX}${formId}`);
  } catch {
    // Storage may be blocked; this screen still works from its in-memory copy.
  }
}

/** A step as it arrives from the kiosk: the one part that cannot travel as JSON is its parser. */
interface WireStep {
  id: string;
  section: number;
  promptEn: string;
  promptPidgin: string;
  suggestionEn: string;
  suggestionPidgin: string;
  fieldIds: string[];
  primaryFieldId: string;
  sensitive?: boolean;
  label?: string;
  simplerEn?: string;
  simplerPidgin?: string;
  askWhen?: AskWhen;
  another?: { askEn: string; askPcm: string };
  answer?:
    | { kind: 'text' }
    | { kind: 'choice'; multi: boolean; options: { label: string; fieldId: string }[] };
}

/** A form as it arrives from the kiosk (apps/staff-app/server/formFirst.ts). */
type WireForm = Omit<FormDefinition, 'steps'> & { steps: WireStep[] };

/**
 * The answer a step's words become on the paper.
 *
 * A choice is ticked: the option the visitor named (in a sentence or on its own), or, for a plain
 * "yes", the option the kiosk offered first. Everything else is written exactly as it was said. This
 * is the same reading the kiosk does of an answer it asks beside the paper, so the two screens agree
 * about what "yes" and "debit card and SMS alerts" put on the form.
 */
/** Words that belong to no option in particular ("and", "the", "please"), so a sentence is matched on
 *  the words that do. */
const PLAIN = new Set(['and', 'the', 'a', 'an', 'or', 'my', 'me', 'i', 'would', 'like', 'want', 'with', 'too', 'also', 'both', 'please', 'yes']);

/** The options a sentence names: "debit card and SMS alerts" names two. */
function optionsSaid(said: string, options: { label: string }[]): string[] {
  const text = ` ${said.replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim()} `;
  const named = options.filter((o) => text.includes(` ${o.label.toLowerCase()} `));
  if (named.length) return named.map((o) => o.label);
  // A word of its own: "sms" for "SMS alerts", as long as only one option owns it.
  const words = new Map<string, string[]>();
  for (const o of options) {
    for (const w of o.label.toLowerCase().split(/[^a-z0-9]+/)) {
      if (w.length > 2 && !PLAIN.has(w)) words.set(w, [...(words.get(w) ?? []), o.label]);
    }
  }
  return options
    .filter((o) => o.label.toLowerCase().split(/[^a-z0-9]+/).some((w) => text.includes(` ${w} `) && words.get(w)?.length === 1))
    .map((o) => o.label);
}

/**
 * The answer a step's words become on the paper.
 *
 * A detail with tick boxes is answered by ticking them: one box for a choice (choosing another clears
 * it), every option named for a group that allows more than one. Everything else is written exactly
 * as it was said. This is the same reading the kiosk does of an answer it asks beside the paper, so
 * the two screens agree about what "yes" and "debit card and SMS alerts" put on the form.
 */
function parseFor(step: WireStep): FormStep['parseAnswer'] {
  const fieldId = step.primaryFieldId;
  const answer: NonNullable<WireStep['answer']> = step.answer ?? { kind: 'text' };
  return (rawInput: string): Act[] => {
    if (answer.kind !== 'choice') return [[fieldId, rawInput]];
    const said = rawInput.trim().toLowerCase();
    const options = answer.options;
    let chosen = optionsSaid(said, options);
    // A plain "yes" ticks the box only for a question that has a Yes box. For "Male or female?" or
    // "Savings or current?" a "yes" answers nothing, so nothing is ticked: Assisa never picks for them.
    const yesOption = options.find((option) => /^yes\b/i.test(option.label));
    if (!chosen.length && /^(yes|yeah|yep|sure|true|tick|na so|ehen)$/i.test(said) && yesOption) {
      chosen = [yesOption.label];
    }
    if (!chosen.length) return [];
    // Include false acts for the options not chosen. That clears a previous radio selection when a
    // visitor changes their mind, and makes a corrected "tick all that apply" answer exact too.
    return options.map((option) => [option.fieldId, chosen.includes(option.label)] as Act);
  };
}

/** A condition as it arrives, kept only when it is whole: an earlier detail, and what its answer must hold
 *  (or that it was answered at all). Anything else means the step is simply always asked. */
function askWhenOf(given: unknown): AskWhen | undefined {
  if (!given || typeof given !== 'object') return undefined;
  const { fieldId, is, filled } = given as Partial<Record<keyof AskWhen, unknown>>;
  if (typeof fieldId !== 'string' || !fieldId) return undefined;
  if (filled === true) return { fieldId, filled: true };
  return typeof is === 'string' && is.trim() ? { fieldId, is } : undefined;
}

/**
 * A form handed over by the kiosk, ready for this app's choreography: every step gets its parser
 * back. A form that arrives with nothing to ask or nothing to write in is refused, so the caller can
 * keep the drawn bank form rather than show a screen with no questions.
 */
export function fromHandedForm(wire: unknown): FormDefinition | null {
  if (!wire || typeof wire !== 'object') return null;
  const form = wire as WireForm;
  if (!Array.isArray(form.fields) || !form.fields.length) return null;
  if (!Array.isArray(form.steps) || !form.steps.length) return null;
  const steps: FormStep[] = form.steps.map((s) => {
    const step: FormStep = { ...s, parseAnswer: parseFor(s) };
    const askWhen = askWhenOf(s.askWhen);
    if (askWhen) step.askWhen = askWhen;
    else delete step.askWhen;
    const another = s.another as Partial<Record<'askEn' | 'askPcm', unknown>> | undefined;
    if (another && typeof another.askEn === 'string' && typeof another.askPcm === 'string') step.another = { askEn: another.askEn, askPcm: another.askPcm };
    else delete step.another;
    return step;
  });
  // The introduction is kept only when it is whole: both languages, as words.
  const given = (form as { intro?: unknown }).intro as Partial<Record<'en' | 'pcm', unknown>> | undefined;
  const intro =
    given && typeof given.en === 'string' && given.en.trim() && typeof given.pcm === 'string' && given.pcm.trim()
      ? { en: given.en, pcm: given.pcm }
      : undefined;
  return {
    ...form,
    intro,
    // Drawn pages, not a PDF of its own: the screen draws them as pictures (DrawnFormPage).
    kind: 'uploaded-pdf',
    // Every field the notice asks about exists: a group's boxes are its options, not its own id.
    steps,
  } as FormDefinition;
}
