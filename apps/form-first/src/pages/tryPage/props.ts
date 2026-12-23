// What the form screen is given: its props, and what each one is for.
import type { ReactNode } from 'react';
import type { AnswerGuard } from '../../lib/secrets';
import type { ListenPref } from '../../lib/onDeviceListening';
import type { NumbersVoice } from '../../lib/numbersVoice';
import type { AnswerUnderstander, ConfirmedForm, Language } from '../../types/form';

export interface TryPageProps {
  /** Set when this screen is mounted directly inside the kiosk React tree. */
  formId?: string;
  /** The kiosk can hand an uploaded form directly across in the same React tree. */
  initialForm?: unknown;
  /** Keep the visitor's language choice when the kiosk hands the form over. */
  initialLanguage?: Language;
  /** Fit inside an embedded stage instead of taking over the browser viewport. */
  embedded?: boolean;
  /** Keep the automatic landing-page walkthrough silent; it supplies its own audio bed. */
  silent?: boolean;
  /** Keep both A4 pages visible while the embedded landing walkthrough fills the form. */
  fitWholeForm?: boolean;
  /** A bundled practice run: answer locally and do not call the hosted understanding service. */
  localOnly?: boolean;
  /** The kiosk's own check for a secret in an answer (PIN, OTP, password, card code). When it refuses,
   *  nothing is written, kept or sent, and `line` is the one kind line shown. Without it, a plain
   *  built-in check is used. */
  guard?: AnswerGuard;
  /** The kiosk's own reader of an answer: dates, amounts, phone numbers, emails, names and ticks, in
   *  English and Pidgin. Without it, an answer is written as it was said (today's behaviour). With
   *  it, a sentence is never written into a short box: the reader first, then the hosted service
   *  (not in a practice run), then the question again in simpler words. */
  understand?: AnswerUnderstander;
  /** Called once, when the customer says yes to the read-back: the boxes as they stand, which were
   *  corrected, and when. Never the conversation. Without it, the screen ends as it always did. */
  onConfirmed?: (result: ConfirmedForm) => void;
  /** Called once for each form, when its first answer is written (never for a form that failed to open,
   *  or one left before any answer). "New Form" after a finished form is a new form: it calls again at
   *  its first answer. The kiosk counts a demo here. */
  onFormStarted?: () => void;
  /** Called when "New Form" starts another form after a finished one. */
  onNewForm?: () => void;
  /** After a finished form, "New Form" starts another. Set false when the kiosk has none to give: the
   *  button then says "Done" and leaves. Default true. */
  canFillAnother?: boolean;
  /** The last line once confirmed, for a kiosk that knows whether the form really went anywhere.
   *  With `onConfirmed` and no line, the screen claims nothing beyond "confirmed". */
  confirmedLine?: string;
  /** Returning to the kiosk is a state change, not a browser navigation. */
  onExit?: () => void;
  /** Assisa's voice is on. The kiosk's own voice setting is passed here so that one choice rules both;
   *  without it the screen keeps the choice itself. Off, she is silent (no voice service is asked) and the screen is captions only. It never stops her listening. */
  voiceOn?: boolean;
  /** The visitor turned Assisa's voice off or on from the form screen. */
  onVoiceOnChange?: (on: boolean) => void;
  /** Her recorded voice for the customer's own numbers (BVN, NIN, phone, account). With it, she says a number
   *  back by its last four as soon as it is on the form, and again in "Read it to me", made on the device with
   *  no request. Without it, they are only shown on the screen. */
  numbersVoice?: NumbersVoice;
  /** The app really is in Bank Privacy Mode. Otherwise the menu says plainly where the voice goes. */
  privacyMode?: boolean;
  /** Where the customer's voice is turned into words. 'cloud' (the default): OpenAI. 'on-device' (the
   *  bank's kiosk in Bank Privacy Mode): on this tablet only. Then no audio and no words are sent to any
   *  service, the hosted understanding service is never asked, and if listening cannot be had (no model,
   *  too slow) the screen turns to typing. It never falls back to the cloud. The menu says the voice
   *  stays on the tablet only in this mode. 'auto' (the public demo): the cloud until this device proves it can
   *  listen for itself (a graphics card, enough memory, the model ready in time, one second of silence heard
   *  quickly), then the device, and the cloud again if the device fails or is too slow. The menu says which is
   *  in use, and never "Bank Privacy Mode". Understanding an answer is unchanged. */
  listen?: ListenPref;
  /** Hands-free conversation (the kiosk): after Assisa asks, listening opens by itself, the end of the
   *  answer is heard and goes in with no tap, and the customer can talk over her. Without it (the
   *  landing film, `/form-first/try`) the microphone only ever opens when it is tapped. */
  handsFree?: boolean;
  /** Someone is at the screen: called when Assisa speaks (while she does), an answer is heard or typed, a box is
   *  tapped, and when hands-free hears speech. `reading` is true while the read-back is open (the customer reads
   *  slowly and quietly there). The kiosk uses it to tell a customer who walked away from one who is there: it
   *  never carries what was said or written. */
  onActivity?: (state?: { reading: boolean }) => void;
  /** The /try demo's own layout: the host's bar goes above the form screen, her line sits under it with "Back to the start",
   *  and the answer bar and settings sheet take the design's sizes (no progress strip, no fade over the form, no Exit in the
   *  sheet). Without it the screen keeps its own layout (the branch kiosk, the landing film, `/form-first/try`); the answer bar's
   *  states, the settings sheet's look and the label on the cursor's edge are the same on every screen. */
  topBar?: ReactNode | ((bar: TopBarContext) => ReactNode);
}

/** What the form screen tells the host's bar, so a language button in the bar (a tablet or a phone) shows the language on
 *  the form and changes it. */
export interface TopBarContext {
  language: Language;
  onLanguageChange: (language: Language) => void;
}
