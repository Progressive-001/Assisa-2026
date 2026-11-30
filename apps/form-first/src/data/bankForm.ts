import {
  Act,
  FieldGeometry,
  FormDefinition,
  FormField,
  FormStep,
  FormValues,
} from '../types/form';

export const A4_WIDTH = 595;
export const A4_HEIGHT = 842;

/**
 * Resolves any FormField into its page-space rectangle plus the exact
 * Assisa cursor tip coordinate (in page units).
 */
export function resolveFieldGeometry(field: FormField): FieldGeometry {
  const rect = { x: field.x, y: field.y, w: field.w, h: field.h };

  if (field.type === 'tick') {
    return {
      fieldId: field.id,
      page: field.page,
      rect,
      tip: { x: field.x + field.w / 2, y: field.y + field.h / 2 },
    };
  }

  if (field.type === 'cells') {
    const count = field.cellCount ?? 8;
    const cellW = field.w / count;
    const tipX =
      field.align === 'right'
        ? field.x + field.w - cellW * 1.5
        : field.x + Math.min(cellW * 0.65, 16);
    return {
      fieldId: field.id,
      page: field.page,
      rect,
      tip: { x: tipX, y: field.y + field.h * 0.56 },
    };
  }

  if (field.type === 'signature') {
    return {
      fieldId: field.id,
      page: field.page,
      rect,
      tip: { x: field.x + 34, y: field.y + field.h * 0.54 },
    };
  }

  if (field.type === 'textarea') {
    return {
      fieldId: field.id,
      page: field.page,
      rect,
      tip: { x: field.x + 14, y: field.y + 18 },
    };
  }

  return {
    fieldId: field.id,
    page: field.page,
    rect,
    tip: { x: field.x + 12, y: field.y + field.h * 0.62 },
  };
}

