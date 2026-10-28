# Product Requirements Document (PRD)

**Version:** 1.2 (consolidated MVP specification)

**Status:** Working product specification for discovery and prototype planning; not a compliance certification. Production use requires bank approval, security/privacy review, and validated integrations.

### Version 1.2 change summary

This revision incorporates the sensitive-identity handling requirements and closes key planning gaps by making the consent/identity gate explicit, defining an identity handoff that bypasses ordinary AI processing, deciding how language support is gated, clarifying pilot integration and network-failure behavior, quantifying pilot success measures, and defining stage-gate exit criteria.

### Product decisions and boundaries

- **Initial form factor:** responsive web application used by trained bank staff on an existing bank laptop, desktop, or tablet.
- **MVP workflow:** one bank-approved complaint intake workflow. Select the exact complaint type after discovery; unauthorized-transaction complaints are a candidate, not an assumed final choice.
- **Customer interaction:** staff-assisted voice, text, and touch; customer confirmation is required before submission.
- **Identity data:** BVN/NIN verification is not part of Assista's ordinary AI conversation pipeline. Use only a bank-approved secure handoff when a workflow requires identity verification.
- **Language:** English is the engineering baseline. Nigerian Pidgin and relevant local languages are tested during discovery and enabled for a pilot only when accuracy and customer comprehension meet agreed thresholds.
- **Integration:** prototype against synthetic data and a mock adapter. A live pilot uses only a bank-approved handoff: secure structured export or authorized API, as selected by the bank.
- **Network:** the MVP is online-only. It must fail safely and must never claim submission without a downstream acknowledgement.
- **Audio:** raw audio is not retained by default. A bank-approved speech-processing path, provider retention terms, and data-flow assessment are release gates for live use.

## 1. Product Overview

### Working Product Name
**Assista**  
*Working name only. Final brand name will be decided later.*

### Product Category
B2B SaaS / Accessibility / Assisted-Service Infrastructure

### Initial Industry
Banking

### Initial Use Case
Assisted customer complaint and service-request intake inside bank branches.

### Product Vision

Build a platform that allows people to access institutional services without being forced to understand or complete complicated forms themselves.

The customer should be able to explain what they need naturally through speech, text, or assisted interaction. The platform converts that request into the institution's required structured information, confirms the information with the customer, and submits it through the institution's approved workflow. Sensitive identity fields such as BVN and NIN follow a separate bank-approved secure verification route and are excluded from ordinary AI conversation processing.

### Vision Statement

> **People shouldn't have to understand how an institution works in order to get help from it.**

---

# 2. Problem Statement

Many institutional services require customers to complete forms before receiving assistance.

This creates significant friction for:

- Elderly customers
- People with low literacy
- People who have difficulty writing
- People with visual or physical disabilities
- People who are not comfortable with the language of the form
- Customers who find formal institutional documents confusing

A customer may know exactly what they want but still struggle with the process of communicating that request in the format required by the institution.

### Example

A customer wants to make a complaint:

> "₦50,000 was deducted from my account and I did not authorize it."

Instead of simply explaining this to staff, the customer may receive a form containing fields such as:

- Name
- Account number
- Date
- Transaction type
- Amount
- Complaint category
- Description
- Supporting information
- Signature

The staff member may then need to help the customer complete it manually.

This creates:

- Longer service times
- Customer stress
- Data-entry errors
- Incomplete forms
- Staff workload
- Poor accessibility
- Repeated explanations

---

# 3. Product Opportunity

Instead of making customers complete institutional paperwork directly, the platform creates an **assisted conversation layer** between the customer and the institution.

### Traditional

Customer
→ Paper/Form
→ Staff
→ Institution

### Assista

Customer
→ Conversation
→ Assisted Service Platform
→ Structured Request
→ Customer Confirmation
→ Institution Workflow

The institution keeps control of its underlying business process.

The platform improves how customers enter that process.

---

# 4. Initial Product Scope

The first version will focus on:

> **Bank complaint intake**

The platform will allow bank staff to assist customers in creating a structured complaint without forcing the customer to manually complete the entire complaint form. MVP includes one complaint workflow selected after research with the pilot bank; an unauthorized-transaction complaint is a candidate, not a fixed assumption.

**Identity-data boundary for MVP:** Assista may collect ordinary complaint details required by the bank's approved process, but it must not independently collect or verify BVN or NIN. If a workflow requires a sensitive identifier or formal identity verification, the product must hand off to the bank's approved secure interface or staff-controlled process. The MVP should not send BVN/NIN to AI services or store them in general conversation records.

### Example

Customer:

> "I want to complain because ₦50,000 was taken from my account."

Platform:

> "I understood that ₦50,000 was deducted without your authorization. Is that correct?"

Customer:

> "Yes."

Platform asks only the missing required questions.

The customer confirms.

The platform generates the structured complaint and sends it through the approved bank workflow.

---

# 5. Target Users

## Primary User: Bank Staff

The staff member operates the application.

Responsibilities:

- Start a service request
- Select service type
- Assist customer
- Review extracted information
- Correct errors
- Confirm submission
- Complete workflow

## Secondary User: Customer

The customer is the beneficiary.

The customer:

- Explains what they need
- Answers questions
- Reviews/confirms information
- Receives a reference number or acknowledgement

## Administrative User: Bank Manager

Uses the administration dashboard to monitor:

