# Assisa: the film

"Say it, don't write it": Assisa's film, made in code with [Remotion](https://www.remotion.dev).
Every frame is drawn from the frame number alone, so a render is the same every time. No AI video is
used, and rendering runs on this computer.

The plan and the script are kept privately in `docs/private/plans/Explainer_Film_and_Hero_Plan.md`.

## The cuts
| Composition | Length | Size | For |
|---|---|---|---|
| `Film-16x9` | 35 s | 1920×1080 | the website ("Watch it work"), pitches, social media |
| `Teaser-16x9`, `Teaser-1x1`, `Teaser-9x16` | 15 s | | the earlier teaser (older style; to be recut from the film) |

## The idea: one line of light
The film is one continuous take with no hard cuts, held together by one line that never stops
moving. It is Assisa's voice, drawn as a line, and it does every job:

1. **A pen that hesitates.** Close on a paper form: the pen writes a digit in the wrong box and
   scratches it out. (On the paper the line is the form's own blue-black ink.)
2. **Real hands.** The line lifts off, turns to lime light, and draws a glass screen; three screens
   of real hands and real paper swing through on the beat ("Which box?", "Abeg, borrow me your
   biro", "Please, help me fill this one").
3. **The turn.** The light takes the ink back off the paper, lies flat under "What if you could
   just say it?", and becomes a voice.
4. **Assisa.** The voice gathers into a point; the kiosk tablet forms around it. She asks in her
   own recorded voice, the customer answers, and the light carries each answer to the paper and
   writes it: the name, the account number box by box, the tick, the amount, the customer's words.
5. **Read back, confirmed.** The light runs down the answers, then ticks "Confirmed by the customer".
6. **Behind the counter.** The form reaches staff; one tap approves; the customer gets a ticket.
7. **Home.** The ticket's outline shrinks into the frame of Assisa's mark, the mark lands on the
   beat, the light writes her name, underlines "Don't write it", and spirals home into the mark.

## How it is built
Everything is in `src/film/`, and everything reads one clock.

| File | What it is |
|---|---|
| `clock.ts` | **The one clock.** Every moment, in seconds, for picture and sound; the words on screen; the list of sound cues. The conversation is laid out from the real length of Assisa's recorded lines, and the cuts sit on the music's beat. |
| `light.ts` | The light's engine: a list of jobs in time, an arc between jobs, easing and springs. |
| `journey.ts` | The light's whole path, job by job, and where everything sits on the stage. |
| `LightLayer.tsx` | Draws the light: head, tail, the lines it leaves, the line that becomes a voice. |
| `paper.ts` | The 3D paper through the film: its pose, what is written on it, and where a point of the form lands on the stage (so the light stays glued to a sheet that is turning). |
| `Stage.tsx` | The near-black stage lit from outside the frame, the camera (drift, push, shake), the grain. |
| `Glass.tsx` | The three glass screens of real footage. |
| `Tablet.tsx` | The kiosk tablet; its bars follow Assisa's real voice. |
| `Words.tsx` | Headlines that rise out of a mask; the chips holding what the customer says. |
| `Desk.tsx`, `EndCard.tsx` | The staff member's approval and the ticket; the close. |
| `Mix.tsx` | Music, voice and sound effects, from the same clock. |

The paper itself is `src/parts/PaperSheet.tsx` (three.js) with the form drawn on it by
`src/parts/formCanvas.ts`: the same layout, navy bars and blue-black ink as the app's paper form.

## Sound
Assisa's voice comes first, and the picture is timed to it.

```bash
node scripts/record-voice.mjs http://localhost:5195   # her five lines, once (spends a little voice credit)
node scripts/voice-levels.mjs                          # measure them → src/film/voice.json
node scripts/make-sfx.mjs                              # make the sound effects → public/audio/sfx/
node scripts/beat.mjs public/audio/<track>.mp3         # a track's tempo, first beat and where it lifts
```

- **Voice:** `public/audio/voice-*.wav`. `voice.json` (committed) holds each line's length and how
  loud it is 30 times a second, so the film re-times itself if a line is re-recorded.
- **Music:** a licensed track in `public/audio/` (see `LICENCES.txt` there). `MUSIC` in `clock.ts`
  names it, its tempo, and the moment in the track where the whole band comes back: that moment is
  placed on Assisa's arrival, and the cuts before it count back in beats.
- **Sound effects:** one for every visible move (`CUES` in `clock.ts`). Most are made by
  `make-sfx.mjs`; pen and paper use real recordings when they are in `public/audio/sfx/`.
- Audio files are not committed. A file that isn't there is left out, so the film always renders.

## Footage
`src/footage.ts` says which clip each glass screen plays. Today they are free stock clips (Mixkit
Stock Video Free License: commercial use, no credit needed; pages listed in
`public/footage/LICENCES.txt`). Clips marked "Restricted" on Mixkit must not be used. Emmanuel's own
footage replaces them: put the clip in `public/footage/` and change the file name in `footage.ts`.

## Working on it
From `apps/film`:

```bash
npm run studio                                   # live preview: http://localhost:3210
STILL_SCALE=0.5 node scripts/stills.mjs Film-16x9 ../../docs/private/film/stills 30 255 600 900
                                                 # stills of chosen frames (look before a long render)
npm run render -- Film-16x9 ../../docs/private/film/film-16x9-raw.mp4
node scripts/master.mjs ../../docs/private/film/film-16x9-raw.mp4 ../../docs/private/film/film-16x9.mp4
                                                 # sound to -14 LUFS; the picture is copied untouched
npm run typecheck
npm run lint
```

- **Look at stills first.** A still takes seconds; the full render takes many minutes.
- **Ports:** the Studio uses 3210 and the renderer 3211 (`remotion.config.ts`), never 3000.
- **Where renders go:** `docs/private/film/` (git-ignored). Videos don't belong in git.

## Rules
- Only claims the PRD allows: no invented customers, banks, numbers or results; no real bank's logo.
  Made-up details only (the customer is "Kehinde Ogundeyi", the bank is the demo's Sandbox Bank).
- Never the word "AI" on screen: say "Assisa".
- Headlines carry no full stop. What Assisa and the customer say is written as they say it.
- Nothing flashes faster than three times a second.
- Music, footage and recorded sounds must be licensed for commercial use; keep each licence page
  listed beside the files.

## Licence
Remotion is free for individuals and for companies of up to three people; a larger company needs
Remotion's company licence. Assisa is one person today (November 2026).
