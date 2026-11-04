# Focused-listening test audio

All audio here is synthetic. No real customer and no paid service was involved.

| File | What it is |
|---|---|
| `zira-*.wav`, `david-*.wav` | Speech made with the free voices built into Windows (Zira, David). Run `make-fixtures.ps1` to make them again. 16 kHz, mono, 16-bit. |
| `chrome-mic-session.wav` | Those clips as Chrome's real microphone path delivers them, with echo cancellation and noise suppression on. Captured from a headless Chrome with a fake microphone playing, in order: the customer's name, their story, then a staff member farther away. |

The tests add the bank hall themselves (`../room.ts`): distance, room echo, fan noise, keyboard clicks and chatter.

In the tests, Zira is usually the customer and David another person. The echo tests swap them: Assisa's voice is Zira and the customer is David.

Limit: two Windows voices, one female and one male, are an easier pair to tell apart than two people of the same sex. See `docs/voice/FOCUSED_LISTENING.md` §6.