- Requests
- Completion rates
- Staff activity
- Average processing time
- Errors
- Service demand

## Platform Administrator

Manages:

- Organizations
- Users
- Configuration
- System health
- Security
- Integrations

---

# 6. Product Goals

## Primary Goals

1. Reduce customer stress.
2. Make institutional services easier to access.
3. Reduce form-completion friction.
4. Improve information completeness.
5. Reduce preventable data-entry errors.
6. Reduce staff assistance time.
7. Improve accessibility.
8. Create an auditable digital workflow.

## Secondary Goals

1. Support multiple languages.
2. Support voice interactions.
3. Support users with accessibility needs.
4. Integrate with institutional systems.
5. Create reusable workflow infrastructure for other industries.

---

# 7. Non-Goals for MVP

The MVP will NOT:

- Replace bank staff.
- Replace bank core-banking systems.
- Perform banking transactions independently.
- Make autonomous financial decisions.
- Replace KYC processes.
- Independently collect or verify BVN/NIN outside a bank-approved secure workflow.
- Store BVN/NIN in ordinary conversation history, analytics, logs, or AI prompts.
- Replace signatures or biometric requirements.
- Provide legal advice.
- Decide whether a complaint is valid.
- Automatically submit sensitive information without customer confirmation.
- Serve every banking workflow at launch.

---

# 8. Core User Journey

The workflow must show a clear consent/notice step and an identity gate before conversational intake. Not every complaint requires BVN or NIN; the bank-approved service definition determines whether identity verification is required.

## Start: staff authentication and service selection

1. Staff signs in through the approved staff authentication method.
2. Staff selects **New Assisted Request** and the configured complaint workflow.
3. Assista displays a short, bank-approved notice explaining the purpose of assistance, what information will be captured, how voice/text processing works, and what alternatives are available.
4. The customer provides the acknowledgement or consent required by the bank-approved process. Do not assume consent is the sole lawful basis for every processing activity; the institution's privacy/legal review determines the appropriate notice and legal basis.
5. If the customer declines voice processing, offer an accessible text/touch or staff-assisted alternative without penalizing the customer.

## Step 1: identity gate, only where required

The workflow checks its configuration to determine whether the bank requires an identity check before proceeding.

- If no identity check is required for this workflow, continue to the complaint conversation.
- If an identity check is required, staff routes the customer to the bank-approved identity-verification interface or staff-controlled procedure.
- BVN/NIN entry must not appear as an ordinary conversational field and must not be sent to the ordinary generative-AI pipeline.
- Where the approved integration supports it, Assista receives only a minimal result (for example, verified, not verified, pending, or an opaque scoped reference).
- If no approved route is available, staff follows the bank's existing process. Assista must not invent a verification method or claim that verification succeeded.

## Step 2: understand the request

The customer explains the problem in their own words, or staff enters the explanation if voice is not suitable.

Example:

> "₦50,000 was deducted from my account yesterday and I don't know why."

Voice input may only use a speech-processing path approved for the bank's data handling requirements. If that requirement is not met, voice capture must remain disabled for live customer data.

## Step 3: extract and structure ordinary complaint information

The system identifies relevant fields from approved content, for example:

```text
Request type: Complaint
Issue: Transaction not recognized
Amount: ₦50,000
Date: Customer said "yesterday"
Description: Customer's account of what happened
```

Dates such as "yesterday" must be resolved to a concrete date using the session's local date, then confirmed with the customer. The system must distinguish customer-provided data from AI-inferred or staff-entered data.

## Step 4: identify missing information

The system compares collected fields against the bank-configured schema and asks only necessary follow-up questions.

Example:

> "What date did the transaction occur?"

The system must not invent missing values. Uncertain critical values must be asked again or entered by staff and confirmed.

## Step 5: read back and confirm

Assista presents or reads back the information that will be submitted. Critical fields include, where applicable, complaint category, transaction amount, date, and requested resolution.

The customer can confirm or correct the information. A confirmation is recorded for the fields and version of the request actually submitted. If an edit changes a critical field after confirmation, confirmation must be repeated.

## Step 6: staff review

Staff reviews the structured complaint, missing-field checks, and any low-confidence extraction. Staff corrections are attributed to the staff user and recorded in the audit trail. Raw BVN/NIN values and authentication secrets must not appear in the ordinary review screen.

## Step 7: submit through the approved workflow

The MVP may use one of these explicitly configured modes:

1. **Prototype:** mock/sandbox submission using synthetic data only.
2. **Pilot without an API:** staff reviews the structured output and transfers it into the bank's existing system using a bank-approved procedure. Any export must use the bank-approved format and secure channel.
3. **Pilot with an API:** submit through an authorized, bank-approved integration in its approved environment.

Assista must not represent a request as submitted merely because the user clicked Submit. It must receive an acknowledgement from the receiving workflow or clearly show **Not submitted / Pending**.

## Step 8: reference and outcome

Show the bank-generated reference number when one is returned by the bank's workflow. Do not invent a reference that could be mistaken for an official bank reference. If the bank does not issue one through the integration, show the actual submission status and the bank-approved next step.

The reference may be displayed, printed, sent by an approved SMS integration, or communicated verbally, subject to the bank's process.

## Failure and fallback

