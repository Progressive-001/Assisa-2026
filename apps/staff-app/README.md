# @assista/staff-app: Staff application prototype

**Status: clickable prototype (30 Oct 2026).** One complete assisted complaint flow, with
**synthetic data, a mock bank system and mock sign-in only.** It shows how the product works
and makes it easy to demo. It is not ready for real customers.

```bash
# from the repo root
npm install
npm run dev:staff-app       # http://localhost:5174
npm run build:staff-app
```

## The flow: one screen, one conversation (PRD v1.2 §8 and §11)

The customer talks with the **Assisa assistant** on the left (light, large text). Staff watch the
form fill in on the right (dark) and can step in at any time.

1. **Greeting and notice.** "Good morning, and welcome. I'm Assisa…" The assistant explains what it
   does and what never to share, then asks: speak, type, or have staff type. The customer can also
   choose the paper form.
2. **Name.** "May I have your name, please?" Then "Good morning, Emmanuel. It's a pleasure to help you
   today." (morning, afternoon or evening by the clock). Titles are respected: "Mrs Okafor".
3. **Identity.** Staff run the bank's own check (simulated). Assisa never asks for a BVN or NIN.
4. **"How can I help you today?"** The customer explains in their own words. The assistant is
   sympathetic, fills what it understood, then asks politely, **one question at a time**, for what's
   missing (including a phone number and account number), and checks anything it's unsure of
   ("Just to be sure: you said Monday. Do you mean Mon 26 Oct?"). Anything the customer already
   mentioned, like their phone number, isn't asked again. Staff can fill a gap; the assistant moves on.
5. **Read-back.** The assistant reads the complaint back as a card. The customer says yes, or says what
   to change ("the amount is 45,000"). If staff change a critical detail after confirmation, the
   assistant reads it back again.
6. **Staff review and send.** Staff check the form and can edit anything; changing a critical detail
   sends it back to the customer to confirm. Then: mock bank system or printable form. The assistant tells the customer the reference only
   once the bank has acknowledged it, or once staff record it from the paper process.

### The form

Staff watch the bank's **complaint form** fill in live, laid out like the paper original in the
sections Nigerian banks and the CBN ask for: A. customer details (name, account number, phone, email,
home address), B. complaint details (tick boxes for what happened and where, date, amount, transaction
reference, the customer's own words), C. what the customer wants, D. declaration, and "for bank use".
Staff click any box to correct it. The printout is the same form on one A4 page
(`src/components/ComplaintForm.tsx`).

### Other requests

If the customer asks for something that isn't a transaction complaint (renewing a card, opening an
account, a statement, updating details, a PIN reset, a loan), the assistant says so kindly, offers to
help with a complaint instead, and otherwise hands over to staff, who see what the customer wanted.
If an answer isn't understood twice, it stops repeating itself and offers the buttons or staff help.

### The assistant (free, no AI service)

`src/lib/agent.ts` is an on-device conversation engine: no API key, no server, no cost. It understands
amounts ("₦50,000", "50k", "fifty thousand naira"), dates ("yesterday", "last Monday", "3 October"),
places, and what the customer wants, and it never invents a value. Every message is redacted
**before** anything reads it. It returns a `Turn` (what to say, what changed), so a real AI service
can replace `respond()` later without changing the screens.

### Voice

Uses the browser's built-in speech: it reads the assistant's messages aloud and, if the customer chose
to speak, listens again after each question. Works in **Chrome or Edge on `localhost`** (the microphone
needs a secure page, so the network address `192.168…` won't work). Chrome sends the audio to Google's
speech service, so this is for demos with made-up details only; the screen says so. A pilot needs a
bank-approved speech service (PRD v1.2 §9).

## Rules it demonstrates

- **Honest status:**
  - Submitted only after the bank system acknowledges the request, or after staff record the bank's reference for a printed form.
  - No reply means it stays **Pending**.
  - Unreachable means **Failed**: not sent, and safe to retry with the same request key, so it is never duplicated.
- **Sandbox references** start with `SBX-`, so they can't be mistaken for real bank references.
- **Where each value came from** is shown on every field: customer said, AI inferred (with a confidence score), or staff entered.
- **Nothing is invented.** Missing values are asked for. A low-confidence critical value must be checked with the customer before the request can move on.
- **Nothing is stored in the browser.**
  - All state is in memory only: no localStorage and nothing in the URL.
  - Signing out, or 10 minutes without activity, clears everything. A warning appears 1 minute before.
- **Voice is shown but switched off** until a speech service is approved for customer data.
- **The printed form:**
  - fits one A4 page;
  - the signature line stays blank;
  - the footer reads "Prepared with Assisa · confirmed by customer".

## Code map

| Path | What it is |
|---|---|
| `src/data/workflow.ts` | The one workflow: its fields, follow-up questions, which fields are critical, and how each is handled (`ai` or `staff-only`). Also the demo staff and sample phrases. |
| `src/lib/agent.ts` | The assistant: notice, questions, checks, read-back, corrections. |
| `src/lib/understand.ts` | Reads amounts, dates and details from words. `redact()` runs first. |
| `src/hooks/useVoice.ts` | Browser speech: listen and speak. |
| `src/components/ChatPanel.tsx`, `StaffPanel.tsx` | The two sides of the request screen. |
| `src/lib/mockBank.ts` | Mock bank system with idempotency keys. |
| `src/lib/fields.ts` | Field helpers: display, needs-check, blockers. |
| `src/store.ts`, `src/StoreProvider.tsx` | In-memory state, audit trail, branch scoping, inactivity timeout. |
| `src/screens/RequestScreen.tsx` | The one-screen assisted request. |
| `src/components/SendPanel.tsx` | Sending and status. Used by the request screen and the request details page. |
| `src/components/PrintSheet.tsx` | The printable form. |

## Before real use

The PRD's conditions still apply:
- the bank's sign-in and approved notice wording;
- an approved speech service before voice is switched on;
- a real backend over a documented REST contract, never a direct database connection;
- the bank's chosen way of receiving requests;
- a security and privacy review.
