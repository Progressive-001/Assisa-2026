# ASSISA FOCUSED LISTENING ENGINE
## Voice Reliability and Noisy Bank Environment Implementation Plan

**Product:** Assisa  
**Document type:** Product + engineering planning document  
**Status:** Planning baseline  
**Primary objective:** Make Assisa behave like a focused human customer-service agent in a noisy bank environment.

> What was built from this plan, and how it maps to the code: [FOCUSED_LISTENING.md](FOCUSED_LISTENING.md).

---

## 1. Executive Summary

Assisa should not simply capture everything that reaches the microphone. In a real bank branch, a customer may be speaking while staff members, other customers, phones, keyboards, printers, fans, doors, and general conversations create a noisy acoustic environment.

A human customer-service agent naturally focuses on the customer in front of them. Assisa needs the same behavioral goal.

The target behavior is:

> **Many sounds may be present, but Assisa should focus on the active customer, suppress irrelevant noise and speech, and only pass reliable customer speech into the workflow.**

This document defines a staged plan to build that capability without replacing the existing Assisa workflow engine.

The voice layer should remain responsible for hearing and speaking. The workflow engine should remain responsible for field extraction, validation, confirmation, security, corrections, and submission logic.

---

## 2. The Problem We Are Solving

### Current mental model

The risky model is:

```text
Microphone
   -> Speech-to-text
   -> AI
   -> Assisa workflow
```

This assumes that whatever the microphone captures is relevant customer input.

That is not how a bank branch behaves.

### Target mental model

Assisa should work more like:

```text
Bank environment
       |
       v
   Microphone
       |
       v
  Audio processing
       |
       +-- Noise suppression
       +-- Echo cancellation
       +-- Voice activity detection
       +-- Customer/speaker focus
       +-- Speech segmentation
       |
       v
 Speech-to-text
       |
       v
 Customer speech candidate
       |
       v
 Assisa understanding
       |
       v
 Workflow validation
       |
       v
 Confirmation / correction
       |
       v
 Accepted workflow value
```

The key architectural rule is:

> **Heard speech is not automatically accepted customer input.**

---

## 3. Product Goal

### Primary goal

Build a voice interaction system that can reliably understand the active customer even when there is meaningful background noise and unrelated speech.

### Secondary goals

- Keep the experience natural and conversational.
- Prevent Assisa from responding to unrelated nearby conversations.
- Prevent Assisa from transcribing or accepting its own voice as customer input.
- Support customer interruption and natural turn-taking.
- Preserve the existing workflow engine and validation rules.
- Allow OpenAI and Gemini voice options to share the same Assisa workflow layer.
- Make the architecture suitable for future physical branch hardware.

### Non-goals for the first implementation

- Full biometric speaker identification.
- Building every possible language model or accent model immediately.
- Replacing the existing workflow engine.
- Training a proprietary foundation speech model from scratch.
- Solving every branch acoustic condition in software alone.

---

## 4. Core Product Principle

### Assisa should decide what deserves to be heard.

The system should distinguish between:

```text
RAW AUDIO
   |
   v
HEARD AUDIO
   |
   v
POSSIBLE SPEECH
   |
   v
LIKELY ACTIVE CUSTOMER SPEECH
   |
   v
TRANSCRIBED SPEECH
   |
   v
VALID WORKFLOW ANSWER
   |
   v
CUSTOMER-CONFIRMED VALUE
```

Each step increases trust.

The language model should not be treated as the first or final authority for audio quality, speaker selection, sensitive identity, required fields, or submission.

---

## 5. Proposed Architecture

### 5.1 High-level architecture

```text
ASSISA VOICE EXPERIENCE

Bank environment
  Customer + staff + other customers + room noise
                    |
                    v
Microphone / mic array
                    |
                    v
Noise suppression + Echo cancellation + VAD
                    |
                    v
Customer / speaker focus
                    |
                    v
Speech segment selection
                    |
                    v
STT / live voice provider
                    |
                    v
Assisa conversational layer
                    |
                    v
Assisa workflow engine
  field extraction + validation + corrections + security + confirmation
                    |
                    v
Institution handoff
```

### 5.2 Separation of responsibilities

| Layer | Responsibility | Must not own |
|---|---|---|
| Audio capture | Capture microphone signal | Workflow decisions |
| Noise processing | Reduce environmental noise | Customer identity decisions |
| Echo cancellation | Remove Assisa playback from mic input | Field validation |
| VAD | Detect speech activity | Final interpretation |
| Speaker/customer focus | Prioritize the active customer | Submission authority |
| STT / voice provider | Convert speech to text or conversational audio | Bank policy |
| Assisa understanding | Interpret customer meaning | Sensitive identity verification |
| Workflow engine | Validate, confirm, store structured values | Raw microphone filtering |
| Institution integration | Submit and return official outcome | Voice interaction design |