- If the network or bank system is unavailable, prevent duplicate submission and show an explicit status.
- The MVP does not queue sensitive requests for offline submission and does not cache sensitive form data in `localStorage`, browser cache, or a service worker.
- During a brief interruption, the in-memory draft may remain available for retry until the configured inactivity timeout. It must be cleared on timeout or logout.
- If the request cannot be safely resumed, staff uses the bank's existing complaint process.
- Never show a success screen or reference until downstream acknowledgement has been received.

---

# 9. Interaction Modes

## Voice

The customer may describe the request in natural speech. Live voice use is gated on an approved speech-processing architecture, provider terms, retention controls, and bank security/privacy approval. Raw audio is not retained by default.

## Text

Staff or customer can type the customer's words. Sensitive identifiers must not be entered into ordinary narrative fields. Where a sensitive value is unexpectedly entered, the interface must stop or quarantine the value and provide a secure-handoff path.

## Touch

Large, simple options let customers select service types and confirm or correct information.

## Staff Assistance

Staff can support customers who cannot or do not wish to speak, read the screen, or use touch controls. Staff remain responsible for following the bank's rules and must not bypass secure identity workflows.

## Read-Back

Display or read the request back in plain language. Sensitive identifiers are masked and not read aloud in full by default. The customer must be able to pause, correct, or decline before submission.

## Secure Identity Handoff

BVN, NIN, and other identity-verification identifiers follow a separate bank-approved route. The route must be visually and technically separated from ordinary AI conversation processing. Where possible, Assista receives only the minimum verification status or a scoped opaque reference. If an authorized integration is unavailable, the bank's existing process is the fallback.

---

# 10. Accessibility and Language Policy

Accessibility is a core requirement, not an optional enhancement. The web app should support:

- Large text and scalable browser zoom
- High contrast and clear typography
- Plain-language prompts
- Voice, text, and touch interaction
- Audio read-back when enabled and appropriate
- Keyboard navigation and visible focus states
- Touch-friendly controls with generous target sizes
- Short, recoverable steps
- Easy correction of misunderstood information
- No penalty for declining voice input
- Clear fallback to staff assistance or the bank's existing process
- Masked display of sensitive identifiers

## Language rollout

- **Engineering baseline:** English.
- **Discovery:** test English and Nigerian Pidgin comprehension with representative users. Identify which local languages are required at the candidate pilot branch.
- **Pilot gate:** enable any additional language only after testing transcription, field extraction, read-back comprehension, and critical-field accuracy against agreed thresholds with native speakers.
- Do not advertise support for Yoruba, Hausa, Igbo, Nigerian Pidgin, or any other language until that language has passed the agreed evaluation. A staff-assisted text/touch path remains available if speech quality is insufficient.

---

# 11. MVP Features and Acceptance Criteria

## Staff application

### Authentication and session management

- Staff login/logout through the agreed pilot authentication method.
- Role-based access and organization/branch scoping.
- Session timeout and safe screen lock behavior.
- Do not place sensitive values in URLs or client-side persistent storage.

### Dashboard

Display:

- New assisted request
- Requests in progress
- Completed requests
- Submission failures/pending acknowledgements
- Recent activity within the staff member's authorization scope

### Service selection

- MVP includes one bank-approved complaint workflow.
- Exact complaint category is selected after research with the pilot institution.
- The workflow must be configuration-driven enough to add more fields later, but general workflow-builder functionality is out of scope for MVP.

### Notice and consent/choice

- Display the approved notice before capturing voice or personal information.
- Capture the acknowledgement/choice required by the bank-approved procedure.
- Offer text/touch/staff-assisted intake if the customer declines voice.
- Do not treat a consent click as a substitute for the bank's legal/privacy assessment.

### Identity gate and secure handoff

- Check the configured workflow to determine whether identity verification is required.
- If required, route to an authorized bank interface/procedure.
- Do not ask for BVN/NIN in the ordinary conversation, transcript editor, or complaint-description field.
- Receive only a minimum approved result or opaque reference when supported.
- If verification is pending, failed, unavailable, or ambiguous, show that exact state and follow the bank-approved fallback. Never claim verified without an authorized result.

### Assisted intake

- Voice input only through the approved speech path.
- Text/touch input and staff-assisted alternatives.
- Guided follow-up questions based on missing required fields.
- Structured extraction of approved ordinary fields.
- Clear source attribution: customer-provided, AI-transcribed, AI-inferred, staff-entered, or system-generated.
- No invented values. Low-confidence critical fields require another question or manual entry plus confirmation.

### Review and confirmation

- Show all fields that will be submitted.
- Mask sensitive fields where display is authorized at all.
- Require explicit customer confirmation of critical fields before submission.
- Repeat confirmation after any later change to a critical field.
- Record who edited each value and when.

### Submission and reference

- Use a mock adapter with synthetic data during initial development.
- Use only the institution-approved export or API mode for a pilot.
- Prevent accidental duplicate submission through idempotency keys or equivalent controls where technically possible.
- Show a bank-generated reference only when received from the bank workflow.
- Clearly distinguish Draft, Pending, Submitted, Rejected, and Failed.

### Sensitive-data handling

- Classify each form field by sensitivity and processing route.
- Exclude raw BVN/NIN, PINs, passwords, OTPs, and other secrets from ordinary LLM prompts, application logs, analytics, crash reports, and support tooling.
- Use an approved speech-processing path with reviewed retention, training, region, subprocessor, and deletion behavior before using live customer voice data. Use bank-controlled/on-device processing or disable live voice if required controls are unavailable.
- Raw audio is not retained by default.
- Any detected sensitive value in a transcript must be quarantined/redacted before downstream AI, logs, analytics, and review screens. This control must be tested; prompting alone is not sufficient.
- A technical data-flow review must establish which component can see audio before the live pilot is approved.

