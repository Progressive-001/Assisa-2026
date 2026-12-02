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
  /** The form says this detail must be filled in. Unknown (undefined) is never reported as missing. */
  required?: boolean;
  /** For a tick box: the name of the whole detail it belongs to ("Gender"), not just its option. */
  groupLabel?: string;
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
  /** The detail's own name as printed ("Date of birth"), for the line that offers to carry on. */
  label?: string;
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
  /** Steps the customer chose to skip: not asked again, though their boxes stay empty. */
  skippedStepIds: string[];
  /** After a box was answered out of order: stepIndex is the first unanswered one, and Assisa is
   *  offering to carry on from it. */
  resumeOffer: boolean;
  confirmedAt: string | null;
  lastErrorKey: 'need_plain_yes' | 'required_missing' | null;
}
