# Voice evaluation: the owner's kit

How to judge Assisa's voice by ear, on the same sentences every time, before deciding anything about
it. Nothing here says the voice has improved: that is for the recordings, and for you, to show.

What changed on 26 November 2026 is the **direction** the voice is given (`assisa-voice-v6`, in
`apps/staff-app/src/features/voice/instructions.ts`): small listening sounds said softly, contractions
said as one word, and feeling by moment (relaxed for ordinary questions, precise when confirming,
gentler when the customer is upset). The model and voice are unchanged: OpenAI `gpt-realtime-2.1-mini`,
voice `marin` (the older `gpt-4o-mini-tts` stands in if the realtime model can't start, until OpenAI
shuts it down on 6 January 2027). Change the voice only if the comparison below says so.

## The four tools (all in `apps/staff-app`)

| Command | What it does | Costs |
|---|---|---|
| `npm run voice:phrases` | Writes the **phrase list**, `docs/voice/phrases.csv`: every fixed line she can say in her own voice, English and Pidgin, with a column for the native speaker's check. A test fails if it is out of date. | Nothing |
| `npm run voice:record -- --phrases` | **Records** the welcome and her frequent conversational lines once (about 70), into `public/voice`, so they cost nothing afterwards and play when the voice service rests. `--all` records every line in the list (about 900). `--pieces` also records her 270 short pieces for "Read it to me" (digits, number words, days, months, dates, letters and a few framing words, English and Pidgin: `pieces` in `src/features/language/lines/en.ts`), which the tablet joins to read a customer's details without sending them anywhere: `npm run voice:record -- --phrases --pieces` does both. `--list` shows what it would do. Run it against `npm run dev` on your laptop, then commit `public/voice`. | Voice credit, once |
| `npm run voice:compare` | **A/B comparison**: 17 sentences (the six scenarios, fillers, empathy, a read-back, Pidgin) said by four variants: the instructions before 26 Nov (v5) and now (v6), each in `marin` and `cedar`. Saves WAV files under blind letters, a scorecard and a key, in `voice-eval/<date-time>/` (git ignores it). `--list` shows the sentences, `--voices marin` compares instructions only, `--only pcm` Pidgin only, `--speech` uses the older model. | Voice credit: 68 short lines |
| This page | The **scorecard**: what to listen for, and how to decide. | |

The comparison calls OpenAI directly with the key in your shell, never from a file. From
`apps/staff-app`: `node --env-file=.env.local scripts/voice-compare.mjs` (Node 20.6 or later). The
sentences are her fixed lines; the two with an amount or a date use made-up ones.

## How to score

1. Run `npm run voice:compare`. Open `voice-eval/<date-time>/scorecard.csv` in a spreadsheet.
2. Listen to each recording in `audio/` (for example `S03-B.wav`) with headphones, in a quiet room, at
   the volume of a branch tablet. Don't open `key.csv` yet: the letters are shuffled for each sentence.
3. Score each criterion from 1 to 5 in its column. Add notes (a word said wrongly, a strange pause).
4. Ask a second person, ideally a Nigerian bank customer, to score the same files on their own, and a
   native speaker for the Pidgin rows.
5. Open `key.csv`, and average each variant's scores per criterion.

| Criterion (brief §9) | 1 | 3 | 5 |
|---|---|---|---|
| Human-like naturalness | A machine reading | Pleasant, a little read-out | A person across the desk |
| Filler-word appropriateness | Fillers sound inserted, stressed or unsure | Acceptable | Soft, brief, unnoticed until you listen for them |
| Emotional expression | Flat, or overdone | Some warmth | Warm; gentle for a problem; never dramatic |
| Nigerian English pronunciation | Foreign or exaggerated | Mostly natural | Natural Nigerian English (or Pidgin), names and "naira" right |
| Clarity | Words lost | Clear with effort | Every word, amount and date clear first time |
| Speaking pace | Rushed or dragging | Uneven | Comfortable for an older customer; slower on details |
| Consistency | Sounds like different people | Small shifts | One person throughout |
| Latency | Measured: `start (ms)` in the scorecard. Under about 1,500 ms feels immediate; over 3,000 ms the customer waits. | | |
| Privacy compliance | Checked by the script: the column says whether her voice may say the line in Bank Privacy Mode. Lines marked "no" hold made-up details: in a bank she never says those; she says a safe line ("It's on the screen.") in the same voice. | | |

**Deciding.** Keep the new instructions only if their average is at least the old one's on every
criterion and higher on naturalness; otherwise set them back (`instructions.ts`, then bump
`VOICE_VERSION` in `tts/clipId.ts`). Change the voice from `marin` to `cedar` only if `cedar` wins on
naturalness and Nigerian English pronunciation without losing on clarity (`DEFAULT_OPENAI_VOICE` in
`server/voiceProfile.ts`, and `VOICES` in `src/features/voice/tts/cloudTts.ts`). Write down the date,
the scores and the decision, and keep the folder.

## Not covered by the recordings: check on the real tablet

- **Scenario F, cutting in.** Start a complaint, and while she asks for the reference, say "I don't
  have one". She should stop at once and carry on without it. (Tested in code; the feel is for you.)
- **Bank Privacy Mode's one voice.** Signed in on the branch tablet, give a phone number: she says
  "I've noted your phone number. It's on the screen." in her own voice, and the number is shown, never
  said. The first time in a visit she adds: "Your details are on the screen. If you'd like them read
  out, please ask a member of staff." Note whether the safe lines feel varied enough.
- **On-device listening** (Bank Privacy Mode) is English only and less sure of Nigerian accents and
  names than the cloud service; it doesn't follow spoken Pidgin, so Pidgin there is typed or tapped.
  Try it with three or four real voices before a pilot.