### Online-only behavior

- The MVP requires connectivity to submit.
- Do not persist sensitive request contents in localStorage, browser cache, service-worker cache, or an offline queue.
- If connectivity is interrupted, show the unsent state. Keep any in-memory draft only until retry or the configured inactivity timeout, then clear it.
- If downstream acknowledgement is missing, the request remains Pending/Unknown, not Submitted.

---

---

# 12. Bank Administration

Administrators should eventually be able to configure:

- Service types
- Required fields
- Question wording
- Branches
- Staff
- Roles
- Workflow rules
- Escalation rules
- Language settings

Example:

For the configured **Complaint** workflow, the required fields may include name, account number or approved customer reference, issue, date, amount, description, and supporting evidence. The pilot bank must approve the exact field set and identity requirements.

The system should dynamically generate the appropriate intake flow from the service schema.

---

# 13. Data Model

Core entities should support tenant isolation and field-level processing controls.

### Organization

- `id`
- `name`
- `status`
- `created_at`

### Branch

- `id`
- `organization_id`
- `name`
- `location` (only as required)
- `status`

### Staff User

- `id`
- `organization_id`
- `branch_id`
- `role`
- `name`
- `email`
- `status`

### Customer Session

- `id`
- `branch_id`
- `staff_id`
- `customer_reference` (bank-approved, minimized reference)
- `service_type`
- `notice_version`
- `acknowledgement_status`
- `status`
- `created_at`
- `completed_at`

### Service Definition

- `id`
- `organization_id`
- `name`
- `category`
- `active`
- `identity_check_required`
- `approved_submission_mode`
- `retention_policy_reference`

### Service Field

- `id`
- `service_id`
- `name`
- `field_type`
- `required`
- `validation_rule`
- `sensitivity_classification` (ordinary, personal, sensitive_identifier, authentication_secret)
- `processing_route` (conversation, staff_entry, bank_secure_handoff, excluded)
- `retention_policy_reference`

### Request

- `id`
- `session_id`
- `service_id`
- `status`
- `submission_attempt_id` or equivalent idempotency identifier
- `submitted_at`
- `bank_reference_number` (only if returned by the bank)

### Request Value

- `id`
- `request_id`
- `field_id`
- `value` (only when collection and storage are approved for that field)
- `source` (customer, transcription, AI inference, staff, system)
- `confidence` (where applicable)
- `confirmed`
- `sensitivity_classification`
- `masked_display_value` (where applicable)
- `retention/deletion status`

Do not store raw BVN/NIN simply because a destination form contains such a field. Prefer an authorized verification outcome or scoped opaque reference where the bank integration permits it.

### Identity Handoff Event

- `id`
- `session_id`
- `identity_type` (e.g., BVN or NIN, without storing the value)
- `route/provider identifier`
- `status` (not required, initiated, pending, verified, not verified, unavailable, failed)
- `opaque_reference` (if returned and approved)
- `initiated_by`
- `completed_at`
- `retention_policy_reference`

This entity must not contain the raw identifier or authentication secret.

### Audit Event

- `id`
- `organization_id`
- `request_id`
- `user_id` or authorized service identity
- `action`
- `timestamp`
- `metadata` (must not contain raw BVN/NIN, PINs, passwords, OTPs, full audio, or other secrets)

Audit records should capture that a secure check occurred, who/what performed it, status, and timestamp without copying the identifier into the audit log.

---

# 14. AI Responsibilities and Exclusions

AI should perform limited, testable tasks.

## Allowed for approved content

- Speech transcription through a bank-approved processing path
- Intent classification
- Information extraction for ordinary fields
- Identification of missing required information
- Drafting plain-language follow-up questions from a configured schema
- Translation only for languages that have passed evaluation
- Summarization of approved, minimized content

## Excluded from ordinary AI processing

- Raw BVN and NIN values
- PINs, passwords, OTPs, and authentication secrets
- Raw values entered through a bank secure identity-verification interface
- Data that the bank's approved data-flow assessment excludes from the AI provider

These exclusions must be enforced in the data pipeline and architecture. A prompt telling the model to ignore sensitive information is not a sufficient control. Provider processing region, training use, retention, logging, subprocessors, and deletion behavior must be documented and approved before live use.

## Not allowed to autonomously decide

- Complaint validity
- Financial outcomes or refunds
- Account changes
- Transaction approvals
- Identity verification results
- Regulatory or eligibility decisions

AI assists the workflow; it does not own the decision.

---

# 15. Human-in-the-Loop

For MVP, the default ordinary complaint path is:

**Customer statement -> Sensitive-data controls -> Structured extraction -> Staff review -> Customer read-back/confirmation -> Approved submission route.**

Identity verification follows a separate route when the configured workflow requires it:

**Identity gate -> Bank-approved secure interface/process -> Minimal status or opaque reference -> Return to ordinary workflow.**

The identity path must not pass raw BVN/NIN through the ordinary AI extraction stage. Staff review does not authorize bypassing the bank's identity procedure. Any critical field changed after confirmation must be confirmed again before submission.

