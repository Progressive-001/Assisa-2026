import { FormDefinition, FormValues, Language, StaffSubmissionRecord } from '../types/form';

const STORAGE_KEY = 'assisa_staff_submissions_v1';

/**
 * Saves ONLY the filled form values, which fields the customer corrected,
 * and confirmation metadata.
 *
 * PRIVACY GUARANTEE:
 * Conversation history, voice transcripts, prompts, and captions are NEVER
 * included in the request payload or persisted anywhere.
 */
export function buildStaffSubmissionRecord(params: {
  form: FormDefinition;
  values: FormValues;
  correctedFieldIds: string[];
  confirmedAt: string;
  language: Language;
}): StaffSubmissionRecord {
  const fieldLabels: Record<string, string> = {};
  const sensitiveFieldIds: string[] = [];

  for (const field of params.form.fields) {
    fieldLabels[field.id] = field.label;
    if (field.sensitive) sensitiveFieldIds.push(field.id);
  }

  return {
    id: `SUB-${Date.now().toString(36).toUpperCase()}`,
    formId: params.form.id,
    formTitle: params.form.title,
    formCode: params.form.formCode,
    values: { ...params.values },
    fieldLabels,
    sensitiveFieldIds,
    correctedFieldIds: [...params.correctedFieldIds],
    confirmed: true,
    confirmedAt: params.confirmedAt,
    language: params.language,
  };
}

export function loadStaffSubmissions(): StaffSubmissionRecord[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as StaffSubmissionRecord[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveStaffSubmission(record: StaffSubmissionRecord): StaffSubmissionRecord[] {
  const existing = loadStaffSubmissions();
  const next = [record, ...existing].slice(0, 25);
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // storage full or restricted
    }
  }
  return next;
}

export function clearStaffSubmissions(): void {
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch {
      // ignore
    }
  }
}