export const BANK_FORM_FIELDS: FormField[] = [
  // ===================== PAGE 1 =====================
  // Section 1: Account Type (single-choice tick group)
  {
    id: 'acct_savings',
    type: 'tick',
    tickGroup: 'account_type',
    tickMode: 'single',
    tickOptionLabel: 'Savings Account',
    page: 0,
    x: 34,
    y: 129,
    w: 16,
    h: 16,
    section: 1,
    label: 'Account Type — Savings',
    labelPidgin: 'Account Type — Savings',
  },
  {
    id: 'acct_current',
    type: 'tick',
    tickGroup: 'account_type',
    tickMode: 'single',
    tickOptionLabel: 'Current Account',
    page: 0,
    x: 164,
    y: 129,
    w: 16,
    h: 16,
    section: 1,
    label: 'Account Type — Current',
    labelPidgin: 'Account Type — Current',
  },
  {
    id: 'acct_domiciliary',
    type: 'tick',
    tickGroup: 'account_type',
    tickMode: 'single',
    tickOptionLabel: 'Domiciliary (USD)',
    page: 0,
    x: 294,
    y: 129,
    w: 16,
    h: 16,
    section: 1,
    label: 'Account Type — Domiciliary',
    labelPidgin: 'Account Type — Domiciliary',
  },
  {
    id: 'acct_student',
    type: 'tick',
    tickGroup: 'account_type',
    tickMode: 'single',
    tickOptionLabel: 'Youth / Student',
    page: 0,
    x: 432,
    y: 129,
    w: 16,
    h: 16,
    section: 1,
    label: 'Account Type — Youth / Student',
    labelPidgin: 'Account Type — Student',
  },

  // Section 2: Personal Details
  // Title single-choice tick group
  {
    id: 'title_mr',
    type: 'tick',
    tickGroup: 'title',
    tickMode: 'single',
    tickOptionLabel: 'Mr',
    page: 0,
    x: 34,
    y: 204,
    w: 15,
    h: 15,
    section: 2,
    label: 'Title — Mr',
    labelPidgin: 'Title — Mr',
  },
  {
    id: 'title_mrs',
    type: 'tick',
    tickGroup: 'title',
    tickMode: 'single',
    tickOptionLabel: 'Mrs',
    page: 0,
    x: 96,
    y: 204,
    w: 15,
    h: 15,
    section: 2,
    label: 'Title — Mrs',
    labelPidgin: 'Title — Mrs',
  },
  {
    id: 'title_ms',
    type: 'tick',
    tickGroup: 'title',
    tickMode: 'single',
    tickOptionLabel: 'Ms',
    page: 0,
    x: 164,
    y: 204,
    w: 15,
    h: 15,
    section: 2,
    label: 'Title — Ms',
    labelPidgin: 'Title — Ms',
  },
  {
    id: 'title_dr',
    type: 'tick',
    tickGroup: 'title',
    tickMode: 'single',
    tickOptionLabel: 'Dr',
    page: 0,
    x: 226,
    y: 204,
    w: 15,
    h: 15,
    section: 2,
    label: 'Title — Dr',
    labelPidgin: 'Title — Dr',
  },
  {
    id: 'title_chief',
    type: 'tick',
    tickGroup: 'title',
    tickMode: 'single',
    tickOptionLabel: 'Chief',
    page: 0,
    x: 288,
    y: 204,
    w: 15,
    h: 15,
    section: 2,
    label: 'Title — Chief',
    labelPidgin: 'Title — Chief',
  },

  // Names (text lines)
  {
    id: 'surname',
    type: 'text',
    page: 0,
    x: 34,
    y: 244,
    w: 254,
    h: 30,
    section: 2,
    label: 'Surname',
    labelPidgin: 'Surname',
    placeholderSuggestion: 'Okafor',
  },
  {
    id: 'first_name',
    type: 'text',
    page: 0,
    x: 304,
    y: 244,
    w: 257,
    h: 30,
    section: 2,
    label: 'First Name',
    labelPidgin: 'First Name',
    placeholderSuggestion: 'Adaeze',
  },
  {
    id: 'other_names',
    type: 'text',
    page: 0,
    x: 34,
    y: 298,
    w: 254,
    h: 30,
    section: 2,
    label: 'Other Names',
    labelPidgin: 'Other Name',
    placeholderSuggestion: 'Chidinma',
  },

  // Date of Birth (character cells DD/MM/YYYY)
  {
    id: 'dob',
    type: 'cells',
    cellFormat: 'date',
    cellCount: 8,
    page: 0,
    x: 304,
    y: 298,
    w: 257,
    h: 30,
    section: 2,
    label: 'Date of Birth (DD/MM/YYYY)',
    labelPidgin: 'Date of Birth',
    placeholderSuggestion: '14/03/1991',
  },

  // 11-digit BVN (character cells, Bank Privacy Mode)
  {
    id: 'bvn',
    type: 'cells',
    cellFormat: 'bvn',
    cellCount: 11,
    page: 0,
    x: 34,
    y: 356,
    w: 332,
    h: 30,
    section: 2,
    label: 'Bank Verification Number (BVN)',
    labelPidgin: 'BVN Number',
    sensitive: true,
    placeholderSuggestion: '22481905317',
  },

  // Means of ID single-choice tick group
  {
    id: 'id_nin',
    type: 'tick',
    tickGroup: 'id_type',
    tickMode: 'single',
    tickOptionLabel: 'National ID (NIN)',
    page: 0,
    x: 34,
    y: 414,
    w: 15,
    h: 15,
    section: 2,
    label: 'ID Type — NIN',
    labelPidgin: 'ID Card — NIN',
  },
  {
    id: 'id_passport',
    type: 'tick',
    tickGroup: 'id_type',
    tickMode: 'single',
    tickOptionLabel: "Int'l Passport",
    page: 0,
    x: 164,
    y: 414,
    w: 15,
    h: 15,
    section: 2,
    label: "ID Type — Int'l Passport",
    labelPidgin: 'ID Card — Passport',
  },
  {
    id: 'id_drivers',
    type: 'tick',
    tickGroup: 'id_type',
    tickMode: 'single',
    tickOptionLabel: "Driver's Licence",
    page: 0,
    x: 294,
    y: 414,
    w: 15,
    h: 15,
    section: 2,
    label: "ID Type — Driver's Licence",
    labelPidgin: "ID Card — Driver's Licence",
  },
  {
    id: 'id_voters',
    type: 'tick',
    tickGroup: 'id_type',
    tickMode: 'single',
    tickOptionLabel: "Voter's Card",
    page: 0,
    x: 432,
    y: 414,
    w: 15,
    h: 15,
    section: 2,
    label: "ID Type — Voter's Card",
    labelPidgin: "ID Card — Voter's Card",
  },
  {
    id: 'id_number',
    type: 'text',
    page: 0,
    x: 34,
    y: 452,
    w: 254,
    h: 28,
    section: 2,
    label: 'ID Document Number',
    labelPidgin: 'ID Card Number',
    placeholderSuggestion: '58492013764',
  },

  // Section 3: Contact & Residential Address
  {
    id: 'phone',
    type: 'cells',
    cellFormat: 'phone',
    cellCount: 11,
    page: 0,
    x: 34,
    y: 540,
    w: 296,
    h: 30,
    section: 3,
    label: 'Mobile Phone Number',
    labelPidgin: 'Phone Number',
    placeholderSuggestion: '08034128891',
  },
  {
    id: 'email',
    type: 'text',
    page: 0,
    x: 346,
    y: 540,
    w: 215,
    h: 30,
    section: 3,
    label: 'Email Address',
    labelPidgin: 'Email Address',
    placeholderSuggestion: 'adaeze.okafor@mail.ng',
  },
  {
    id: 'address',
    type: 'textarea',
    page: 0,
    x: 34,
    y: 598,
    w: 527,
    h: 64,
    section: 3,
    label: 'Residential Address',
    labelPidgin: 'House Address',
    placeholderSuggestion: '18 Bode Thomas Street, Surulere',
  },
  {
    id: 'city',
    type: 'text',
    page: 0,
    x: 34,
    y: 688,
    w: 254,
    h: 30,
    section: 3,
    label: 'City / LGA',
    labelPidgin: 'City / Local Gov',
    placeholderSuggestion: 'Surulere',
  },
  {
    id: 'state',
    type: 'text',
    page: 0,
    x: 304,
    y: 688,
    w: 257,
    h: 30,
    section: 3,
    label: 'State of Residence',
    labelPidgin: 'State',
    placeholderSuggestion: 'Lagos',
  },

  // ===================== PAGE 2 =====================
  // Section 4: Employment & Income
  {
    id: 'occupation',
    type: 'text',
    page: 1,
    x: 34,
    y: 102,
    w: 306,
    h: 30,
    section: 4,
    label: 'Occupation / Employer',
    labelPidgin: 'Work / Employer',
    placeholderSuggestion: 'Clinical Pharmacist, MedCore',
  },
  {
    id: 'opening_deposit',
    type: 'cells',
    cellFormat: 'amount',
    cellCount: 8,
    align: 'right',
    prefix: '₦',
    page: 1,
    x: 358,
    y: 102,
    w: 203,
    h: 30,
    section: 4,
    label: 'Opening Deposit Amount (₦)',
    labelPidgin: 'Opening Deposit (₦)',
    placeholderSuggestion: '50000',
  },
  // Monthly income band (single-choice tick group)
  {
    id: 'inc_low',
    type: 'tick',
    tickGroup: 'income_band',
    tickMode: 'single',
    tickOptionLabel: 'Under ₦150,000',
    page: 1,
    x: 34,
    y: 166,
    w: 15,
    h: 15,
    section: 4,
    label: 'Income Band — Under ₦150k',
    labelPidgin: 'Income — Under ₦150k',
  },
  {
    id: 'inc_mid',
    type: 'tick',
    tickGroup: 'income_band',
    tickMode: 'single',
    tickOptionLabel: '₦150k – ₦500k',
    page: 1,
    x: 164,
    y: 166,
    w: 15,
    h: 15,
    section: 4,
    label: 'Income Band — ₦150k – ₦500k',
    labelPidgin: 'Income — ₦150k – ₦500k',
  },
  {
    id: 'inc_high',
    type: 'tick',
    tickGroup: 'income_band',
    tickMode: 'single',
    tickOptionLabel: '₦500k – ₦1.5M',
    page: 1,
    x: 294,
    y: 166,
    w: 15,
    h: 15,
    section: 4,
    label: 'Income Band — ₦500k – ₦1.5M',
    labelPidgin: 'Income — ₦500k – ₦1.5M',
  },
  {
    id: 'inc_exec',
    type: 'tick',
    tickGroup: 'income_band',
    tickMode: 'single',
    tickOptionLabel: 'Above ₦1.5M',
    page: 1,
    x: 432,
    y: 166,
    w: 15,
    h: 15,
    section: 4,
    label: 'Income Band — Above ₦1.5M',
    labelPidgin: 'Income — Above ₦1.5M',
  },

  // Section 5: Account Services & Channels (multi-choice tick group)
  {
    id: 'svc_debit',
    type: 'tick',
    tickGroup: 'services',
    tickMode: 'multi',
    tickOptionLabel: 'Debit Card (Mastercard)',
    page: 1,
    x: 34,
    y: 258,
    w: 15,
    h: 15,
    section: 5,
    label: 'Service — Debit Card',
    labelPidgin: 'Service — ATM Debit Card',
  },
  {
    id: 'svc_mobile',
    type: 'tick',
    tickGroup: 'services',
    tickMode: 'multi',
    tickOptionLabel: 'Mobile Banking App',
    page: 1,
    x: 214,
    y: 258,
    w: 15,
    h: 15,
    section: 5,
    label: 'Service — Mobile App',
    labelPidgin: 'Service — Mobile App',
  },
  {
    id: 'svc_sms',
    type: 'tick',
    tickGroup: 'services',
    tickMode: 'multi',
    tickOptionLabel: 'SMS Transaction Alerts',
    page: 1,
    x: 394,
    y: 258,
    w: 15,
    h: 15,
    section: 5,
    label: 'Service — SMS Alerts',
    labelPidgin: 'Service — SMS Alert',
  },
  {
    id: 'svc_cheque',
    type: 'tick',
    tickGroup: 'services',
    tickMode: 'multi',
    tickOptionLabel: 'Cheque Book',
    page: 1,
    x: 34,
    y: 290,
    w: 15,
    h: 15,
    section: 5,
    label: 'Service — Cheque Book',
    labelPidgin: 'Service — Cheque Book',
  },
  {
    id: 'svc_ussd',
    type: 'tick',
    tickGroup: 'services',
    tickMode: 'multi',
    tickOptionLabel: 'USSD Banking (*822#)',
    page: 1,
    x: 214,
    y: 290,
    w: 15,
    h: 15,
    section: 5,
    label: 'Service — USSD (*822#)',
    labelPidgin: 'Service — USSD (*822#)',
  },

  // Section 6: Declaration & Customer Signature
  {
    id: 'signature',
    type: 'signature',
    page: 1,
    x: 34,
    y: 472,
    w: 274,
    h: 64,
    section: 6,
    label: 'Customer Signature',
    labelPidgin: 'Your Signature',
    placeholderSuggestion: 'Adaeze Okafor',
  },
  {
    id: 'sign_date',
    type: 'cells',
    cellFormat: 'date',
    cellCount: 8,
    page: 1,
    x: 336,
    y: 494,
    w: 225,
    h: 30,
    section: 6,
    label: 'Date Signed',
    labelPidgin: 'Date Signed',
    placeholderSuggestion: '30/11/2026',
  },
];

