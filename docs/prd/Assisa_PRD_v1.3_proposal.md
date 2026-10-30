# PRD v1.3 proposal: printable form handoff and form upload

**Status:** Proposal, 30 Oct 2026. Not yet part of the baseline. [PRD v1.2](Assista_PRD_v1.2.md) stays the source of truth until this is approved and merged into it.

**What this changes:** two additions. Everything else in v1.2 stays as it is:
- staff-assisted service in the branch;
- the customer confirms before anything is sent;
- BVN/NIN never go through the AI;
- honest submission states;
- a bank-first pilot.

---

## 1. Why

- **Retyping risk.** With the current no-integration option (staff-mediated handoff), staff retype the confirmed request into the bank's system. That double entry can make an assisted request slower than today's process, which would miss the target of cutting staff time by 30% or more (v1.2 §26).
- **Paper is still the intake.** Many branches still take complaints on paper. For them, a filled, signed copy of the institution's own form is the simplest handoff there is.
- **Adding forms must be quick.** To work for "any institution", adding a new form has to take hours, not an engineering project.

## 2. Addition A: printable form handoff

A fourth handoff option, listed first because it needs no integration:

| # | Option | Integration needed |
|---|---|---|
| 1 | **Printable form** (new) | None |
| 2 | Staff-mediated handoff | None |
| 3 | Approved secure export | File transfer |
| 4 | Authorised API | Direct connection |

**Flow:**
1. Staff choose the service. Assisa loads the institution's own form.
2. Steps 1–6 of v1.2 §8 stay unchanged: identity gate, understand, extract, ask what's missing, read back and confirm, staff review.
3. Assisa produces the filled form as a print-ready PDF, using the institution's layout on A4.
4. The customer checks the printout and signs it by hand.
5. Staff pass it into the existing paper process and record the institution's reference number in Assisa.

**Status rules (they extend v1.2 §8 and §11):**
- After printing and before a reference is recorded, the status is **Printed, not yet submitted**. It is never "Submitted".
- The status becomes **Submitted** only once staff record the institution's reference.
- A reprint is marked as a reprint, and the audit log keeps every print event.

**On the printout:**
- a footer: "Prepared with Assisa · confirmed by customer · [date, time, branch]";
- no AI-generated content beyond the confirmed field values;
- a blank signature line, which is never filled in or simulated.

## 3. Addition B: form upload (administration)

How an institution adds a form:
1. An administrator uploads the blank form. A PDF with fillable fields is preferred; a scan or photo is accepted but needs more review.
2. Assisa suggests each field's name, type, whether it's required, and where it sits on the page.
3. **A person approves every field before the form goes live.** No form is used on suggested mapping alone.
4. Each field is given a data class (v1.2 §11, sensitive-data handling) before the form can be used (v1.2 §24, 100% of sensitive fields classified).

The AI never fills identity fields (BVN, NIN, account PINs, signatures). They're marked "Staff or customer enters" and printed as typed by a person, or left blank to be handwritten.

## 4. Data rules for uploads

- Blank institutional forms are configuration, not customer data. They're kept like any other service definition.
- **Customer documents are not uploaded in the MVP.** Any future document upload needs its own approved data flow, retention period and deletion process.
- Generated PDFs are kept for a period the institution sets, then deleted. The audit log keeps only the event, not the file.

## 5. Not included: a self-serve public version

Parked as a later experiment. The idea is that members of the public upload any form and their details, and get a filled copy back. The reasons for parking it:
- It loses what makes us different. The people we want to help are the least likely to upload documents themselves.
- It competes directly with general AI tools (ChatGPT, Adobe and other AI form fillers).
- Members of the public would upload ID documents and BVN/NIN, which conflicts with the identity boundaries in v1.2.
- There's a liability risk with legal forms when no trained person reviews them.

**If we revisit it:** start with an assisted channel, such as business centres or bank agents, rather than a do-it-yourself app.

## 6. Open questions

**Business model, to be written as a one-pager:**
- Who buys? Head of customer experience, branch operations, or compliance?
- Price hypothesis: per branch per month, or per completed request?
- ROI formula: staff minutes saved × loaded staff cost × volume, plus the cost of fewer complaints returned for correction.

**Discovery checklist (v1.2 §24 and §27):**
- [ ] 10–15 staff and customer interviews
- [ ] Time 20 real form fills today: start to accepted, including any retyping
- [ ] Collect 3 real complaint forms and note which are paper and which are digital
- [ ] Ask which handoff the pilot bank could approve fastest

**Pilot timeline:**
- The site shows 2 weeks set-up, 8 weeks live and 1 week to decide.
- That's the upper end of v1.2 §26 (1–2 weeks set-up, 6–8 weeks live).
- Confirm with the pilot bank, then align both.

**Further decisions:**
- Should the printable form be the recommended default pilot option, or one option among four?
- Do pilot banks accept a printed form generated by software, or do they require their pre-printed stock?