---

# 16. Security Requirements

Because financial and identity information may be involved, the following are release requirements, not optional enhancements:

- TLS for network communication.
- Encryption at rest where data is retained.
- Role-based access control and least privilege.
- Organization and branch tenant isolation.
- Staff authentication, session timeout, and re-authentication for privileged actions where required.
- Audit logging with secret/PII-safe metadata.
- Secure secrets management and key rotation.
- API authentication, rate limiting, input validation, and abuse controls.
- Idempotent submission or equivalent duplicate prevention.
- Secure deletion and documented retention policies.
- Field-level sensitivity classification and routing.
- Default masking for BVN/NIN and other sensitive identifiers.
- No raw BVN/NIN, PIN, password, OTP, or authentication secrets in ordinary AI prompts, application logs, analytics, crash reports, support tools, or URLs.
- A separate bank-approved identity handoff rather than replicating an identity database.
- Documented behavior when the bank identity service, transcription service, or bank submission API is unavailable.
- Threat modeling and security review before live data is used.

PINs, passwords, OTPs, and full authentication secrets must never be collected during ordinary complaint intake. The product must not imply that a masked field alone makes the underlying data flow safe.

---

# 17. Privacy Requirements

The product must follow data-minimization and purpose-limitation principles. Collect only information needed for the configured workflow, and define retention and deletion behavior before a pilot.

The platform must distinguish between:

- Customer-provided data
- AI-transcribed data
- AI-inferred data
- Staff-entered data
- System-generated data
- Verification result returned by an authorized identity system

Every important field must retain source/provenance information without exposing sensitive values in logs.

## Notice, consent, and customer choice

- Display bank-approved plain-language notice before capturing customer voice or personal information.
- Capture required acknowledgement/consent and notice version according to the institution's reviewed process.
- Do not assume consent is the sole legal basis for all processing; this must be confirmed by the bank's privacy/legal review.
- If a customer declines voice input, provide an accessible staff-assisted text/touch alternative where the bank's process permits.
- Record the customer's choice without retaining unnecessary personal content.

## Identity and sensitive-data workflow

BVN and NIN are not ordinary conversational fields. When an approved workflow requires identity verification:

1. The interface explains the purpose of the identity check using bank-approved wording.
2. The customer is routed to a bank-approved secure interface or staff-controlled verification process.
3. The raw identifier bypasses Assista's ordinary generative-AI pipeline. If a permitted bank integration requires the value to pass through Assista, that exception must be explicitly documented, separately protected, approved by the bank, and reviewed before implementation; it is not the default design.
4. Where supported, Assista receives only the minimum status or scoped opaque reference needed to continue.
5. If the approved route is unavailable, ambiguous, or fails, Assista shows the exact state and staff follows the bank's existing process.
6. Assista must never claim that BVN/NIN was verified without an authorized verification response.
7. PINs, passwords, and OTPs are never requested by Assista.
8. Raw audio is not retained by default. Any speech provider's processing and retention behavior must be approved. If the required controls cannot be achieved, live voice intake is disabled and staff-assisted text/touch is used.
9. If an identifier is unexpectedly detected in a transcript, quarantine and redact it before downstream LLM processing, logs, analytics, and review display. The team must not claim this control prevents upstream exposure unless the audio/transcription architecture proves it.

These are architectural requirements. They require a documented data-flow review, bank approval, appropriate privacy/legal review, and technical tests before processing real customer data.

---

# 18. Auditability

For each request, maintain a minimal event history such as:

```text
09:41  Session started
09:42  Bank-approved notice shown; customer choice recorded
09:43  Customer statement captured through approved route
09:44  Ordinary complaint fields extracted
09:45  Staff corrected date
09:46  Customer confirmed critical fields
09:47  Bank workflow acknowledged submission
09:47  Bank reference received
```

Audit events should show actor, action, timestamp, request status, field provenance, and identity-handoff status where applicable. Do not duplicate raw audio, BVN/NIN, PINs, passwords, OTPs, or full authentication secrets into audit metadata.

---

# 19. Technical Architecture

The architecture must physically separate ordinary conversation/AI processing from the secure identity-verification path.

## Ordinary intake path

**Staff web app -> Authenticated API -> Workflow engine -> Approved speech/text processing -> Sensitive-data controls -> Structured extraction -> Staff review -> Customer confirmation -> Approved bank submission -> Acknowledgement/reference.**

## Secure identity path

When the configured workflow requires an identity check, the workflow engine routes the customer to the bank-approved secure identity interface or staff-controlled process. That route bypasses the ordinary AI extraction stage. Assista receives only the minimum approved verification status or opaque scoped reference needed to continue, where supported. Raw BVN/NIN values are not copied into ordinary request values or audit metadata by default.

## Implementation rules

- The prototype uses synthetic data and mock identity/submission adapters.
- The bank submission adapter must report explicit states and acknowledgements.
- Logs and observability tools must use redacted, minimized metadata.
- Provider processing, retention, region, training use, and subprocessors must be approved before live voice data is enabled.
- A diagram-level or policy-level promise is insufficient; the data-flow separation must be verified in code and tests.

---

# 20. Proposed Technology

### Frontend

React

TypeScript

Responsive UI

### Backend

Node.js

TypeScript

REST API

### Database

PostgreSQL

### AI

Speech-to-text

Structured information extraction

Translation where required

### Infrastructure

