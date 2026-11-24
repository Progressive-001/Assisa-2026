# Zaapi, read properly: everything they do, and what Assisa should take from it

_Research for the Product Owner, 15 Nov 2026. Everything below is from Zaapi's own public pages
(zaapi.com: home, pricing, the five product pages, about, FAQs) — not from inside their app, which
needs an account. Where a claim is theirs and we cannot verify it, it is marked "claimed"._

Why this document exists: the ask was "I really want to know everything they are doing, and also do
so like that with Assisa company". So this is two things — an honest inventory of a company that has
been at this a while, and a decision about which of it belongs to Assisa, which does not, and why.

---

## 1. What Zaapi is

An omnichannel **customer-conversation platform** for commerce, built for Southeast Asia. It pulls a
seller's chats from WhatsApp, Facebook, Instagram, LINE, TikTok Shop, Shopee, Lazada, email,
Shopify, HubSpot and a website widget into one inbox, then layers AI agents, automations, broadcast
marketing and analytics on top.

| | |
|---|---|
| Founded | 2020–21, launched in Thailand; headquarters Singapore |
| Founders | Wilfried Buiron (per the public profile) |
| Backing | Partech, Global Founders Capital, Flourish Ventures, 1982 Ventures, Iterative, XA Network, Sketchnote — a $4M seed |
| Size | 11–50 employees |
| Languages | English and Thai |
| Platforms | Web app, plus iOS and Android agent apps |
| Status | Commercial SaaS, 7-day free trial, enterprise tier |

Their own vision line: *"A Future Where AI Meets Empathy"* — AI efficiency with a human-focused
interface, so support teams can focus on relationships rather than transactions.

## 2. Everything they sell

### The unified inbox
One place for every channel; unlimited channels and accounts on every plan. Their new emphasis is
**case-based queues**: custom queues for urgent tickets, VIP customers, order issues. Reusable saved
replies for the repetitive answers (shipping, returns, payment confirmation). Internal collaboration
on a ticket — support, ops and sales talking behind the scenes without the customer seeing it.
Bulk actions, assignment, status and tagging automated. Three states: Open, Follow Up, Closed.

### The AI agent
This is the part closest to Assisa, so it is worth being precise about.

- **Train it in minutes** from three inputs: links from your own website, quick replies, and
  uploaded FAQ / knowledge-base documents.
- **Test before launch** in a simulator, to find gaps and tune answers.
- **Deploy with guardrails**: it answers, or steps in only when a customer has waited too long, or
  only outside office hours.
- **Handoff is the safety valve**: a question it cannot answer is transferred to a human agent
  automatically.

That is a **retrieval-and-answer** agent. It knows what your business has written down and repeats
it well. It does not read a specific customer's form, and it does not produce a filled document.

### Automations (their Flow Builder)
No-code canvas with drag-and-drop nodes, starting from templates. Their published examples:

- route by intent (refund → support, tech issue → devs);
- turn Facebook comments into conversations and DMs;
- out-of-hours replies;
- auto-label by keyword or intent, with label analytics;
- marketplace review automation by rating, keyword and sentiment, with human oversight.

### Broadcast
Segment customers by behaviour and send campaigns over LINE and WhatsApp; measure what converted.

### Analytics
Cross-channel performance in one report; per-agent KPIs (response time, volume); label-based trend
reporting for "cases" like complaints and returns; and conversation-attributed revenue.

### The commercial model

| Plan | Monthly | Included | Extra seat |
|---|---|---|---|
| Basic | $59 | 3 seats, inbox, LINE broadcast, AI agent* | $26 |
| Pro | $97 | + full analytics, automation flows, Shopify/HubSpot | $37 |
| Advanced | $134 | + webhooks/HTTP actions, marketplace triggers, AI auto-translate, full history export, OpenAPI & MCP | $49 |
| Enterprise | Custom | custom reports, account manager, enterprise security | — |

Yearly saves 25%. Pricing is per **seat per month** — a very effective model for a tool a support
team lives inside all day, and a bad one for a kiosk that has no seats.

### How they sell it
The standard SaaS motion, done well: free trial with no card, "book a demo", a published help centre
and blog, G2 rating displayed (4.7/5), a system-status page, sub-processor list, DPA, and a client
wall — Unilever, Coca-Cola, Nestlé, LEGO, Nintendo, Razer, M&S, Colgate, Estée Lauder, L'Oréal,
Lazada, TikTok. Case studies with named people and a country. Localised site variants (`/en-my`), a
comparison-page strategy ("Zaapi vs Page365"), and use-case pages split three ways: support, sales,
marketing.