// -------- Smart Answer Parsers --------

function parseDateToDigits(raw: string): string {
  const clean = raw.trim();
  const digitsOnly = clean.replace(/\D/g, '');
  if (digitsOnly.length === 8) return digitsOnly;

  const months: Record<string, string> = {
    jan: '01', january: '01',
    feb: '02', february: '02',
    mar: '03', march: '03',
    apr: '04', april: '04',
    may: '05',
    jun: '06', june: '06',
    jul: '07', july: '07',
    aug: '08', august: '08',
    sep: '09', sept: '09', september: '09',
    oct: '10', october: '10',
    nov: '11', november: '11',
    dec: '12', december: '12',
  };

  const wordMatch = clean.match(/(\d{1,2})(?:st|nd|rd|th)?\s+([a-zA-Z]+)[,\s]+(\d{4})/);
  if (wordMatch) {
    const dd = wordMatch[1].padStart(2, '0');
    const mm = months[wordMatch[2].toLowerCase()] ?? '01';
    const yyyy = wordMatch[3];
    return `${dd}${mm}${yyyy}`;
  }

  const slashMatch = clean.match(/(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{2,4})/);
  if (slashMatch) {
    const dd = slashMatch[1].padStart(2, '0');
    const mm = slashMatch[2].padStart(2, '0');
    const yyyy = slashMatch[3].length === 2 ? `19${slashMatch[3]}` : slashMatch[3];
    return `${dd}${mm}${yyyy}`;
  }

  return digitsOnly.slice(0, 8).padEnd(8, '0');
}