Cloud-hosted

Secure environment

### Device

Initial deployment:

**Existing bank laptop, desktop, or tablet**

No custom hardware required for MVP.

---

# 21. Device Strategy

## Phase 1

Web application.

Runs on:

- laptop
- desktop
- tablet

## Phase 2

Native Android application if operational needs justify it.

## Phase 3

Dedicated accessibility kiosk/device if validated by real usage.

The backend remains the core product regardless of device.

---

# 22. Integration Strategy

Assista must not assume every institution uses the same systems.

## Prototype

- Use synthetic data only.
- Use a mock identity provider and mock complaint submission adapter.
- Demonstrate the workflow, errors, consent gate, secure identity handoff, and explicit submission states without connecting to live customer systems.

## Pilot integration decision

The institution and Assista must choose and document one approved mode before the pilot:

1. **Bank-controlled manual handoff:** staff reviews the structured output and enters it into the bank's existing complaint system. No unapproved export of sensitive data.
2. **Approved structured export:** only if the bank approves the file format, encryption, transfer channel, access controls, and deletion procedure.
3. **Authorized API integration:** only after the bank grants access, validates the integration, and approves the deployment environment.

Do not leave the pilot integration described only as "export or API" without selecting the actual mode, data fields, security controls, and owner.

Identity-verification integration must be enabled only through an authorized bank relationship and approved interface. Assista must not independently access NIBSS, NIMC, or other identity services without required authorization, credentials, contracts, and technical approval.

Use adapters to isolate bank-specific integration details from the core workflow engine. The product must distinguish Draft, Pending, Submitted, Rejected, and Failed. A bank-generated reference is shown only after it has been received from the bank workflow.

---

# 23. Metrics

## North Star Metric: First-Time-Right Assisted Completion Rate

**Definition:** Number of eligible assisted requests accepted by the bank's receiving complaint workflow without restart or correction, divided by all eligible assisted requests that reached the submission attempt stage during the measurement period.

Report both the numerator and denominator, and segment by branch, workflow, interaction mode, and language where sample sizes permit. Exclude synthetic prototype traffic from pilot results.

---

# 24. Lead Measures

Lead measures are activities the team can control. They predict progress but do not prove product value.

## PLAN / RESEARCH

- Complete at least 5 customer interviews per week during discovery.
- Complete 2-3 bank-staff interviews per week during discovery.
- Observe at least 1 permitted service interaction per week.
- Map at least 3 complaint/service forms and document every required field and processing route.
- Maintain an assumptions/risk log and update it after each research cycle.

## OUTLINE / PRODUCT

- Complete the end-to-end happy path and fallback path before coding.
- Run at least 5 usability sessions per prototype iteration.
- Resolve or explicitly accept all critical usability issues before the next gate.
- Test every supported input mode and accessibility control.

## CODE / ENGINEERING

- Maintain automated tests for field validation, state transitions, confirmation, duplicate prevention, secure identity handoff, and submission acknowledgement.
- Ensure 100% of configured sensitive fields have an explicit classification and processing route before enabling a workflow.
- Review each new data flow for logs, analytics, AI-provider, and retention exposure.
- Demonstrate a runnable build at least weekly during active development.

## STRESS TEST / SECURITY

- Execute every defined stress scenario before a pilot release.
- Test at least 20 additional edge/security cases when material architecture changes occur.
- No unresolved critical or high-severity security issue at the production-pilot gate.
- Verify that sensitive test identifiers do not leak into prohibited downstream systems.

## SHIP / VALIDATION

- Train 100% of pilot staff before assisted use.
- Record a manual-process baseline before introducing Assista.
- Obtain written approval for the workflow, notice/consent wording, identity route, integration mode, and retention rules.

---

# 25. Lag Measures

Lag measures report outcomes that result from the work. Establish a manual baseline before the pilot and compare like-for-like requests.

## Customer

- Assisted completion rate
- Abandonment/restart rate
- Median time from intake start to acknowledged submission
- Customer understanding of what will be submitted, measured by a short teach-back/confirmation check
- Customer-reported clarity and stress/friction

## Accuracy

- Critical-field error rate after submission
- Form completeness rate
- Staff correction rate
- First-time-right rate
- Rate of critical fields explicitly confirmed by the customer

## Bank operations

- Median staff assistance time per eligible complaint
- Total handling time per complaint
- Requests returned for correction
- Incomplete submission rate
- Submission failures and duplicates

## Privacy, identity, and reliability

- Count of raw BVN/NIN or authentication secrets detected in prohibited logs, analytics, downstream AI prompts, or crash reports
- Count of false claims that identity verification or submission succeeded
- Percentage of sessions with required notice/choice recorded
- Percentage of submissions with a receiving-system acknowledgement or explicit non-submitted state
- Network/API failure recovery rate

## Business

- Pilot institutions and branches
- Pilot continuation decision
- Paying institutions and recurring revenue after validation
- Retention and expansion by approved workflow

---

# 26. MVP Success Criteria and Pilot Gate

These are proposed pilot targets, not proven results. Confirm the measurement method with the pilot institution before launch.

