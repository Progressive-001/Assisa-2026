# The form screen: apps/form-first

The form-first screen is the bank's form as the whole screen. A visitor sees the form on paper, a caption
from Assisa above it and a typing box below it, and Assisa's cursor writing each answer where it belongs.
It is its own app (`apps/form-first`, workspace name `vite-react-ts`), with its own build and Tailwind
styles. The staff app mounts it, and it is also served on its own.

There is no chat on this screen. Staff never see the conversation: they see the filled form.

## How a visitor gets there

`/try` on the staff app is the kiosk in demo mode:

1. **The welcome** (`KioskB.tsx`, `KioskDemo.tsx`). The visitor picks English or Pidgin.
2. **The tiles**: "What did you come for?". A money problem, opening an account, the bank's other forms,
   or an upload of the visitor's own form.
3. **The situation picker** (a money problem only): four made-up situations, or "Use my own words".
   Opening an account and the other forms go straight to their form.
4. **The form screen** (`TryPage.tsx`), for the form chosen. The staff app hands the form over in the
   same React tree (`features/guest/formFirst.ts`, `formFirstForm.ts` translate it). A choice with no
   form of its own opens the account form drawn in this app (`data/bankForm.ts`).

The screen is also used with no props at `/form-first/try` and by the landing film (`KioskReal`). With no
props it opens the drawn account form and behaves as it always did.

## What the staff app gives the screen

All optional. Without a prop, the screen does what it did before.

| Prop | What it does |
| --- | --- |
| `formId`, `initialForm`, `initialLanguage` | The form chosen, already read, and the visitor's language |
| `guard` | The kiosk's check for a secret in an answer. A PIN, OTP, password or card code is refused: nothing is written, kept or sent |
| `understand` | The kiosk's reader (dates, amounts, phones, emails, names, ticks, in English and Pidgin). A sentence is never written into a short box |
| `onConfirmed` | Called once when the customer says yes to the read-back: the boxes, which were corrected, which were left for staff, how the answers were given (`how`: voice, text or both), how many answers (`answers`, a count), and when. Never what was said |
| `confirmedLine` | The last line, when the kiosk knows the form did not go anywhere |
| `onExit` | Leaving is a state change in the kiosk, not a page load |
| `voiceOn`, `onVoiceOnChange` | Assisa's voice. Shared with the kiosk's voice setting (`sound`) so one choice rules both |
| `numbersVoice` | Assisa's recorded voice for the customer's own BVN, NIN, phone and account number: each is said back by its last four when it is written, and again in "Read it to me". Joined on the device with no request. Without it, they are only shown: "Read it to me" asks the customer to check them on the screen |
| `privacyMode` | Show "Bank Privacy Mode" in the menu only when the app really is in it. Otherwise it says where the voice goes |
| `listen` | `'cloud'` (default), `'on-device'`, or `'auto'` (the public demo: see "On this device if it can" below). The kiosk passes `'on-device'` whenever Bank Privacy Mode is on **or not known yet** (`useListenMode`, `mustStayOnDevice()`). Then the voice is turned into words on the tablet, and no audio and no words go to any service (see "Listening on the tablet" below) |
| `onActivity` | Someone is at the screen: called while Assisa speaks (every few seconds, for two minutes at most), from the moment speech is heard until its answer is in (a recording being turned into words, then understood: every 5 s, two minutes at most for one answer), when speech is heard, an answer is heard or typed, a box is tapped, and when the read-back opens (`reading`). Never what was said. The kiosk uses it to tell a customer who walked away from one who is there |
| `topBar` | The /try demo's own layout. A node drawn at the top of the screen (the staff app's `FormTopBar`: the welcome's bar without the language switch), with her line under it and a "Back to the start" link. Also turns on the design's answer bar (460px, the status inside it), the settings sheet with only the board's rows ("Read it to me" is the one switch for her voice; no Exit row, since Exit is in the bar) and the voice note "Voice is off. Read the question at the top."; and turns off the progress strip and the fades over the form. The page is one at a time, 820 wide (the screen's width less 40px each side on a tablet), centred, its top 44px under her line, and the camera only moves it up and down (`lib/fitCamera.ts`); a form of more than one page has a strip of pages (`components/PageStrip.tsx`) and the page slides up when she moves to the next. A long line of hers wraps to two centred lines. Without it the screen is as it always was |
| `handsFree` | The kiosk only. Listening opens by itself after each question, ends when the customer stops, and the customer can talk over her. Absent, the mic only opens when tapped |
| `localOnly`, `silent`, `embedded`, `fitWholeForm` | A practice run with no hosted call; no sound; fitted inside a stage (the landing film; `fitWholeForm` is for a walkthrough that shows both pages) |