function parseAccountType(raw: string): Act[] {
  const lower = raw.toLowerCase();
  let chosen = 'acct_savings';
  if (lower.includes('current')) chosen = 'acct_current';
  else if (lower.includes('dom') || lower.includes('usd') || lower.includes('dollar')) chosen = 'acct_domiciliary';
  else if (lower.includes('student') || lower.includes('youth')) chosen = 'acct_student';
  return [[chosen, true]];
}

function parseFullName(raw: string): Act[] {
  const trimmed = raw.trim().replace(/\s+/g, ' ');
  const tokens = trimmed.split(' ');
  const acts: Act[] = [];

  const titleMap: Record<string, string> = {
    mr: 'title_mr',
    'mr.': 'title_mr',
    mrs: 'title_mrs',
    'mrs.': 'title_mrs',
    ms: 'title_ms',
    'ms.': 'title_ms',
    miss: 'title_ms',
    dr: 'title_dr',
    'dr.': 'title_dr',
    chief: 'title_chief',
  };

  let startIdx = 0;
  const firstLower = tokens[0]?.toLowerCase() ?? '';
  if (titleMap[firstLower]) {
    acts.push([titleMap[firstLower], true]);
    startIdx = 1;
  } else {
    acts.push(['title_mrs', true]);
  }

  const nameParts = tokens.slice(startIdx);
  if (nameParts.length >= 3) {
    // Format: First Other Surname (e.g., "Mrs Adaeze Chidinma Okafor")
    const first = nameParts[0];
    const surname = nameParts[nameParts.length - 1];
    const other = nameParts.slice(1, -1).join(' ');
    acts.push(['surname', surname]);
    acts.push(['first_name', first]);
    acts.push(['other_names', other]);
  } else if (nameParts.length === 2) {
    acts.push(['surname', nameParts[1]]);
    acts.push(['first_name', nameParts[0]]);
    acts.push(['other_names', '—']);
  } else if (nameParts.length === 1) {
    acts.push(['surname', nameParts[0]]);
    acts.push(['first_name', nameParts[0]]);
  }

  return acts;
}