| Metric | Proposed target | Measurement notes |
|---|---:|---|
| Assisted completion without restart | At least 90% | Eligible pilot requests that reach completion without a restart, divided by eligible requests started. |
| Customer understanding | At least 95% | Customer can correctly identify the core complaint details and intended action during the confirmation/teach-back check. |
| Critical-field errors after submission | Less than 1% | Audit the agreed sample; critical fields include complaint type, amount, transaction date, and requested action where applicable. |
| Critical fields confirmed | 100% | Every configured critical field has an auditable confirmation before submission. |
| Median staff time per complaint | At least 30% lower than manual baseline | Compare similar requests and include review/confirmation time. |
| Submission-state integrity | 100% | Every request is either acknowledged as submitted or clearly marked pending/failed; no false success state. |
| Required notice/choice | 100% | Every session records the required bank-approved notice/choice event. |
| Sensitive-data leakage | Zero detected in prohibited paths | Test logs, analytics, AI prompts, crash reporting, and support tooling with synthetic test identifiers before live use. |
| Security gate | Zero unresolved critical/high findings | Independent or bank-approved review before production data. |
| Pilot continuation | Written continue / revise / stop decision | Joint review with bank sponsor, operations, security, privacy, and compliance representatives. |

## Pilot design proposal

- **Scope:** one complaint workflow, selected with the bank.
- **Locations:** 2-3 branches if the institution agrees and operationally supports it.
- **Preparation:** 1-2 weeks for workflow mapping, staff training, configuration, and baseline measurement.
- **Live pilot:** 6-8 weeks after all approvals.
- **Volume target:** 150-300 assisted requests, depending on branch traffic and consent/eligibility.
- **Exit:** a written continue, revise, or stop decision based on results and unresolved risks.

The pilot must not begin with real customer data until the institution approves the data flows, access controls, notices, retention, integration mode, and relevant security/privacy requirements.

---

# 27. Research Plan

Research should test the problem and the current process before implementation commitments are made.

## Interviews and observation

- Interview 5-10 bank staff across relevant roles.
- Interview approximately 10 customers, including elderly people and people who often need help with forms.
- Observe 3-5 customer-service interactions only with appropriate permission and without unnecessarily recording personal data.
- Map at least 3 candidate forms/workflows; choose one for MVP based on frequency, pain, form complexity, and feasible bank integration.

## For every candidate workflow, document

- What starts the request and who owns it.
- Required fields and validation rules.
- Which fields are ordinary, personal, sensitive identifiers, or authentication secrets.
- Whether BVN/NIN or another identity check is required, and the institution-confirmed purpose.
- Whether the bank already has the information or can verify it through an approved process.
- Where each field is entered, processed, stored, displayed, logged, or transmitted.
- Which AI/transcription providers would receive any content, and under what approved processing/retention terms.
- How consent/notice/choice is handled under the institution's reviewed process.
- Existing submission route and how the official reference/acknowledgement is issued.
- Baseline median handling time, first-time-right rate, error rate, and common customer friction.
- Fallback process for customers who decline voice input or when systems are unavailable.

## Competitive and technical validation

Review the bank's current complaint system, existing digital/assisted channels, voice/transcription options, and approved integration pathways. Do not assume public APIs or identity-service access exist. Obtain technical and institutional confirmation before planning live integrations.

---

# 28. Product Development Process: PLAN → RESEARCH → OUTLINE → CODE → EDIT → STRESS TEST → SHIP

Each stage must produce evidence and pass an exit gate before the team moves forward. Research or prototype work may run iteratively, but production data and live integrations are blocked until the applicable gates pass.

## PLAN

**Purpose:** define the problem, target user, one workflow, and success hypothesis.

**Lead measures:** write the problem statement; list at least 10 assumptions/risks; identify the pilot decision-maker and workflow owner.

**Exit gate:** one agreed problem, candidate workflow, MVP boundary, and measurable success hypothesis.

## RESEARCH

**Purpose:** confirm the actual branch workflow and user barriers.

**Lead measures:** staff/customer interviews; permitted observations; map fields, identity steps, privacy notice, integration route, and baseline.

**Exit gate:** current-state map, form-field specification, baseline metrics, and bank-validated processing requirements.

## OUTLINE

**Purpose:** design the future workflow before coding.

**Lead measures:** complete the happy path, no-voice path, identity handoff, error/correction path, online-failure path, and submission acknowledgement states; run at least 5 usability sessions.

**Exit gate:** accepted flows and screen-level acceptance criteria, including explicit separation between ordinary AI and secure identity verification.

## CODE

**Purpose:** build the smallest safe, functional prototype.

**Lead measures:** working staff web app, mock bank adapter, mock identity provider, tests for core state transitions, weekly runnable demo.

**Exit gate:** end-to-end demo works with synthetic data; no live bank/identity integration unless separately approved.

## EDIT

**Purpose:** remove friction and reduce complexity.

**Lead measures:** test at least 5 representative users per cycle; track misunderstood prompts, corrections, unnecessary questions, and task completion.

**Exit gate:** no unresolved critical usability barrier in the core flow; accessible alternative exists for voice refusal/failure.

## STRESS TEST

**Purpose:** deliberately try to break the system.

**Lead measures:** execute all scenarios in Section 29; test security, privacy, accuracy, duplicate submission, and failure recovery.

**Exit gate:** no unresolved critical/high security issues; sensitive-data flow and retention verified; critical fields always require confirmation.

## SHIP

**Purpose:** deploy a controlled pilot only after approvals.

**Lead measures:** written bank approval, training completion, agreed retention/incident plan, baseline recorded, support owner assigned.