## Listening on the tablet (Bank Privacy Mode)

With `listen="on-device"` the recording is turned into words by the staff app's own on-device listening
(Whisper in a background thread: `S/src/features/voice/stt/whisperClient.ts`, `whisper.worker.ts`), through
the same `startVoiceCapture` and hands-free as the cloud mode. The form screen carries none of that code:
`S/src/features/guest/formFirstListening.ts` hands it over (`provideOnDeviceListening`), and it is loaded
only when this mode first needs it. In this mode:

- No `/api/` call carries audio or a transcript, the guest marker of a cloud request is never set, and the
  hosted understanding service (`/api/understand`) is never asked, for a spoken or a typed answer. Only the
  kiosk's own readers (`understand`) read it. If they cannot, the question is asked again, as always.
- The model loads once for the page, in the background, as soon as the form screen opens (after the Start
  tap), from this app's own server (`OWN_MODEL`, `/models/...`) and nothing else: never Hugging Face, never a
  CDN. While the first question waits for it, one small line says "Getting listening ready…". Nothing is
  recorded until it is known whether the model could be had.
- If the model is missing or fails to load, or the tablet is too slow (`slowOnDevice`: two answers in a row
  that took too long), the screen turns to typing for the rest of the visit, with one line: "Listening isn't
  available on this tablet; please type." It never falls back to the cloud.
- **Pidgin.** The model (`whisper-base.en`) is English only. In Pidgin it still listens, because Pidgin
  shares much of English, but it follows it less well. If two spoken answers in a row are not understood,
  the screen suggests typing. **A multilingual model is needed for proper Pidgin.** Until one is in place
  and measured (below), do not claim that Bank Privacy Mode follows Pidgin by voice.
