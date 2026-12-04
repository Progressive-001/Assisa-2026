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
  /** What the form says this detail is (date, phone, money, account, email, name, choice, text,
   *  address, longtext...). A short answer is never written as a whole sentence. */
  kind?: string;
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

/** What the kiosk's own reading of an answer gives back for a box: text for a written box, `true`
 *  or `false` for one tick box, the options said (by their printed words) for a group of tick boxes.
 *  `unsure`: it is a guess, so the customer is asked once whether it is right. */
export interface Understood {
  value: string | boolean | string[] | null;
  unsure?: boolean;
  /** The words of the answer this reading came from ("28 november"), so that the same words are not
   *  read again for another box of the same question. */
  used?: string;
}

/** The kiosk hands this to the screen: read what was said for this box, or nothing if it cannot. */
export type AnswerUnderstander = (field: FormField, text: string, language: Language) => Understood | null;

/** What the customer confirmed: the boxes as they stand, which were corrected, and when. Never the
 *  conversation: no words they said are in it. */
export interface ConfirmedForm {
  /** The form that was actually filled in (the visitor may have switched form on the screen). */
  formId: string;
  /** The language in use when the customer said yes (not only the one they started in). */
  language: Language;
  values: Record<string, FieldValue>;
  /** Boxes that already held an answer and were changed. Never a box answered for the first time. */
  correctedFieldIds: string[];
  /** Private boxes (a BVN, a NIN) the customer chose to give to staff instead of entering. */
  forStaffFieldIds: string[];
  /** How the answers were really given: said aloud, typed or tapped, or both. Never what was said. */
  how: AnswerHow;
  /** How many answers were given on the screen. A count only: never what was said or typed. */
  answers: number;
  confirmedAt: string;
}

/** How a customer gave their answers on this screen. */
export type AnswerHow = 'voice' | 'text' | 'both';

/** When a step is asked: `fieldId` is an earlier detail's id (for a group of tick boxes, the group's id).
 *  `is`: its answer holds these words (for ticks, the words of a ticked option). `filled`: it has been
 *  answered at all. A step whose condition is not met is passed over and its boxes stay empty. */
export interface AskWhen {
  fieldId: string;
  is?: string;
  filled?: boolean;
}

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
  /** The same question in simpler words, asked again when an answer was not understood. */
  simplerEn?: string;
  simplerPidgin?: string;
  /** Asked only when this holds on the answers so far. Absent: always asked. */
  askWhen?: AskWhen;
  /** The first box of a later row of a table ("Any other item?"). A no (or "that's all") skips it and so ends
   *  the table; a bare yes asks `askEn` / `askPcm` ("What is the item?") instead of being written. */
  another?: { askEn: string; askPcm: string };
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
  /** What Assisa says before the first question: what the form is, what it is for, how long it takes.
   *  Holds no customer words. Absent: she goes straight to the first question. */
  intro?: FormIntro;
}

/** The introduction to a form, in each language. */
export interface FormIntro {
  en: string;
  pcm: string;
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
  /** Answers that came in while Assisa was writing, each tied to the question it was given for. They
   *  are applied to that question once the writing is done, never to whichever one is open then. */
  queued: QueuedAnswer[];
  /** Private boxes the customer chose to give to staff instead of entering. */
  forStaffFieldIds: string[];
  /** A guess waiting for the customer's yes: what Assisa heard, written only if they say yes. */
  check: PendingCheck | null;
  confirmedAt: string | null;
  lastErrorKey: 'need_plain_yes' | 'required_missing' | 'not_understood' | 'guess_rejected' | 'which_one' | null;
}

export interface PendingCheck {
  /** What would be written. */
  acts: Act[];
  /** What Assisa says she heard ("05/06/1990"). */
  shown: string;
  /** Set when the guess was for a box being corrected (not the box being asked). */
  correctionFieldId: string | null;
}

/** The box (and its step) a spoken or typed answer is for. */
export interface AnswerTarget {
  /** The box being answered (the first still empty one of a step that has several). */
  field: FormField;
  step: FormStep | undefined;
  /** A box tapped to be corrected, not the question being asked. */
  correcting: boolean;
  /** The answer is to the offer to carry on, read as an answer for the step it offers. */
  offered?: boolean;
}

/** What was understood, ready to be written. `unsure`: check it once first. */
export interface AnswerReading {
  acts: Act[];
  shown: string;
  unsure: boolean;
}

/** What the customer's answer turned out to be, before it is applied to the state. `slot` is the
 *  question that was on the screen when it was given (see `slotOf`). */
export type Resolved =
  | { kind: 'plain'; slot: string }
  | { kind: 'yes'; slot: string }
  | { kind: 'rejected'; slot: string }
  | { kind: 'read'; slot: string; target: AnswerTarget; reading: AnswerReading | null };

export interface QueuedAnswer {
  raw: string;
  resolved: Resolved;
}