---

## 6. The Five Capabilities We Need First

### Capability 1: Noise suppression

Reduce non-speech and environmental noise such as:

- fans and air conditioning
- keyboards
- printers
- doors and movement
- road or street noise
- electrical hum
- general room ambience

The goal is not silence. The goal is a cleaner speech signal.

### Capability 2: Echo cancellation

When Assisa speaks, the microphone may capture Assisa's own output. Acoustic echo cancellation should reduce this loop.

Required behavior:

```text
Assisa speaks
   -> speaker output
   -> microphone hears output
   -> echo cancellation suppresses Assisa voice
   -> customer's voice remains available
```

### Capability 3: Voice activity detection

Assisa should distinguish between active speech and silence/noise.

This gives us better control of:

- speech segmentation
- listening state
- turn-taking
- latency
- unnecessary transcription

### Capability 4: Customer/speaker focus

This is the central differentiator.

Assisa should prioritize the active customer rather than treating every nearby voice as an answer.

The system should use available signals such as:

- microphone direction
- spatial information from multiple microphones when available
- proximity
- continuous voice context
- conversation turn state
- whether Assisa has just asked the customer a question
- whether speech is plausibly an answer to the current field

This should be treated as a confidence signal, not an absolute guarantee.

### Capability 5: Conversation-aware acceptance

The workflow should decide whether the captured speech actually answers the current question.

Example:

```text
Assisa: "How much was the transfer?"

Background speaker: "Please go to counter four."

Customer: "Two million naira."
```

The system should not store `counter four` as the amount simply because those words were heard first.

---

## 7. Conversation State Must Help the Audio Layer

Assisa already has workflow context. Use it.

When the workflow asks a focused question, the voice layer knows what type of response is expected.

Example:

```text
Current field: amount
Expected type: money

Candidate A: "Please go to counter three."
Candidate B: "Two million naira."
```

The workflow should reject Candidate A as an invalid amount and evaluate Candidate B.

This does not mean the workflow should invent the answer. It means deterministic validation should help reject unrelated speech.

### Important rule

> **Context can help validate speech, but context must not be used to invent missing customer information.**

For example, if the customer says only "till today" when Assisa needs the transaction date, Assisa must ask for the actual transaction date. It must not convert "today" into the transaction date unless the customer clearly means that.

---

## 8. Human-like Turn-Taking

### 8.1 Barge-in

The customer should be able to interrupt Assisa.

```text
Assisa: "Could you provide the transaction..."
Customer: "I don't have it."
Assisa stops speaking.
Assisa processes the interruption.
```

### 8.2 Don't wait for perfect silence

A real bank branch rarely becomes silent.

The objective is not:

> "Only speak when the room is quiet."

The objective is:

> "Continue listening for the active customer despite a noisy room."

### 8.3 Don't react to unrelated speech

If a nearby employee says something unrelated, Assisa should not suddenly change its workflow or respond to that person.

### 8.4 Handle overlap explicitly

When two voices overlap heavily, Assisa should be able to say, in a natural way:

> "I didn't catch that clearly. Could you say that again?"

This is safer than guessing.

---

## 9. Data Model: Heard vs Accepted

The existing workflow architecture should be extended conceptually so that raw speech and accepted values are not treated as the same object.

A field should be able to preserve:

```text
rawTranscript
candidateMeaning
normalizedValue
speakerConfidence
transcriptionConfidence
validationStatus
customerConfirmationStatus
source
```

For example:

```text
rawTranscript:
"two million naira"

candidateMeaning:
NGN 2,000,000

normalizedValue:
2000000

validationStatus:
valid

customerConfirmationStatus:
confirmed
```

The exact implementation should match the existing codebase rather than introducing a large rewrite.

---

## 10. Security and Privacy Requirements

Focused listening must not be treated only as an accuracy problem. It is also a privacy problem.

### Requirements

- Do not intentionally retain unrelated conversations from nearby customers.
- Do not expose raw audio in logs unless explicitly required and approved.
- Do not send unnecessary sensitive speech to external services.
- Maintain the existing rules around PINs, passwords and OTPs.
- BVN, NIN and other sensitive identity information must use an institution-approved identity process rather than ordinary AI interpretation.
- Sensitive fields should remain masked during normal readback.
- Logging should distinguish operational telemetry from customer content.
- Retention statements shown in the UI must match actual system behavior.

### Important design principle

> **A system that can hear more is not automatically a better system. It should process only what is necessary for the customer's task.**

