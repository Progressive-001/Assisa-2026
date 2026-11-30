export type Language = 'en' | 'pcm';

export type ThemeMode = 'light' | 'dark';

export type FieldType = 'text' | 'textarea' | 'cells' | 'tick' | 'signature';

export type CellFormat = 'date' | 'bvn' | 'phone' | 'amount';

export interface FormField {
  id: string;
  type: FieldType;
  page: number; // 0-indexed page number
  x: number;
  y: number;
  w: number;
  h: number;
  section: number;
  label: string;
  labelPidgin?: string;
  cellFormat?: CellFormat;
  cellCount?: number;
  align?: 'left' | 'right';
  prefix?: string;
  tickGroup?: string;
  tickMode?: 'single' | 'multi';
  tickOptionLabel?: string;
  sensitive?: boolean;
  placeholderSuggestion?: string;
}

export interface Point {
  x: number;
  y: number;
}

export interface FieldGeometry {
  fieldId: string;
  page: number;
  rect: { x: number; y: number; w: number; h: number };
  tip: Point;
}

export type FieldValue = string | boolean;

export type FormValues = Record<string, FieldValue>;

export type Act = readonly [fieldId: string, value: FieldValue];

export interface FormStep {
  id: string;
  section: number;
  promptEn: string;
  promptPidgin: string;
  suggestionEn: string;
  suggestionPidgin: string;
  fieldIds: string[];
  primaryFieldId: string;
  sensitive?: boolean;
  parseAnswer: (rawInput: string, currentValues: FormValues) => Act[];
}

export interface UploadedPdfData {
  fileName: string;
  pageCount: number;
  pageDimensions: Array<{ width: number; height: number }>;
  pdfBytes: Uint8Array;
}

/** A page of a form that is not the drawn bank form: the page as a picture.
 *
 *  The app's own upload takes a PDF and draws its pages with pdf.js (pdfFormLoader.ts). A form that
 *  was read somewhere else — the kiosk's reading of a bank's published form, or of a visitor's own
 *  upload — arrives as the picture of each page instead: an SVG the reading served, or an image of
 *  the page. Both are fitted to the page's box, which is where the answers are written. */
export type PageDrawing =
  | { kind: 'svg'; svg: string }
  | { kind: 'image'; url: string };

export interface FormDefinition {
  id: string;
  title: string;
  subtitle: string;
  formCode: string;
  kind: 'bank-drawn' | 'uploaded-pdf';
  pageWidth: number;
  pageHeight: number;
  pageCount: number;
  fields: FormField[];
  steps: FormStep[];
  pdfData?: UploadedPdfData;
  /** The pages as pictures, when the form did not come from this app's own PDF upload. */
  drawings?: PageDrawing[];
}

export type ChoreographyPhase =
  | 'asking'
  | 'performing'
  | 'readback'
  | 'choosing_correction'
  | 'correcting'
  | 'confirmed';

export type ReturnTarget =
  | { phase: 'asking'; stepIndex: number }
  | { phase: 'readback' };

export interface TimedAct {
  index: number;
  act: Act;
  field: FormField;
  moveStartMs: number;
  moveEndMs: number;
  writeStartMs: number;
  writeEndMs: number;
}

export interface ChoreographyState {
  phase: ChoreographyPhase;
  stepIndex: number;
  activeFieldId: string | null;
  writingFieldId: string | null;
  pendingActs: Act[];
  pendingActIndex: number;
  values: FormValues;
  animatedFieldIds: Record<string, number>; // nonce to trigger write animation cleanly
  correctedFieldIds: string[];
  correctionFieldId: string | null;
  returnTo: ReturnTarget | null;
  confirmedAt: string | null;
  lastErrorKey: 'need_plain_yes' | null;
}

/**
 * StaffSubmissionRecord — STRICTLY NO CONVERSATION DATA.
 * Staff see only the filled form values, which fields the customer corrected,
 * and when and that the customer confirmed.
 */
export interface StaffSubmissionRecord {
  id: string;
  formId: string;
  formTitle: string;
  formCode: string;
  values: FormValues;
  fieldLabels: Record<string, string>;
  sensitiveFieldIds: string[];
  correctedFieldIds: string[];
  confirmed: boolean;
  confirmedAt: string;
  language: Language;
}