- The menu says "Bank Privacy Mode: your voice stays on this tablet" only in this mode.
- **Where it is mounted.** The signed-in branch kiosk mounts the form screen in its own React tree
  (`S/src/ui/screens/KioskFormFirst.tsx`, from `KioskScreen.tsx`), the same way the demo does, so `listen`, `guard`
  and `understand` reach it. On a signed-in tablet "not known yet" (the status call has not answered, or failed) means
  on-device (`S/src/features/privacy/useListenMode.ts`); it is read again when the status call settles, and asked
  again every 10 s while unknown. Only a guest (the public demo) or a server that said it is not in Bank Privacy Mode
  is in the cloud. As a backstop, `startVoiceCapture` goes on-device and `transcribeFormAudio` refuses the cloud
  whenever `mustStayOnDevice()`. The form screen never sets the guest marker on the kiosk (it is permanent for the page, and every later
  save would be refused as a guest's): only a page at an address ending in `/try` does, and its listening, understanding and voice calls
  carry the guest header only there (`F/src/lib/demoMark.ts`).
  What the customer confirms is made into the kiosk's real request (`startKiosk`, with the answers), saved, and the
  kiosk's own ending shows once the server has it (`sentState`, `Finish`). Who is there is told by the form screen
  (`onActivity`) and by touches and keys, with the old kiosk's watch (`features/kiosk/stillThere.ts`, as `KioskB`): after 60 s of
  none, "Are you still there?" hides the form (it stays in memory, out of sight and out of reach) with a 30 s countdown and "I'm still
  here"; a tap, a key or speech resumes; at 0 the form is wiped from the screen and memory and the welcome returns. The read-back gets
  3 minutes. The watch is made once on mount (it reads the latest `leave` from a ref). The ending's own screens are cleared after 8 minutes
  with no touch. Who attends is asked as `KioskB` does (`StaffChoice`): several staff on duty, the customer is asked (only when somebody
  must see them); one, the form goes to them, also when the list arrives late or is asked again at "yes"; none, it stays unassigned and
  the ending says to go to the desk. The pages of a published form are not drawn (blank paper with its boxes).
- **The standalone page** (`F/src/App.tsx`, `lib/standaloneMode.ts`) is a safety net: it asks the server first (nothing
  is drawn until it has answered) and is typing only (no microphone, no hosted understanding) when the server says
  Bank Privacy Mode or cannot be reached.
- **Her voice.** Assisa has one voice everywhere: `/api/tts` and her own recordings. The browser's built-in voice is never
  used (`apps/staff-app/tests/voice/noBrowserVoice.test.ts` fails if it comes back); when hers can't be had, the words are on the
  screen. In this mode `/api/tts` says approved fixed lines only, so no answer is sent: a guess shows its value and
  she says "Please look at the screen. Is that right?", and "Read it to me" says the customer's own numbers from her
  recordings and asks them to check the rest on the screen. Her fixed lines for this screen are in
  `apps/staff-app/src/features/voice/formLines.ts`, which the server's approved list reads too.
- **Outside this mode** (`/try`), `/api/tts` also says the answers: names, dates, amounts, an address, an email. A
  BVN, NIN, phone or account number, or any answer with a long number in it, is never sent to it
  (`neverSentToVoice`, `F/src/lib/choreography.ts`).
- **Own server only is sticky.** Every Bank-mode loader asks for it (`loadWhisper(true, true)`), and the listening
  thread keeps it for good once asked (`ownOnlyLatch`), even for a load already under way: it is read again at each
  attempt for a file, so a file in flight cannot fall back to Hugging Face.
- **Speed.** The thread uses the graphics card (WebGPU) when the browser has a usable one, else WebAssembly (`backendsFor`),
  always with the pinned, measured files (`RUN.dtype`; the larger fp32 form is not pinned, so it is not used). The card is created
  and proved with one second of silence against a clock (30 s, 8 s: `whisperLoad.ts`), and if it fails or hangs the processor takes over.
  The page (`whisperClient.ts`) also watches the thread: a recording with no answer for 45 s, an error from the card after "ready", or a
  load silent for 90 s ends the thread and starts a new one on the processor (`wasmOnly`). Only the card is restarted for a stall: a slow processor is left to work. A recording with no answer in time is dropped, and a recording whose turn is over (past the screen's own wait) is never given to a new thread; one still waited for is, once.
  `forgetLoadError` clears a load that has been silent for 30 s too. It logs only which backend it used.
- **Per form.** Slow ("too slow twice") and a failed model load are forgotten for each new form (a new customer, "New
  Form", another upload), and the load is tried again once (`startOnDeviceForm`).

## On this device if it can (the public demo, `/try`)

`useListenMode` returns `'auto'` for a guest. The signed-in kiosk is never `'auto'` (`KioskFormFirst.tsx` turns any `'auto'` into `'on-device'`). In `'auto'` (`F/src/lib/autoListening.ts`, `useAutoListening.ts`):

- **One decision per visit**, in the background after the Start tap (when the form screen opens). Until it is made, and for good if the device is not capable, the cloud listens: the visitor never waits.
- **Capable** only if ALL hold: the connection is not a slow or metered one (`saveData` off, `effectiveType` not `slow-2g`/`2g`/`3g`, `downlink` at least 5; otherwise the cloud listens and nothing is downloaded); a WebGPU adapter answers; `navigator.deviceMemory` is undefined or at least 4; the model is ready within 25 s (`AUTO_LOAD_MS`); one second of silence is heard in under 2 s (`AUTO_PROOF_MS`). A failed load or a slow proof stops the thread (`stopWhisper`). A model that is only slow (still loading at 25 s) is NOT stopped: the cloud listens meanwhile, the download finishes in the background, and the proof is made when it is ready.
- **Then** the next recordings use the device. The route of each recording is decided when it ENDS, from the current mode (`listen` is a function in `'auto'`), so a decision that lands while one is open decides where it goes, and the menu and the route always agree. The wait on the device is short in the demo (`autoWaitMs`: 4 s plus 1.5 s per second of audio; the bank keeps `onDeviceWaitMs`: 20 s plus 4 s per second). On the FIRST error or timeout the same recording goes to the cloud at once (it is never lost; `startVoiceCapture`'s `onDeviceFailed`), and the cloud listens for the rest of the visit. The two-slow-in-a-row count is the bank's alone.
- **Pidgin.** The model is English only, so in Pidgin the cloud listens and the model is not downloaded.
- **The model comes from Hugging Face only**, never `/models/` (`remote`: `sourcesFor(path, false, true)`; each file is still checked against its pinned size and SHA-256, and the address names one exact commit of the model, `revision` in `listening-model.json`, never `main`). `ownOnly` is never set in `'auto'` and always beats `remote`: the bank stays own-server-only.
- **Understanding is unchanged**: typed and spoken answers may still use `/api/understand`. Bank Privacy Mode's other rules do not apply.
- **Cost.** Only cloud listens call `onHeard`, so only they count toward the hands-free cap. On-device listens are free.
- **The menu** (`FloatingControls`, `deviceVoice`) says "Your voice stays on this device. If this device can't understand it, it's sent to OpenAI instead. Only the words of your answer may be sent to be understood; the conversation is never kept." (Pidgin too, though in Pidgin the cloud listens, so only the OpenAI line shows) while on the device, and the OpenAI line otherwise. It updates live. It never says "Bank Privacy Mode" here.

**Measuring how well it hears (dev only, never shipped).** `npm run listen:measure -- <folder> [--device cpu] [--model Xenova/whisper-small.en]` in
`apps/staff-app` runs the same model with the same settings (`RUN` in `listening-model.json`) on this computer
with `@huggingface/transformers`, from `public/models` only (it never uses the network). The folder holds WAV
files and a `transcripts.json` (file name to expected text, or `{ "text": "...", "language": "en" | "pcm" }`).
It prints, per file, what was said, what was heard, the word error rate and the seconds it took, then, per
language, the word error rate pooled over all the words and a separate line for the names (each capitalised name
said, and whether it was heard exactly). Numbers are compared as numbers ("twenty thousand", "20,000" and 20000 are
the same), and tags like `[BLANK_AUDIO]` are dropped. `--device` (default `cpu`) and `--model <folder under
public/models>` compare another device or model. The seconds are this computer's, not a tablet's. The model files come from
`npm run listen:model`, which only the owner runs.

## How an answer is read

Every answer is tied to the question that was on the screen when it was given (`slotOf`). The order is
the kiosk's reader, then the hosted understanding service (only when the reader found nothing, never in
a practice run and never for a private box), then the question again in simpler words. A guess the
reader is unsure of is checked once with the customer. An answer that arrives while Assisa is writing, or
while another is being understood, is held and goes to its own question.

## The introduction before the first question

Before the first question Assisa says, in one or two short sentences, what the form is, what it is for and
roughly how long it takes (about a quarter of the question count in minutes). The words are the form's
`intro` (`{ en, pcm }`), made by `S/src/features/guest/formIntro.ts` inside `formFirstDefinition`, with `n` counted
from the steps the customer is really asked. The complaint and the account-opening form have their own words; any
other form gets a plain one by its title. In `TryPage.tsx` it is the caption and is spoken once per form, in the
current language, by the same voice as the questions (it holds no customer words). While it plays no listening opens
(hands-free or not). A typed or spoken answer, or a tap on the mic, ends it and goes to the first question; a tap on a
box skips to that box. With her voice off it is the caption only, long enough to read, then the first question. A form
with no `intro`, and the landing film (`embedded`, `silent`), go straight to the first question.

## The ending and the staff side

When the customer says yes, `KioskDemo` makes the request the way the kiosk does
(`features/guest/formFirstEnd.ts`) and shows the ending (`DemoFormEnd.tsx`). Assisa's check of a money
problem takes a moment: until it is done the screen says only "We're looking into it", with no number.
Then it says "You're all set" with the one reference that is final. The visitor can then see the staff
side: the filled form, the boxes the customer corrected, and when they confirmed. It is a made-up bank
and says so. "Done" returns to the welcome and clears the screen.

## Safety and the BVN

- Assisa never takes a PIN, OTP, password or card security code. They are refused on every screen.
- Assisa takes a BVN or NIN only when the bank's form has that box. It is typed by default, in a plain
  text box that shows only dots (`FloatingControls.tsx`, `lib/privateBox.ts`), never sent to the AI or
  the cloud voice, and said back only as "ending 1234", on the device.
  With `numbersVoice` that is in her recorded voice, and no listening is open while she says it. The customer can always give it
  to staff instead.
- The digits live in React state only. Typing, pasting, selecting and deleting are worked out on the digits
  by the box's own selection. Android keyboards that compose digits are counted once, when the composition
  ends. Whenever masking turns on or off, or the box changes, whatever was typed is cleared in the same
  render, so the digits are never drawn in a plain box. Masking starts when the BVN question is next, also
  while Assisa is still writing the answer before it and at "Shall we carry on from BVN?".
- Assisa's voice can be turned off (an icon beside "Read it to me"). Off means no voice service is asked:
  captions only. She still listens.

## Tests

`npm run test:form-first` runs the screen's tests (jsdom for the screen as drawn, a stand-in for React's
hooks for the screen as a function). The staff side is in `apps/staff-app/tests/guest`. Nothing in them
calls a paid service.

## Map for builders

Paths are from the repository root. S = `apps/staff-app`, F = `apps/form-first`.

**Where each part of `/try` lives, in flow order**

| Part | Where | Main function |
| --- | --- | --- |
| Welcome, tiles, situation picker | `S/src/ui/screens/KioskB.tsx` (the screen, its tiles and the situation picker); its parts in `S/src/ui/screens/kiosk/`: `Welcome.tsx`, `StaffChoice.tsx`, `Finish.tsx`, `Away.tsx`, `Handoff.tsx`, `EndBar.tsx`, `DemoClock.tsx`, `Dial.tsx`, `Now.tsx`, `icons.tsx`, `Svg.tsx`, `hooks.ts`, `shared.ts`, `usePaperFollow.ts`, `useSendState.ts` (`KioskB.tsx` re-exports `Away`, `DemoClock`, `Finish`, `StaffChoice`) | `Welcome`, `KioskB` (`pickSituation`, `onOpenForm`) |
| The demo's door and handover | `S/src/ui/screens/KioskDemo.tsx` | `KioskDemo` (`confirmed`) |
| What is handed over | `S/src/features/guest/formFirst.ts`, `formFirstForm.ts`, `complaintHandover.ts`; `S/src/data/complaintForm.ts` | `formFirstChoice`, `formFirstDefinition`, `complaintHandover`, `complaintSuggestions` |
| The form screen | `F/src/pages/TryPage.tsx` (its props are in `F/src/pages/tryPage/props.ts`, the camera in `tryPage/useCamera.ts`, screen size and reduced motion in `tryPage/useViewport.ts`), `F/src/components/FloatingControls.tsx`, `FormStage.tsx`, `AssisaCursor.tsx` | `TryPage`, `FloatingControls` |
| Choreography (steps, phases, captions) | `F/src/lib/choreography.ts` | `submitCustomerInput`, `completeCurrentAct`, `inputBoxOf`, `getAssisaCaption` |
| Understanding an answer | `F/src/lib/understanding.ts`; the kiosk's reader `S/src/features/guest/formFirstUnderstand.ts`, `S/src/features/assistant/answers.ts` | `resolveAnswer`, `applyResolved`; `understandFor`, `parseAnswer` |
| Guard and BVN | `F/src/lib/secrets.ts`, `F/src/lib/privateBox.ts`; `S/src/features/guest/formFirstGuard.ts` | `screenAnswer`, `spliceDigits`, `removeDigits`; `checkFormFirstAnswer` |
| Voice | `F/src/lib/speech.ts`, `voiceEngine.ts`; `S/src/features/voice/settings.ts` | `speakAsAssisa`, `startVoiceCapture` |
| Numbers in her voice | `F/src/lib/numbersVoice.ts`; `S/src/features/voice/readAloud/numbers.ts`, `S/src/features/guest/formFirstNumbers.ts` | `numberBoxes`, `numbersOn`; `loadNumbers`, `numbersSound` |
| Hands-free (listening opens by itself after each question; talk over her; silence, cost cap, refused mic; a capture closed by us is thrown away; one recorder and one microphone per form) | `F/src/lib/useHandsFree.ts`, `voiceEngine.ts` (`startVoiceCapture`, the one-recorder owner), `onDeviceListening.ts` (listening on the tablet), `S/src/features/voice/stt/micRecorder.ts` (`hold`, `createMicSession`), `echo.ts`; wired in `TryPage.tsx` (`hf`, `typedOnly`), mic button in `FloatingControls.tsx` | `useHandsFree`, `handsFreeLine`, `isTypedOnlyBox` |
| Reading the form back (one page at a time, page controls) | `F/src/lib/camera.ts`, `F/src/components/ReviewPager.tsx`, `FormStage.tsx` | `computeReviewLayout`, `ReviewPager`, `onlyPage` |
| Ending | `S/src/features/guest/formFirstEnd.ts`, `S/src/ui/screens/DemoFormEnd.tsx`, `S/src/ui/screens/kiosk/Finish.tsx` | `confirmedFromScreen`, `closingFor`, `formFirstFacts`, `Finish` |
| The demo allowance (one demo = one form started, counted at the first answer written) | `S/src/features/guest/spent.ts`, `KioskDemo.tsx` (`formStarted`, from the form screen's `onFormStarted`), `KioskB.tsx` (`spentOut`), `kiosk/DemoClock.tsx` (`DemoClock`) | `noteDemoStarted`, `demosLeft` |
| Staff side | `S/src/ui/organisms/DemoBankView.tsx` | `DemoBankView` (reached from `DemoFormEnd`) |
| Feedback (opens by itself about 2 s after the ending, once; Skip; also for the drawn form, which made no request) | `S/src/ui/molecules/DemoFeedback.tsx`, `useFeedbackFlow.tsx`, `DemoEndedNote.tsx`, `S/src/ui/organisms/DemoEnd.tsx`, `S/src/features/guest/feedback.ts`; opened from `DemoFormEnd.tsx` and `KioskDemo.tsx` | `useFeedbackFlow`, `FeedbackDialog` |

**TryPage props, and who supplies them.** `KioskDemo` supplies `formId`, `initialForm`, `initialLanguage`,
`guard`, `understand`, `onConfirmed`, `onFormStarted`, `onNewForm`, `canFillAnother`, `confirmedLine`, `onExit`, `voiceOn`, `onVoiceOnChange`,
`numbersVoice`, `privacyMode`, `listen` and `handsFree`. The signed-in branch kiosk (`S/src/ui/screens/KioskFormFirst.tsx`) supplies `formId`, `initialForm`, `initialLanguage`,
`guard`, `understand`, `onConfirmed` (the real request), `onActivity`, `voiceOn`, `onVoiceOnChange`, `numbersVoice`, `privacyMode`, `listen` and `handsFree`. The landing film (`apps/landing/src/ui/organisms/kiosk/KioskReal.tsx`) supplies `formId`, `initialForm`,
`initialLanguage`, `embedded`, `silent`, `localOnly` and `onExit`.
`/form-first/try` supplies none.

**Which tests cover what, and the command to run them** (run from the folder named)

| Area | Tests | Command |
| --- | --- | --- |
| Handover, the forms, suggestions | `S/tests/guest/formFirst.test.ts`, `formFirstForm.test.ts`, `complaintHandover.test.ts`, `formFirstBatchB.test.ts` | `cd apps/staff-app && npx vitest run tests/guest` |
| Reading answers, names | `S/tests/guest/formFirstUnderstand.test.ts`, `formFirstRound2.test.ts`, `formFirstRound3.test.ts`; `S/tests/assistant/names.test.ts`, `real-names.test.ts` | `cd apps/staff-app && npx vitest run tests/guest tests/assistant` |
| Guard | `S/tests/guest/formFirstGuard.test.ts`; form-first: `F/src/lib/__tests__/secrets.test.ts` | `cd apps/staff-app && npx vitest run tests/guest/formFirstGuard.test.ts`; `cd apps/form-first && npx vitest run src/lib/__tests__/secrets.test.ts` |
| Ending, staff side, feedback facts | `S/tests/guest/formFirstEnd.test.ts`, `formFirstScreens.test.ts`, `formFirstEnding.test.ts` | `cd apps/staff-app && npx vitest run tests/guest/formFirstEnd.test.ts tests/guest/formFirstScreens.test.ts tests/guest/formFirstEnding.test.ts` |
| Demo allowance | `S/tests/guest/spent.test.ts`, `demosSpent.test.ts`, `demoAllowance.test.ts` | `cd apps/staff-app && npx vitest run tests/guest/spent.test.ts tests/guest/demosSpent.test.ts tests/guest/demoAllowance.test.ts` |
| Feedback | `S/tests/server/feedback.test.ts` | `cd apps/staff-app && npx vitest run tests/server/feedback.test.ts` |
| Choreography, understanding, BVN digits, cursor tag (`cursorTag.test.ts`), handwriting fit (`ink.test.ts`) | `F/src/lib/__tests__/*.test.ts` | `cd apps/form-first && npx vitest run src/lib` |
| The screen as drawn (BVN never in the page, mute, notices, held answers, the read-back's pages, the introduction) | `F/src/pages/__tests__/TryPage.dom.test.tsx`, `TryPage.batchC.dom.test.tsx`, `TryPage.review.dom.test.tsx`, `TryPage.intro.dom.test.tsx`, `TryPage.numbers.dom.test.tsx`, `TryPage.settings.dom.test.tsx` (the settings sheet and the answer bar), `TryPage.design.dom.test.tsx` (the `topBar` layout), `F/src/lib/__tests__/fitCamera.test.ts` (its page and camera); the words: `S/tests/guest/formIntro.test.ts` | `cd apps/form-first && npx vitest run src/pages` |
| Hands-free listening (the hook, the capture, talking over her, the screen) | `F/src/lib/__tests__/useHandsFree.test.tsx`, `voiceCapture.test.ts`; `S/tests/voice/bargeIn.test.ts`, `micCapture.test.ts` (fake microphone, real recorder and turn), `echo.test.ts`; `F/src/pages/__tests__/TryPage.handsFree.dom.test.tsx`, `TryPage.oneRecorder.dom.test.tsx` | `cd apps/form-first && npx vitest run src/lib/__tests__/useHandsFree.test.tsx src/lib/__tests__/voiceCapture.test.ts src/pages/__tests__/TryPage.handsFree.dom.test.tsx src/pages/__tests__/TryPage.oneRecorder.dom.test.tsx`; `cd apps/staff-app && npx vitest run tests/voice/bargeIn.test.ts tests/voice/micCapture.test.ts tests/voice/echo.test.ts` |
| Listening on the tablet (the model, slow and missing, never the cloud, the capture, Pidgin, the menu, her local voice, the standalone page, the measuring script) | `F/src/lib/__tests__/onDeviceListening.test.ts`, `autoListening.test.ts`, `voiceCapture.auto.test.ts`, `voiceCapture.onDevice.test.ts`, `speech.localVoice.test.ts`, `standaloneMode.test.ts`; `F/src/pages/__tests__/TryPage.onDevice.dom.test.tsx`, `TryPage.auto.dom.test.tsx`, `App.standalone.dom.test.tsx`; `S/tests/voice/listeningOwnServer.test.ts`, `whisperClientOwnOnly.test.ts`, `whisperLoad.test.ts`, `whisperClientRecovery.test.ts`, `measureListening.test.ts`; `F/src/lib/__tests__/voiceEngine.kiosk.test.ts`, `F/src/pages/__tests__/TryPage.activity.dom.test.tsx` | `cd apps/form-first && npx vitest run src/lib/__tests__/onDeviceListening.test.ts src/lib/__tests__/voiceCapture.onDevice.test.ts src/lib/__tests__/speech.localVoice.test.ts src/lib/__tests__/standaloneMode.test.ts src/pages/__tests__/TryPage.onDevice.dom.test.tsx src/pages/__tests__/App.standalone.dom.test.tsx src/lib/__tests__/voiceEngine.kiosk.test.ts src/pages/__tests__/TryPage.activity.dom.test.tsx`; `cd apps/staff-app && npx vitest run tests/voice/listeningOwnServer.test.ts tests/voice/whisperClientOwnOnly.test.ts tests/voice/whisperLoad.test.ts tests/voice/whisperClientRecovery.test.ts tests/voice/measureListening.test.ts` |
| The signed-in kiosk's form screen (listening follows Bank Privacy Mode, unknown is on-device, the real request and its ending, the walk-away watch, who attends; the real welcome and tiles) | `S/tests/guest/kioskFormFirst.test.ts`, `kioskScreenFormFirst.test.ts` | `cd apps/staff-app && npx vitest run tests/guest/kioskFormFirst.test.ts tests/guest/kioskScreenFormFirst.test.ts` |
| The screen as a function (guard, hosted calls, onConfirmed) | `F/src/pages/__tests__/TryPage.test.tsx` | `cd apps/form-first && npx vitest run src/pages/__tests__/TryPage.test.tsx` |

Everything for this screen: `npm run test:form-first`, and `npm test --workspace=@assisa/staff-app`. Run them
once, at the end.