---

## 11. Implementation Phases

## Phase 0 - Baseline and Instrumentation

### Goal
Understand exactly how the current voice stack behaves before changing it.

### Tasks

- Identify the current microphone capture path.
- Identify whether STT is local, browser-based, provider-based, or Realtime-based.
- Identify where OpenAI is used.
- Identify where Gemini is used.
- Identify whether provider switching changes only voice services or accidentally changes workflow behavior.
- Identify audio buffering and chunking.
- Identify current VAD behavior.
- Identify whether echo cancellation is already enabled by the browser/device/provider.
- Identify where raw audio, transcripts and errors are logged.
- Measure baseline latency and transcription behavior.

### Deliverable
A short current-state voice architecture map tied to the existing codebase.

---

## Phase 1 - Audio Reliability Foundation

### Goal
Make the current voice interaction reliable in realistic indoor noise.

### Implement and verify

- noise suppression
- echo cancellation
- voice activity detection
- clean speech segmentation
- interruption handling
- speaking/listening state synchronization

### Test environments

1. Quiet room
2. Fan/air-conditioner noise
3. Keyboard noise
4. Several people talking in the room
5. Phone/radio/TV in background
6. Customer speaking softly
7. Customer speaking with normal volume
8. Customer speaking while Assisa is finishing a sentence

### Exit condition
The system should remain usable without requiring a silent room.

---

## Phase 2 - Customer Focus

### Goal
Move from clean audio to active-speaker focus.

### Tasks

- Evaluate whether the current hardware provides enough spatial information.
- If not, test a directional microphone or microphone array.
- Add beamforming/spatial processing where appropriate.
- Define a customer-focus confidence signal.
- Ensure unrelated voices are not accepted as workflow answers.

### Key test

Place the customer close to the microphone while a second person speaks from another position.

Expected behavior:

```text
Customer speech       -> accepted candidate
Nearby staff speech   -> ignored or low confidence
Room noise            -> ignored
```

---

## Phase 3 - Conversation-Aware Listening

### Goal
Use the workflow state to improve turn-taking and reject unrelated speech.

### Tasks

- Pass the current field/type to the conversational layer.
- Reject candidates that clearly fail deterministic field validation.
- Detect customer interruption.
- Stop Assisa speech on valid barge-in.
- Distinguish answer from side conversation.
- Ask for repetition when the signal is genuinely ambiguous.

### Important constraint

Workflow context should validate and narrow interpretation. It should never manufacture an answer that the customer did not provide.

---

## Phase 4 - Real Branch Pilot

### Goal
Test the entire system under real environmental conditions.

### Pilot setup

Start small and controlled.

Suggested pilot configuration:

- one or a few branches
- limited complaint/intake workflow
- trained staff nearby
- clear escalation path
- explicit monitoring and incident logging
- privacy/security review before production use

### Evaluate

- transcription accuracy
- interruption handling
- false response to background speech
- customer correction rate
- repeat-question rate
- average interaction time
- staff intervention rate
- user satisfaction
- privacy incidents
- device/environment failures

---

## 12. Test Matrix

| Test | Environment | Expected behavior | Priority |
|---|---|---|---|
| Quiet customer | Quiet room | Accurate speech capture | P0 |
| Fan noise | Fan/AC running | Customer remains understandable | P0 |
| Keyboard noise | Staff typing nearby | Keyboard does not become speech | P0 |
| One nearby speaker | Staff talking nearby | Customer remains primary speaker | P0 |
| Multiple nearby speakers | 2-3 people speaking | Assisa avoids unrelated responses | P0 |
| Assisa echo | Speaker output active | Assisa does not transcribe itself | P0 |
| Customer interruption | Assisa speaking | Assisa stops and listens | P0 |
| Overlapping speech | Customer + staff overlap | Ask for repeat instead of guessing | P0 |
| Soft speech | Customer speaking quietly | Remains detectable or asks naturally | P1 |
| Loud speech | Customer close to mic | No severe clipping/distortion | P1 |
| Side conversation | Customer + unrelated topic nearby | Ignore unrelated content | P0 |
| Wrong field answer | Background phrase resembles another field | Deterministic validation rejects it | P0 |
| Sensitive field | Account/phone/email | Stored value protected; readback masked | P0 |
| Date ambiguity | Relative/underspecified date | Ask instead of inventing date | P0 |

---

## 13. Success Metrics

The system should be measured with objective metrics rather than subjective impressions alone.

### Audio metrics

- speech detection rate
- false speech detection rate
- echo leakage rate
- speech-to-noise robustness
- clipped/overloaded audio rate

