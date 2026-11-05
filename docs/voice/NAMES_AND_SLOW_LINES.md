# Names, and the voice on slow connections

Two things a customer notices first: whether Assisa gets their name right, and whether her voice flows. This note says how both work.

## Getting the name right

The goal: the name saved on the form is exactly right in at least 99% of conversations, within two tries, and nobody goes round in circles.

No listening system hears every name right the first time. It may never have heard the name, and the same sounds can be written several ways (Nwaeze, Nwa-Eze, Waeze). So Assisa never relies on the first hearing alone.

1. **Hearing.** The listening service is told a name is coming, and how Nigerian names are spelled (Igbo names often start with Nw, Nn or Ng; Yoruba names often start with Olu, Oluwa, Ade or Ogun). It gets a list of common names as hints (`server/voiceProxy.ts`). Any name works without being on the list: the list only helps the common ones come out right first time.
2. **Sounds listening drops, and names it splits.** It often drops the "N" that starts Igbo names ("Waeze" for "Nwaeze", "Gozi" for "Ngozi"), and can hear one name as two words or with a hyphen ("Ade Bayo", "Ola-Oluwa"). Assisa puts the known name back (`likelyFullName` and `likelyName` in `src/features/language/names.ts`). Two words that are each a name already ("Ada Eze", "Emeka Eze") stay two names. She says the name back anyway, so a wrong guess is caught.
   - **Titles kept apart.** "Chief Emeka Okafor" goes on the form as "Emeka Okafor"; "Chief" is kept to address the customer ("Thank you, Chief Okafor"). Prince, Princess, Eze and Igwe aren't treated as titles: in Nigeria they are often the name itself (`splitTitle`).
3. **Said back, always, with its letters.** A spoken name, or a spoken correction, is said back before it counts, spelled out so someone who can't read the screen can check it by ear: "So your name is Nwaeze David, spelled N, W, A, E, Z, E. Is that right?" Common English names (David) and titles (Chief) aren't spelled (`spellOut` in `names.ts`).
4. **Spelling that always works.** "N-W-A-E-Z-E", "N W A E Z E", "N, W, A, E, Z, E", "N. W. A…", "N double U A…", "zed", and "N for Nigeria, W for water…" are all read the same. "Space" or "then" starts the next word. Listening waits patiently while someone spells.
5. **One part at a time.** "My surname is N-W-A-E-Z-E" or a single spelled word replaces only the part it is putting right: the part it sounds like, and never a common first name like "David" unless the new word sounds like it. A spelled word that matches several parts together replaces all of them ("Ola Miposi" + "O-L-A-M-I-P-O-S-I" → "Olamiposi").
6. **No loops.** After two misses, the name goes in the typing box, ready to correct. A typed name is taken exactly as typed. Staff can also type it.
7. **Counted, never kept.** When the name is settled, the request's audit trail notes how many tries it took ("Said back and confirmed first time", "Confirmed after 1 correction", "Typed by the customer after 2 corrections"), never the name itself. That is how we check the 99%-within-two-tries goal. No audio of names is saved.

Tests: `tests/assistant/names.test.ts` (every way of saying and spelling, the real "Nwaeze David" case, the two-miss rule, the spelled read-back, the try count, titles, joined names, a whole name spelled). They are text only and spend no credit.

## The voice on slow connections

Her voice is plain 16-bit audio: 384 kbit/s, which a busy mobile network often can't keep up with. That made the voice stop for a few seconds and carry on.

- **A small buffer, like a video player.** She holds a little audio before starting (0.3 s on a good line). When the line is slower than the voice, she holds enough that the rest arrives before it runs out (`playSpeech` in `src/features/voice/tts/cloudTts.ts`).
- **Smaller audio when the line is slow** (`src/features/voice/codecs.ts`):

  | Form | Size | Sound | When |
  |---|---|---|---|
  | plain (16-bit) | 384 kbit/s | original | good line |
  | μ-law | 192 kbit/s | the same (about 38 dB signal to noise) | the browser says the line is slow, or the voice arrived well below speaking speed |
  | ADPCM | 96 kbit/s | clear, slight hiss (18–25 dB) | even μ-law arrived too slowly, or the voice ran dry again |

  The customer's answers go up as μ-law on a slow line (half the size), never smaller, so names are heard just as well.
- **Fixed lines from the nearest cache.** Lines with nothing personal in them ("May I know your name, please?") are fetched by address (GET) and cached by Vercel's CDN for a year. The next visitor gets them from the CDN at once, at no cost. Lines with a name, number or email always go by POST and are never cached or logged. The server checks this too (`fixedLine`).
- **No line left unsaid.** If her voice is slow to start, the line shows as text after a few seconds and is still spoken when the audio arrives. She waits up to 20 seconds, and tries once more if the connection drops. If a noise "interrupts" her, she stops; if no words came through, she says the line again.

Tests: `tests/voice/codecs.test.ts` and `tests/server/slowLine.test.ts`, in practice mode, at no cost.

## Where the voice travels

On the test setup (Vercel), a customer in Nigeria reaches Vercel's nearest point (London), then the function (Washington, US), then OpenAI (US). Moving the function to London wouldn't speed it up: the audio has to reach OpenAI in the US either way, and crosses the Atlantic once in both cases. What makes it faster is sending less and caching what can be cached (above).

All of it is encrypted in transit (HTTPS). Nothing is stored: no audio is saved, and the logs hold timings only.

**For a bank pilot, the voice can stay in Nigeria.** Run the app and its server where the bank's rules require (the bank's own data centre, or a data centre in Lagos), with listening and speaking models that run there too. Private listening (Whisper) already runs this way. A self-hosted voice would replace OpenAI's. Until then, OpenAI's options are its zero-data-retention terms (ask OpenAI) and regional data residency for eligible customers. Nigeria's Data Protection Act 2023 allows transfers abroad only with proper safeguards, so this is for the bank's compliance team to approve.
