# Focused listening: how Assisa listens to the customer and not the room

**Status:** first milestone built (November 2026). It follows the focused-listening plan (private: `docs/private/voice/FOCUSED_LISTENING_PLAN.md`); section numbers below (§) refer to that plan.

**In one line:** many sounds reach the microphone, but Assisa now follows one voice, the customer's. Other voices, room noise and her own echo are left out before anything is transcribed. Speech that might not be the customer's counts only if it really answers the question.

---

## 1. The voice map: before, and what changed (§20, Phase 0)

| Stage | File | Service | Before | Now |
|---|---|---|---|---|
| Microphone capture | `src/features/voice/stt/micRecorder.ts` | Browser `getUserMedia`; 16 kHz mono, **whatever rate the browser actually gives** (`stt/resample.ts`) | Browser echo cancellation, noise suppression and automatic gain | Same, except **automatic gain is off**. How loud a voice arrives tells near (the customer) from far (others); Assisa levels the speech herself before transcription. |
| Audio analysis | `src/features/voice/focus/frames.ts` | On the device | None | Every 32 ms: loudness, voicing (does it repeat like a voice), pitch, noise-likeness, and 12 timbre numbers (MFCCs). |
| Speech detection (VAD) | `focus/detector.ts` | On the device | Loudness only, against the first 0.2 s of room level | Speech must be clearly above the room's level **and** sound like a voice. The room level keeps adapting, so fans and AC stop counting; clicks (keyboards, printers, doors) never start a turn. |
| Customer focus | `focus/session.ts`, `focus/voiceprint.ts`, `focus/turn.ts` | On the device | None: every voice was an answer | Assisa learns the customer's voice from their first answers and keeps it **for this conversation only**. Other voices are left out, and the turn ends when the customer stops, even if someone else carries on. |
| Turn-taking and cut-in | `focus/turn.ts` | On the device | The customer could cut in if clearly louder | A cut-in must last about 0.3 s and stand out from Assisa's echo, which is learned while she talks. Her own echo is not taken as a cut-in. |
| Transcription (STT) | `stt/cloudStt.ts` + `server/voiceProxy.ts`; `stt/whisperClient.ts`; `stt/browserStt.ts` | OpenAI `gpt-transcribe` (with field hints), or private Whisper on the device, or the browser's speech service | Received the whole recording | OpenAI and Whisper receive **only the customer's speech**. The browser's service hears the microphone directly and can't be focused; staff see a note saying so. |
| Understanding | `src/features/assistant/interpret.ts`, `server/understand.ts` | OpenAI (`gpt-5.4-mini`) reads the message; Assisa's rules check every value | Every transcript was sent | Speech that may be someone else's is **not sent to the AI**. Assisa's own rules decide. |
| Workflow | `src/features/assistant/agent.ts` | Rules | An unclear answer got the usual "didn't get that" | Conversation-aware acceptance (§2 below). |
| Speaking | `tts/cloudTts.ts`, `tts/player.ts`, `server/voiceProfile.ts` | OpenAI or Gemini | Unchanged | Unchanged. The focus layer sits before any provider, so it works the same with both (§15). |
| Logging | `server/voiceProxy.ts` (timings only); the request's audit log | — | Timings and code errors, never content | Unchanged. The audit adds "Asked the customer to repeat", without the words. The staff panel shows counts only. |

## 2. What the customer and staff notice

- The customer can talk normally in a noisy hall. Nobody has to wait for silence.
- A staff member or another customer talking nearby doesn't start a turn and doesn't stretch the customer's turn. Their words are not transcribed.
- If a voice at the screen isn't clearly the customer's, or two people talk over each other, and the words don't answer the question:
  - Assisa says *"Sorry, I didn't catch that clearly. Could you say it again, please?"*
  - After a second unclear try, she offers typing, or the staff member at a branch (not in the guest demo).
  - The unclear words are not shown in the chat and not saved: they may be someone else's.
- A real answer is still taken from an unclear voice: "Two million naira" counts. From a voice that may not be the customer's, a number said in passing ("counter four") is never an amount.
- **Staff panel:**
  - one line: *"Listening is learning the customer's voice…"*, then *"…focused on the customer's voice"*;
  - counts of other voices left out, echoes ignored and repeats asked for;
  - a **Learn the voice again** button, for when someone else answers for the customer.

## 3. Remembering the customer's voice for one conversation

| Question | Answer |
|---|---|
| What is kept? | A voiceprint: the average timbre (12 numbers), pitch and loudness of the customer's voiced speech. It is not audio, and it can't be turned back into sound or words. |
| Where? | In the browser tab's memory only. It is never stored, logged or sent anywhere. |
| How long? | Until the conversation closes or another one opens. Then it is forgotten (`forgetVoices`). |
| How is it learned? | From the first answers Assisa understood (about 1.5 s of voice: "Speak" and a name is usually enough). After that it keeps adapting, with older speech counting for less. |
| What if the wrong voice was learned? | When a different voice answers from right at the screen twice in a row, Assisa follows the new voice (say, staff answered the first question, or a companion takes over). Staff can also press **Learn the voice again**. |
| Is it identification? | No. It only tells "the person at the screen now" from "someone else nearby". It says nothing about who anyone is, and the bank's identity check is unchanged. |

**Privacy note for the bank's review.** A voiceprint is a biometric-like measurement, even though it is held only in memory and only for one conversation. Mention it in the privacy and security review before the pilot (§10, §11 Phase 4).

## 4. How a turn is decided (focus/turn.ts)