### Conversation metrics

- background-response rate
- customer-answer capture rate
- repeat-question rate
- successful barge-in rate
- average response latency

### Workflow metrics

- incorrect field extraction rate
- correction rate
- validation rejection rate
- false field acceptance rate
- staff intervention rate

### Safety metrics

- sensitive information exposed in readback
- unintended content retained
- unintended third-party speech processed
- unsupported verification claims

### Product-level target

The most important metric is not simply transcription word accuracy.

It is:

> **How often does Assisa correctly identify and accept the intended customer's answer in the presence of realistic background speech and noise?**

---

## 14. Hardware Strategy

Software will provide the first improvement, but physical deployment should be designed around the acoustic problem.

### Possible future device characteristics

- directional microphone
- multi-microphone array
- speaker positioned to reduce feedback
- customer-facing screen
- physical help/cancel control
- optional handset/headset mode
- carefully designed microphone distance and orientation

The device should make it obvious where the customer speaks from and reduce the acoustic burden on the software.

### Important principle

Do not make the AI compensate forever for poor microphone placement or unsuitable hardware.

---

## 15. Provider Strategy: OpenAI and Gemini

Assisa should keep the voice provider layer replaceable.

The architecture should remain:

```text
                    Assisa workflow
                          ^
                          |
                 Provider-neutral interface
                    ^               ^
                    |               |
                OpenAI           Gemini
```

A provider switch should affect the voice/AI transport and related voice behavior, not duplicate or replace the workflow engine.

Before implementing provider-specific changes, inspect the current codebase and confirm exactly which services are performing:

- microphone capture
- VAD
- STT
- conversational inference
- TTS
- interruption handling
- streaming

Do not assume the current implementation matches a particular provider architecture until verified in code.

---

## 16. Engineering Guardrails

### Do

- Make the smallest change that improves the current system.
- Preserve the existing workflow engine.
- Keep raw customer evidence separate from normalized values.
- Keep voice provider logic separate from workflow logic.
- Add tests around background speech before changing production behavior.
- Log enough telemetry to diagnose failures without unnecessarily retaining customer content.

### Do not

- Let the LLM decide whether every sound is relevant.
- Use confidence percentages in the UI without calibration.
- Infer missing dates from the current date.
- Treat background speech as customer input.
- Claim identity verification without actual institution verification.
- Read full sensitive values back to the customer.
- Add complex speaker identification before proving simpler audio improvements work.
- Rewrite the existing workflow when an audio-layer fix is sufficient.

---

## 17. Recommended Development Order

The fastest practical route is:

```text
1. Inspect current audio pipeline
         |
2. Instrument baseline behavior
         |
3. Improve noise suppression / AEC / VAD
         |
4. Fix barge-in and turn-taking
         |
5. Add customer-focus logic
         |
6. Add workflow-aware validation
         |
7. Stress test with multiple speakers
         |
8. Evaluate microphone / mic-array hardware
         |
9. Run controlled branch pilot
         |
10. Tune from real evidence
```

Do not start by rebuilding everything.

---

## 18. Definition of Done for the First Milestone

The first milestone is complete when Assisa can demonstrate the following in a realistic noisy indoor environment:

- The customer can speak naturally without waiting for a silent room.
- Common background noise does not derail transcription.
- Assisa does not repeatedly transcribe its own voice.
- Assisa can be interrupted naturally.
- A nearby speaker does not easily hijack the conversation.
- Unrelated background speech is not accepted as a customer answer.
- Ambiguous speech results in a clarification request rather than a guess.
- The workflow continues to enforce field validation and confirmation.
- Sensitive fields remain protected in spoken and visual readback.
- OpenAI and Gemini can use the same workflow behavior through the provider abstraction.

---

## 19. Final Product Vision

The goal is not to make Assisa sound like a machine that has a very good microphone.

The goal is to make Assisa behave like a good customer-service representative who is capable of operating in the real world.

A customer should be able to walk into a busy bank branch, speak naturally, and feel that Assisa is paying attention specifically to them.

The experience should feel like:

> **"There is noise around me, but Assisa is listening to me."**

That is the standard this voice system should be designed toward.

---

## 20. Next Engineering Action

Before changing code, create a **current-state voice map** of the existing Assisa implementation covering:

```text
Microphone capture
        ->
Audio processing
        ->
VAD / turn detection
        ->
STT / Realtime provider
        ->
Conversation model
        ->
Workflow engine
        ->
TTS / playback
        ->
Logging / telemetry
```

For each stage, record:

- file/module
- provider/service
- input
- output
- failure mode
- current protections
- proposed improvement

That map should become the engineering baseline before implementation begins.