**Exit gate:** approved pilot, clear fallback, and explicit start/stop criteria.

## MEASURE

**Purpose:** compare pilot results with the pre-pilot baseline.

**Lead measures:** daily data-quality check; weekly review with operations; audit agreed sample of submissions.

**Exit gate:** complete metrics report with denominator, sample size, incidents, and differences from baseline.

## ITERATE

**Purpose:** choose whether to expand, revise, or stop.

**Lead measures:** weekly issue prioritization and owner assignment.

**Exit gate:** documented continue/revise/stop decision; no expansion to another workflow until the current one meets its safety and value gates.

---

# 29. Stress-Test Scenarios

The MVP must be tested with synthetic data against at least these cases:

### Accuracy and conversation

1. Incorrect amount spoken or entered.
2. Incorrect transaction date.
3. Relative date such as "yesterday" resolves incorrectly.
4. Supported language or accent is misunderstood.
5. Background noise makes speech unreliable.
6. Customer changes an answer.
7. Customer contradicts an earlier answer.
8. AI transcription or extraction error.
9. Required information is missing.
10. AI invents an unsupported value.
11. Customer cannot hear read-back.
12. Customer cannot read small text or use touch controls.
13. Customer declines voice input.
14. Customer asks for a correction after confirming.

### Privacy and identity handoff

15. Customer unexpectedly speaks a BVN or NIN during ordinary voice intake.
16. Sensitive data appears in an AI prompt, downstream transcript, log, analytics event, crash report, or support tool.
17. A raw identifier is displayed to a role that should see only a masked value.
18. A speech provider retains audio/transcripts outside the approved terms.
19. A staff member tries to enter BVN/NIN into an ordinary narrative field to bypass the identity route.
20. The authorized identity service is unavailable.
21. Identity verification returns pending, failed, or ambiguous.
22. The system claims identity was verified without an authorized verification response.
23. A customer declines or cannot complete identity verification; the bank fallback is clearly offered.
24. A raw identifier is read aloud in full or stored in a screenshot/export.

### Security, reliability, and submission

25. Unauthorized staff accesses another branch/organization's records.
26. Session is left unattended or times out.
27. Network connection drops during intake.
28. Network drops after submit but before acknowledgement.
29. Duplicate submit attempt creates duplicate complaints.
30. Bank API/export fails.
31. Bank system is unavailable.
32. Sensitive data is persisted in localStorage, browser cache, or offline queue.
33. Staff edits a critical field after customer confirmation without reconfirmation.
34. A fake or Assista-generated number is displayed as if it were the bank's official reference.
35. A required notice/choice is missing or bypassed.

Release evidence must include test results, known limitations, and remediation status. A prompt-only mitigation is not sufficient for a sensitive-data flow.

---

# 30. Future Roadmap

## Phase 1

Bank complaint intake.

## Phase 2

Additional bank services:

- Card replacement
- Account information updates
- Transaction disputes
- Statement requests
- Service requests
- Bank-approved identity-verification handoff where a workflow requires BVN/NIN

BVN/NIN support must not mean that Assista automatically stores or processes raw identifiers. Each workflow requires a documented purpose, approved data flow, role permissions, retention rule, and bank sign-off.

## Phase 3

Other industries:

- Insurance
- Healthcare
- Telecom
- Government
- Utilities
- Education

## Phase 4

Universal assisted-service infrastructure.

---

# 31. Long-Term Product Vision

The platform eventually becomes:

> **An accessibility layer between people and institutions.**

The institution defines:

**What information is required?**

The customer defines:

**What they need.**

The platform translates between the two.

**Human language -> intent -> structured information -> institutional workflow -> completed service.**

---

# 32. Version 1.2 Change Log and Open Decisions

## Changes in this revision

- Added explicit notice/consent-or-choice and identity gate to the core user journey.
- Added a separate secure BVN/NIN handoff that bypasses ordinary AI processing.
- Defined English as the engineering baseline and made additional language support conditional on evaluation.
- Specified mock/synthetic integrations for prototype and required selection of the bank-approved pilot submission mode.
- Defined online-only MVP behavior and explicit Pending/Failed states when network or bank acknowledgement fails.
- Replaced vague pilot outcomes with measurable targets and measurement notes.
- Expanded lead measures and stage-gate exit criteria for PLAN, RESEARCH, OUTLINE, CODE, EDIT, STRESS TEST, SHIP, MEASURE, and ITERATE.
- Updated the architecture to show separate ordinary AI and secure identity paths.

## Decisions still requiring discovery or bank approval

- Which exact complaint workflow to pilot.
- Which branch/language mix is representative.
- The institution-approved notice and consent/choice wording.
- The lawful basis, retention schedule, and privacy roles for each processing activity.
- Which speech-processing path is approved for live customer data.
- Whether pilot submission will be staff-mediated, secure export, or API.
- Whether/when a secure identity-verification integration is permitted and available.
- The final pilot sample size and quantitative thresholds agreed with the bank.

This PRD is a product/engineering specification, not a legal, regulatory, or security certification. Production deployment requires institutional review and approval.

---

# 33. Final Product Principle

The product should never ask:

> **"How do we make customers better at filling forms?"**

It should ask:

> **"Why should the customer have to fill this form at all?"**

The goal is not to remove institutions' required processes.

The goal is to make those processes **accessible, understandable, accurate, and dramatically less stressful for the people using them.**