1. **Waiting.** A turn starts after about 0.1 s of voiced speech. While Assisa is talking, a cut-in needs about 0.3 s and must be louder than her echo's peaks. Once the customer's voice is known, a voice well below the customer's usual level doesn't start a turn.
2. **Following.** Every half-second window of speech is compared with the customer's voice. Windows that are someone else's, or much farther away, don't keep the turn open. The turn ends about 1.1 s after the customer stops (2.4 s when spelling), at 20 s (30 s when spelling) at most, or when the stop button is pressed.
3. **Choosing what to keep.** The recording is cut into stretches of speech. A stretch is left out when it is:
   - a different voice that is quieter (farther away);
   - an unclear voice that is much quieter;
   - very much quieter whatever the voice;
   - Assisa's echo.

   Before the voice is learned, the loudest voice in the turn stands in for the customer. If nothing is left, Assisa carries on waiting for the customer, as a person would.
4. **Reporting.** Each turn says what listening knew:
   - **customer:** the learned voice;
   - **unsure:** a different or unclear voice at the screen;
   - **unknown:** not learned yet;
   - plus whether two voices overlapped (short windows alternate between the customer and someone else).
5. **Learning.** The voiceprint learns only from turns that were understood, not unsure and not overlapping.

The thresholds (`SAME = 1.2`, `OTHER = 1.7`, `FAR_DB = 6`) were set from measurements on the test recordings:
- the same voice scored 0.4–0.96, including over a fan;
- a different voice scored 1.8–3.3.

## 5. Tests (§12): all run free, with no service called

`tests/voice/focus.test.ts` uses speech from the built-in Windows voices, mixed by `tests/voice/room.ts` with distance, room echo, fan noise, keyboard clicks and chatter. It includes one recording of Chrome's real, processed microphone audio. `tests/assistant/heard.test.ts` covers the engine.

| Plan test (§12) | Result |
|---|---|
| Quiet customer | Heard start to end, first syllable included |
| Fan / AC noise | Never starts a turn; the customer is heard over it |
| Keyboard noise | Never starts a turn |
| One nearby speaker | Left out: no turn, nothing transcribed |
| Multiple nearby speakers | Two people chatting away from the screen never start a turn |
| Assisa echo | Her echo is not taken as a cut-in |
| Customer interruption | Heard within ~0.6 s while Assisa is talking, with the first syllable kept |
| Overlapping speech | Flagged; Assisa asks again instead of guessing |
| Side conversation after the answer | Cut out; the turn ends when the customer stops |
| Wrong field answer ("counter four" for the amount) | Not taken; Assisa asks again |
| Sensitive field | Unchanged: existing redaction and masked read-back tests still pass |
| Date ambiguity | Unchanged: the existing date tests still pass (Assisa asks, never invents) |
| Soft / loud speech | Speech is levelled before transcription; very quiet audio isn't covered by a test yet |

Also checked:
- **In Chrome**, on the practice server (practice mode, no credit): the real microphone path opens at 16 kHz, learns the voice, recognises the customer, and leaves out a staff member farther away;
- **in the staff console:** sign in, new request, "Speak", and the listening line shows;
- **whole suite:** tests (95 files, 1,059 of them at the last count), type check, lint and both builds pass.

### The rate the browser chooses (found in the field)

Asking an `AudioContext` for 16 kHz is only a request. Chrome usually grants it; **Safari, and iOS
especially, ignores it** and runs the microphone at the device's own rate — usually 44.1 or 48 kHz.
Every constant in `focus/` assumes 16 kHz, so raw 48 kHz samples meant a 512-sample "frame" was
10.7 ms instead of 32 ms: a 1.1 s silence arrived after 0.37 s of audio, and she cut the customer off
a third of the way through a sentence. What she kept then played three times too fast, which the
transcriber cannot turn into words — so on Safari she appeared not to listen at all.

The old tests could never see it: every one fed exactly 16 kHz. `stt/resample.ts` now brings the
microphone to 16 kHz whatever the browser gives (queued, so a 128-sample block at 48 kHz — only ~43
samples at 16 kHz — still becomes whole frames, with nothing dropped between them).
`tests/voice/mic-rate.test.ts` feeds the real speech fixtures at 44.1 and 48 kHz and checks a turn is
heard the same length as at 16 kHz; with the fix removed, three of its six fail.

Measured on the fixtures, one 8 s sentence:

| Microphone rate | Kept before the fix | Kept after |
|---|---|---|
| 16 kHz (as the old tests fed it) | 4.10 s | 4.10 s |
| 48 kHz (Safari) | 2.27 s — cut off mid-sentence | 4.10 s |

## 6. Limits, stated plainly

- **Software can't do everything (§14).** One laptop or iPad microphone hears every direction equally. Assisa uses voice and loudness, not direction. Before the pilot, test a directional USB microphone or a small microphone array; the code needs no change for that.
- **Similar voices.** The tests use one female and one male voice, an easier pair than two people of the same sex. Loudness (distance) still helps with similar voices, and a similar voice at the screen is passed on as "unsure", not silently dropped. Measure this with real people in the branch test (§11 Phase 4).
- **Browser listening** (the browser's own speech service) can't be focused, because it never gives Assisa the audio. OpenAI and private listening are focused.
- **Short answers** ("yes", "no") carry little voice. They are judged leniently and never silently dropped when they come from close by.
- **Echo** is mainly handled by the browser's echo cancellation. Assisa's echo check is a second line of defence for loud speakers.

## 7. Next steps

1. **Branch-like test with people** (§11 Phase 4, §13 metrics). Record the counts the staff panel shows: other voices left out, echoes ignored, repeats asked for.
2. **Microphone hardware trial** (§14): a directional USB microphone first.
3. **Realtime speech migration** (deadline 6 January 2027): keep this layer before the provider, so the move doesn't change it.