/**
 * The words the form's ID options are named with, so an answer that says "Voter's Card" or
 * "Int'l Passport" ticks that box rather than falling back to NIN.
 */
const idTypeWords = new Set(['card', 'id', 'intl', 'int', 'documents', 'document']);

function idTypeNames(raw: string, optionLabel: string): boolean {
  const words = optionLabel
    .toLowerCase()
    .replace(/[^a-z0-9' ]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 2 && w !== 'card' && w !== 'national');
  const answer = ` ${raw.toLowerCase().replace(/[^a-z0-9' ]/g, ' ').replace(/\s+/g, ' ')} `;
  return words.length > 0 && words.every((w) => answer.includes(w));
}

function parseIdDetails(raw: string): Act[] {
  const lower = raw.toLowerCase();
  let chosen = 'id_nin';
  if (lower.includes('passport')) chosen = 'id_passport';
  else if (lower.includes('driver') || lower.includes('licence') || lower.includes('license')) chosen = 'id_drivers';
  else if (lower.includes('voter')) chosen = 'id_voters';
  // The form's own words for each means of ID ("National ID (NIN)", "Int'l Passport", "Voter's
  // Card"): an answer that names the form's option ticks that option, whatever its spelling.
  else {
    const named = BANK_FORM_FIELDS.filter(
      (f) => f.tickGroup === 'id_type' && f.tickOptionLabel && idTypeNames(raw, f.tickOptionLabel)
    );
    if (named.length === 1) chosen = named[0].id;
  }

  const idMatch = raw.match(/[A-Z0-9]{6,15}/gi);
  const filtered = (idMatch ?? []).filter(
    (t) =>
      !['passport', 'national', 'drivers', 'licence', 'license', 'voters'].includes(t.toLowerCase()) &&
      !idTypeWords.has(t.toLowerCase())
  );
  const idNum = filtered[filtered.length - 1] ?? '58492013764';

  return [
    [chosen, true],
    ['id_number', idNum.toUpperCase()],
  ];
}

function parseContactAddress(raw: string): Act[] {
  const parts = raw.split(',').map((p) => p.trim()).filter(Boolean);
  const phoneMatch = raw.match(/(?:\+?234|0)\s*\d[\d\s-]{8,12}/);
  const emailMatch = raw.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i);

  const phoneDigits = (phoneMatch?.[0] ?? '08034128891')
    .replace(/\D/g, '')
    .replace(/^234/, '0')
    .slice(0, 11);

  const email = emailMatch?.[0] ?? 'adaeze.okafor@mail.ng';

  const remaining = parts.filter((p) => {
    if (phoneMatch && p.includes(phoneMatch[0].trim())) return false;
    if (emailMatch && p.includes(emailMatch[0])) return false;
    return true;
  });

  const address = remaining[0] ?? '18 Bode Thomas Street';
  const city = remaining[1] ?? 'Surulere';
  const state = remaining[2] ?? 'Lagos';

  return [
    ['phone', phoneDigits],
    ['email', email],
    ['address', remaining.length > 2 ? `${address}, ${city}` : address],
    ['city', city],
    ['state', state],
  ];
}

function parseIncomeAndDeposit(raw: string): Act[] {
  const lower = raw.toLowerCase();
  // Remove commas inside formatted numbers (e.g., 50,000 -> 50000) before splitting on commas
  const normalizedCommas = raw.replace(/(\d),(\d{3})\b/g, '$1$2');
  const parts = normalizedCommas.split(',').map((p) => p.trim()).filter(Boolean);
  const occupation = parts[0] && !parts[0].includes('₦') ? parts[0] : 'Clinical Pharmacist';

  let incomeField = 'inc_high';
  if (lower.includes('under') || lower.includes('below') || lower.includes('100k')) {
    incomeField = 'inc_low';
  } else if (lower.includes('150') && lower.includes('500') && !lower.includes('1.5')) {
    incomeField = 'inc_mid';
  } else if (lower.includes('above') || lower.includes('2m') || lower.includes('over')) {
    incomeField = 'inc_exec';
  } else if (lower.includes('500') || lower.includes('1.5')) {
    incomeField = 'inc_high';
  }

  // Last amount-looking token is opening deposit
  const lastPart = parts[parts.length - 1] ?? normalizedCommas;
  const depositDigits = lastPart.replace(/[^\d]/g, '') || '50000';

  return [
    ['occupation', occupation],
    [incomeField, true],
    ['opening_deposit', depositDigits.slice(0, 8)],
  ];
}

function parseServices(raw: string): Act[] {
  const lower = raw.toLowerCase();
  const acts: Act[] = [];
  if (lower.includes('debit') || lower.includes('card') || lower.includes('atm')) {
    acts.push(['svc_debit', true]);
  }
  if (lower.includes('mobile') || lower.includes('app')) {
    acts.push(['svc_mobile', true]);
  }
  if (lower.includes('sms') || lower.includes('alert')) {
    acts.push(['svc_sms', true]);
  }
  if (lower.includes('cheque') || lower.includes('check')) {
    acts.push(['svc_cheque', true]);
  }
  if (lower.includes('ussd') || lower.includes('822')) {
    acts.push(['svc_ussd', true]);
  }
  if (acts.length === 0) {
    acts.push(['svc_debit', true], ['svc_mobile', true], ['svc_sms', true]);
  }
  return acts;
}

export const BANK_FORM_STEPS: FormStep[] = [
  {
    id: 'step_account_type',
    section: 1,
    promptEn: 'Which account would you like to open today?',
    promptPidgin: 'Which account you wan open today?',
    suggestionEn: 'Savings account',
    suggestionPidgin: 'Savings account',
    fieldIds: ['acct_savings', 'acct_current', 'acct_domiciliary', 'acct_student'],
    primaryFieldId: 'acct_savings',
    parseAnswer: (raw) => parseAccountType(raw),
  },
  {
    id: 'step_full_name',
    section: 2,
    promptEn: 'What is your full name, including your title?',
    promptPidgin: 'Wetin be your full name with your title?',
    suggestionEn: 'Mrs Adaeze Chidinma Okafor',
    suggestionPidgin: 'Mrs Adaeze Chidinma Okafor',
    fieldIds: ['title_mrs', 'surname', 'first_name', 'other_names'],
    primaryFieldId: 'title_mrs',
    parseAnswer: (raw) => parseFullName(raw),
  },
  {
    id: 'step_dob',
    section: 2,
    promptEn: 'What is your date of birth?',
    promptPidgin: 'Which day dem born you?',
    suggestionEn: '14 March 1991',
    suggestionPidgin: '14 March 1991',
    fieldIds: ['dob'],
    primaryFieldId: 'dob',
    parseAnswer: (raw) => [['dob', parseDateToDigits(raw)]],
  },
  {
    id: 'step_bvn',
    section: 2,
    promptEn: "Share your 11-digit BVN. I'll keep it private and never read it aloud.",
    promptPidgin: 'Give me your 11-digit BVN. I go keep am private, I no go call am loud.',
    suggestionEn: '22481905317',
    suggestionPidgin: '22481905317',
    fieldIds: ['bvn'],
    primaryFieldId: 'bvn',
    sensitive: true,
    parseAnswer: (raw) => [['bvn', raw.replace(/\D/g, '').slice(0, 11) || '22481905317']],
  },
  {
    id: 'step_id',
    section: 2,
    promptEn: 'Which ID do you have with you, and what is the number?',
    promptPidgin: 'Which ID card you carry come, and wetin be di number?',
    suggestionEn: 'NIN 58492013764',
    suggestionPidgin: 'NIN 58492013764',
    fieldIds: ['id_nin', 'id_number'],
    primaryFieldId: 'id_nin',
    parseAnswer: (raw) => parseIdDetails(raw),
  },
  {
    id: 'step_contact',
    section: 3,
    promptEn: 'What is your mobile number, email, and home address?',
    promptPidgin: 'Wetin be your phone number, email, and house address?',
    suggestionEn: '0803 412 8891, adaeze.okafor@mail.ng, 18 Bode Thomas St, Surulere, Lagos',
    suggestionPidgin: '0803 412 8891, adaeze.okafor@mail.ng, 18 Bode Thomas St, Surulere, Lagos',
    fieldIds: ['phone', 'email', 'address', 'city', 'state'],
    primaryFieldId: 'phone',
    parseAnswer: (raw) => parseContactAddress(raw),
  },
  {
    id: 'step_income',
    section: 4,
    promptEn: 'What is your occupation, monthly income band, and opening deposit?',
    promptPidgin: 'Which work you dey do, your monthly income, and opening deposit?',
    suggestionEn: 'Clinical Pharmacist, ₦500k – ₦1.5M, ₦50,000',
    suggestionPidgin: 'Clinical Pharmacist, ₦500k – ₦1.5M, ₦50,000',
    fieldIds: ['occupation', 'inc_high', 'opening_deposit'],
    primaryFieldId: 'occupation',
    parseAnswer: (raw) => parseIncomeAndDeposit(raw),
  },
  {
    id: 'step_services',
    section: 5,
    promptEn: 'Which banking services would you like on this account?',
    promptPidgin: 'Which bank service you want for dis account?',
    suggestionEn: 'Debit card, mobile app and SMS alerts',
    suggestionPidgin: 'Debit card, mobile app and SMS alert',
    fieldIds: ['svc_debit', 'svc_mobile', 'svc_sms'],
    primaryFieldId: 'svc_debit',
    parseAnswer: (raw) => parseServices(raw),
  },
  {
    id: 'step_signature',
    section: 6,
    promptEn: "Ready to sign? Say your name or tap below to sign today's form.",
    promptPidgin: 'You ready to sign? Call your name or tap below to sign today form.',
    suggestionEn: 'Adaeze Okafor',
    suggestionPidgin: 'Adaeze Okafor',
    fieldIds: ['signature', 'sign_date'],
    primaryFieldId: 'signature',
    parseAnswer: (raw, currentValues: FormValues) => {
      const signedName =
        raw.trim() ||
        `${String(currentValues.first_name ?? 'Adaeze')} ${String(currentValues.surname ?? 'Okafor')}`.trim();
      return [
        ['signature', signedName],
        ['sign_date', '30112026'],
      ];
    },
  },
];

export const BANK_FORM_DEFINITION: FormDefinition = {
  id: 'meridian-personal-ao-01',
  title: 'Personal Account Opening Form',
  subtitle: 'Meridian Trust Bank PLC',
  formCode: 'FORM MTB-AO-01',
  kind: 'bank-drawn',
  pageWidth: A4_WIDTH,
  pageHeight: A4_HEIGHT,
  pageCount: 2,
  fields: BANK_FORM_FIELDS,
  steps: BANK_FORM_STEPS,
};

export function parseSingleFieldCorrection(field: FormField, rawInput: string): Act {
  const trimmed = rawInput.trim();
  if (field.type === 'cells') {
    if (field.cellFormat === 'date') {
      return [field.id, parseDateToDigits(trimmed)];
    }
    if (field.cellFormat === 'bvn' || field.cellFormat === 'phone') {
      const digits = trimmed.replace(/\D/g, '').slice(0, field.cellCount ?? 11);
      return [field.id, digits];
    }
    if (field.cellFormat === 'amount') {
      const digits = trimmed.replace(/[^\d]/g, '').slice(0, field.cellCount ?? 8);
      return [field.id, digits];
    }
  }
  return [field.id, trimmed];
}