## 3. What is genuinely good, and worth copying

1. **The site is organised by capability, not by technology.** Five product pages, each one job.
   A buyer can find the page for the problem they already know they have. Assisa has one Product
   page covering everything.
2. **Every capability page shows the product.** Screenshots and captioned rows, not paragraphs. No
   claim without a picture next to it.
3. **A comparison page against the obvious alternative.** "Zaapi vs Page365" is not vanity; it is
   where the buyer's hesitation is answered.
4. **Named customers, named people, named countries.** Even their rounded numbers ("0+ messages
   sent") are a place they intend to put real figures.
5. **Trust furniture a procurement team looks for**: system status, sub-processors, DPA, security
   posture, an enterprise tier.
6. **A free trial that needs no card**, and a demo booking for the ones who want a human.
7. **The AI handoff rule**: when it cannot answer, it says so and gets a person. That is a
   principle Assisa already holds, and it should be visible on the site, not buried.

## 4. Where copying them would be wrong for Assisa

This matters as much as the list above. Zaapi sells *conversation throughput*; Assisa sells *one
form, correctly filled, for someone who finds forms hard*. Several of their moves would actively
damage that.

| Zaapi does | Why Assisa must not |
|---|---|
| Per-seat pricing | An Assisa branch has a kiosk and a handful of staff, not 50 agents. Seats price the wrong thing. |
| Broadcast and campaigns | It is marketing to customers. Assisa is a service for a person in front of you. Nothing in the product should be able to push a message at a customer. |
| Auto-translate with AI | English first, more languages only after native-speaker testing, is the standing rule. A toggle that invents fluent Yoruba is a lie in a language nobody on the team can check. |
| AI that "sounds like a staff member" | Assisa is explicit that it is not staff and does not decide. The voice should be warm and plain, never pretending to be a person. |
| Marketplace review automation | Not our domain, and it is reputation management, not service. |
| Leaderboards of agent KPIs | Measuring throughput per agent invites the very pressure that makes people skip the read-back. Measure completion and accuracy, not speed. |
| Unlimited AI answers on a plan | Every reading is a paid call. Assisa's caps (one read a visitor a day, 25 a day in the demo) are the honest design, not an upsell. |

Two structural differences worth naming plainly, because they will come up in every sales
conversation:

- **Zaapi asks "how many conversations can you handle?"** Assisa asks "did this person get their
  request filed correctly, without being sent to a desk?"
- **Zaapi's AI knows what the business wrote.** Assisa's must know what *this customer said*, and
  show where each value came from. Provenance is the product. Zaapi has no equivalent.

## 5. What "do so like that with Assisa" should mean

Taking the shape of their go-to-market without taking their product. Concretely, this round:

1. **Capability pages, one per job** — starting with two: *The conversation* (how a spoken sentence
   becomes a confirmed form) and *Filing & tracking* (what happens after Confirm). Zaapi's five
   product pages are the model; Assisa's one Product page becomes the hub.
2. **Every claim carries a picture** — Assisa already owns the strongest asset in this category: a
   real, working, clickable demo. Lead each capability page with it.
3. **Named proof and honest status** — Assisa cannot show a client wall yet, and must not invent
   one. The honest version ("preparing the first pilot, 2–3 branches, measured against today's
   process") is the differentiator, not a weakness.
4. **Trust furniture** — security, privacy, DPA-style detail and a status page are things a bank's
   procurement team asks for by name. Security and Privacy pages exist; they should be linked the
   way Zaapi links its sub-processors, from the footer of every page.
5. **A comparison page** — the obvious one is against *the paper form and the desk*, which is the
   real alternative, not another vendor.

Deliberately **not** copied this round: broadcast, reviews, auto-translate, seat pricing,
leaderboards.

## 6. The pages built from this reading

- `/product/conversation` — the conversation capability: intake, one question at a time, read-back,
  confirm. Ends where Zaapi's flow ends and Assisa's begins: a filled form with provenance.
- `/product/filing` — filing and tracking: the four approved handoffs (print, staff-mediated, export,
  API), and honest status — Submitted only on acknowledgement.

Both are added to the Product menu and to the footer, so the site is organised the way a buyer
looks for it.
