# Assisa: the film

"Say it, don't write it": Assisa's film, made in code with [Remotion](https://www.remotion.dev).
Every frame is drawn from the frame number alone, so a render is the same every time. No AI video is
used, and rendering runs on this computer.

The plan and the script are kept privately in `docs/private/plans/Explainer_Film_and_Hero_Plan.md`.

## The cuts
One set of scenes makes every cut. A cut is a shape, a design and a length.

| Composition | Length | Size | What it is |
|---|---|---|---|
| `Film-16x9` | 35 s | 1920×1080 | the film (night design): the website, pitches |
| `Film-9x16` | 35 s | 1080×1920 | the film for a phone: the tablet above, the paper below |
| `Teaser-9x16`, `Teaser-16x9` | 15 s | | the teaser: chosen stretches of the same film |
| `FilmDay-16x9` | 35 s | 1920×1080 | the film in the day design |
| `FilmPop-16x9` | 35 s | 1920×1080 | the film in the pop design |

To add a cut (say, the day design for a phone), add a line to `src/Root.tsx`.

## The idea: one line
The film is one continuous take with no hard cuts, held together by one line that never stops
moving. It is Assisa's voice, drawn as a line, and it does every job:

1. **A pen that hesitates.** Close on a paper form: the pen writes a digit in the wrong box and
   scratches it out. (On the paper the line is the form's own blue-black ink.)
2. **Real hands.** The line lifts off and draws a screen; three screens of real hands and real
   paper swing through on the beat ("Which box?", "Abeg, borrow me your biro", "Please, help me
   fill this one").
3. **The turn.** The line takes the ink back off the paper, lies flat under "What if you could
   just say it?", and becomes a voice.
4. **Assisa.** The voice gathers into a point; the kiosk tablet forms around it. She asks in her
   own recorded voice, the customer answers, and the line carries each answer to the paper and
   writes it: the name, the account number box by box, the tick, the amount, the customer's words.
5. **Read back, confirmed.** The line runs down the answers, then ticks "Confirmed by the customer".
6. **Behind the counter.** The form reaches staff; one tap approves; the customer gets a ticket.
7. **Home.** The ticket's outline shrinks into the frame of Assisa's mark, the mark lands on the
   beat, the line writes her name, underlines "Don't write it", and spirals home into the mark.

## The three designs (`src/film/look.ts`)
The story, the clock and the line's path are the same; the stage and the lighting change.

- **Night:** a near-black stage lit from outside the frame. The line is lime light.
- **Day:** a bright, soft-white stage with a floor of dots and real shadows. The line is ink, and
  the words that matter sit on a lime marker.
- **Pop:** two stages, black and lime, that swap in a circle opening out from the line: black for
  the struggle, lime for the question, black for Assisa, lime behind the counter, black for her mark.

## How it is built
Everything is in `src/film/`, and everything reads one clock.

| File | What it is |
|---|---|
| `clock.ts` | **The one clock.** Every moment, in seconds, for picture and sound; the words on screen; the list of sound cues. The conversation is laid out from the real length of Assisa's recorded lines, and the cuts sit on the music's beat. |
| `layout.ts` | Where everything sits, for the wide film and the tall one. |
| `look.ts` | The three designs. |
| `setup.ts` | What a cut is made with (layout, design, which stretches of the clock it plays), and the teaser. |
| `light.ts` | The line's engine: a list of jobs in time, an arc between jobs, easing and springs. |
| `journey.ts` | The line's whole path, job by job. |
| `LightLayer.tsx` | Draws the line: head, tail, what it leaves behind, the line that becomes a voice. |
| `paper.ts` | The 3D paper through the film: its pose, what is written on it, and where a point of the form lands on the stage (so the line stays glued to a sheet that is turning). |
| `Stage.tsx` | The stage in each design, the camera (drift, push, shake), the grain. |
| `Glass.tsx` | The three screens of real footage. |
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
  placed on Assisa's arrival, and the cuts before it count back in beats. How loud it is against
  her voice is `MUSIC_LEVEL` in `Mix.tsx`.
- **Sound effects:** one for every visible move (`CUES` in `clock.ts`). Most are made by
  `make-sfx.mjs`; pen and paper use real recordings when they are in `public/audio/sfx/`.
- Audio files are not committed. A file that isn't there is left out, so the film always renders.

## Footage
`src/footage.ts` says which clip each screen plays. Today they are free stock clips (Mixkit Stock
Video Free License: commercial use, no credit needed; pages listed in
`public/footage/LICENCES.txt`). Clips marked "Restricted" on Mixkit must not be used. Emmanuel's own
footage replaces them: put the clip in `public/footage/` and change the file name in `footage.ts`.

## Working on it
From `apps/film`:

```bash
npm run studio                                   # live preview: http://localhost:3210
STILL_SCALE=0.5 node scripts/stills.mjs ../../docs/private/film/stills Film-16x9 30 255 600 -- Film-9x16 30 255
                                                 # stills of chosen frames (look before a long render)
npm run render -- Film-16x9 ../../docs/private/film/film-16x9-raw.mp4
node scripts/master.mjs ../../docs/private/film/film-16x9-raw.mp4 ../../docs/private/film/film-16x9.mp4
                                                 # sound to -14 LUFS; the picture is copied untouched
npm run typecheck
npm run lint
```

- **Look at stills first.** A still takes seconds; a full render takes many minutes.
- **Ports:** the Studio uses 3210 and the renderer 3211 (`remotion.config.ts`), never 3000.
- **Where renders go:** `docs/private/film/` (git-ignored). Videos don't belong in git.
- **Temporary files:** each render leaves a `remotion-webpack-bundle-…` folder of about 440 MB in
  the computer's Temp folder. Delete them after a batch of renders.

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
