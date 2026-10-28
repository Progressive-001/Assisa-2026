# Product Requirements Document (PRD)

**Version:** 1.1 (updated for sensitive identity data handling)

**Status:** Working product specification; not a compliance certification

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

The platform will allow bank staff to assist customers in creating a structured complaint without forcing the customer to manually complete the entire complaint form.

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

## Start

Staff logs into the platform.

Selects:

**New Assisted Request**

Selects:

**Complaint**

The system begins the intake.

---

## Step 1: Understand Request

Customer speaks naturally.

Example:

> "₦50,000 was deducted from my account yesterday and I don't know why."

The platform converts speech to text. Before processing or retaining the resulting text, the system should apply the configured sensitive-data controls. The customer should be guided not to state a PIN, password, OTP, BVN, or NIN during ordinary conversational intake. If identity verification is required, the staff member routes the customer to the bank-approved secure process.

---

## Step 2: Extract Information

The system identifies:

```text
Request type: Complaint
Issue: Unauthorized transaction
Amount: ₦50,000
Date: Yesterday
```

---

## Step 3: Identify Missing Information

The system determines what required information has not yet been collected.

Example:

> "What date did the transaction occur?"

---

## Step 4: Customer Confirmation

The platform presents:

> "You are reporting an unauthorized ₦50,000 transaction that happened on October 27. Is this correct?"

Customer:

**Yes**

or

**Correct**

---

## Step 5: Staff Review

Staff sees:

```text
Customer Information
Complaint Category
Transaction Information
Customer Description
Supporting Evidence
```

Staff can correct obvious transcription or data-entry errors.

All edits are logged.

---

## Step 6: Submission

The structured request is submitted through the bank-approved workflow.

The platform receives confirmation.

---

## Step 7: Reference

Customer receives:

> **Complaint submitted successfully**

Reference:

`CMP-2026-001928`

The reference can be:

- displayed
- printed
- sent by SMS
- communicated verbally

---

# 9. Interaction Modes

The platform should support multiple interaction methods.

## Voice

Customer speaks.

## Text

Staff or customer types.

## Touch

Customer can select answers on a tablet.

## Staff Assistance

Staff can enter information on the customer's behalf.

## Read-Back

System displays or reads collected information before final submission. Sensitive identifiers should remain masked and must not be read aloud in full by default.

## Secure Identity Handoff

When a workflow requires BVN, NIN, or another sensitive identifier, the app routes the customer to a bank-approved secure interface or staff-controlled process. Where the integration supports it, Assista receives only the minimum verification result or scoped reference needed to continue, rather than the raw identifier. If no approved route is available, staff must use the bank's existing process.

---

# 10. Accessibility

Accessibility is a core feature, not an optional enhancement.

The system should support:

- Large text
- High contrast
- Clear typography
- Simple language
- Voice input
- Text input
- Audio read-back
- Keyboard navigation
- Touch-friendly controls
- Minimal steps
- Error correction
- Multilingual workflows
- Secure handoff to bank-approved identity verification where required
- Masked display of sensitive identifiers
- Clear recovery path when identity verification cannot be completed

Future language support:

- English
- Yoruba
- Hausa
- Igbo
- Nigerian Pidgin

---

# 11. MVP Features

## Staff Application

### Authentication

- Login
- Logout
- Session management
- Role-based access

### Dashboard

Display:

- New request
- Requests in progress
- Completed requests
- Recent activity

### Service Selection

For MVP:

- Complaint

Architecture should allow future services.

### Assisted Intake

- Voice input
- Text input
- Guided questions
- Structured extraction
- Required-field detection

### Review

- Customer details
- Complaint details
- Extracted values
- Staff edits
- Missing information

### Confirmation

Customer confirmation before submission.

### Sensitive-Data Handling

- Classify fields by sensitivity and required processing route.
- Exclude BVN/NIN and authentication secrets from AI prompts and ordinary conversation logs.
- Route BVN/NIN verification to a bank-approved secure process.
- Mask identifiers in staff-facing views unless the bank-approved workflow explicitly requires authorized access.
- Do not retain raw audio by default; document and approve any audio/transcription provider's processing and retention behavior before use with real customer data.
- If a customer unexpectedly speaks a sensitive identifier, apply the configured redaction/stop-and-correct workflow, and do not assume redaction is guaranteed until it has been technically tested.

### Submission

Send structured request to configured backend/integration.

### Reference

Generate/display official workflow reference or bank-provided reference.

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

```text
Complaint
  ↓
Required fields:
Name
Account number
Issue
Date
Amount
Description
Evidence
```

The system should dynamically generate the appropriate intake flow from the service schema.

---

# 13. Data Model

Core entities:

### Organization

Represents the bank.

Fields:

- id
- name
- status
- created_at

### Branch

Fields:

- id
- organization_id
- name
- location
- status

### Staff User

Fields:

- id
- organization_id
- branch_id
- role
- name
- email
- status

### Customer Session

Represents an assisted interaction.

Fields:

- id
- branch_id
- staff_id
- customer_reference
- service_type
- status
- created_at
- completed_at

### Service Definition

Fields:

- id
- organization_id
- name
- category
- active

### Service Field

Fields:

- id
- service_id
- name
- field_type
- required
- validation_rule
- sensitivity_classification (for example: ordinary, personal, sensitive_identifier, authentication_secret)
- processing_route (for example: conversation, staff_entry, bank_secure_handoff)
- retention_policy_reference

Sensitive fields must not automatically flow through the same processing path as ordinary form fields.

### Request

Fields:

- id
- session_id
- service_id
- status
- submitted_at
- reference_number

### Request Value

Fields:

- id
- request_id
- field_id
- value (only where collection and storage are approved for that field)
- source
- confidence
- confirmed
- sensitivity_classification
- masked_display_value (where applicable)
- retention/deletion status

For BVN/NIN, prefer storing a verification outcome or bank-provided reference/token rather than the raw identifier, where the bank's approved integration supports this. Do not store a raw identifier merely because a form schema has a field for it.

### Audit Event

Fields:

- id
- organization_id
- request_id
- user_id
- action
- timestamp
- metadata (must not contain raw BVN/NIN, PINs, passwords, OTPs, or other secrets)

Audit logs should record that a sensitive verification step occurred, which authorized role or service performed it, the result/status, and the timestamp, without copying the raw identifier into the log.

---

# 14. AI Responsibilities

AI should perform limited, well-defined tasks.

## Allowed

- Speech transcription for approved, non-secret content
- Intent classification
- Information extraction for ordinary fields
- Field classification
- Question generation from missing required fields
- Language translation where validated for the use case
- Summarization of approved, minimized content

## Excluded from ordinary AI processing

- BVN and NIN values
- PINs, passwords, and OTPs
- Raw identity-verification credentials or secrets
- Any data the bank's approved data-flow assessment excludes from the AI provider

The implementation must enforce these exclusions in the data pipeline, not rely only on a prompt telling the AI to ignore the information. Provider settings, data retention, logging, and subprocessors must be reviewed before production data is used.

## Not allowed to autonomously decide

- Financial outcomes
- Complaint validity
- Refunds
- Account changes
- Transaction approvals
- Regulatory decisions

AI assists the workflow.

It does not own the decision.

---

# 15. Human-in-the-Loop

A human should remain in control during MVP.

```text
AI
 ↓
Extract
 ↓
Staff Review
 ↓
Customer Confirmation
 ↓
Submit
```

This reduces the risk of silent AI errors.

---

# 16. Security Requirements

Because financial information may be involved:

- TLS for network communication
- Encryption for stored sensitive information
- Role-based access control
- Tenant isolation
- Session timeout
- Audit logging
- Secure secrets management
- API authentication
- Rate limiting
- Input validation
- Secure deletion policies
- Least-privilege access
- Field-level sensitivity classification and separate processing routes
- Masking of BVN/NIN and other sensitive identifiers by default
- No raw BVN/NIN or authentication secrets in AI prompts, application logs, analytics, crash reports, or support tools
- Restricted access to any approved sensitive-data store, with auditable access and defined retention
- Secure handoff to the bank's identity-verification system instead of replicating its identity store where possible
- Documented failure handling when the approved identity service is unavailable

Sensitive credentials such as:

- PIN
- Password
- OTP
- Full authentication secrets

must never be collected as part of ordinary complaint intake.

---

# 17. Privacy Requirements

The product should follow data-minimization principles.

Collect only information necessary for the requested workflow.

The platform should distinguish between:

**Customer-provided data**

**AI-transcribed data**

**AI-inferred data**

**Staff-entered data**

**System-generated data**

Every important value should have traceability. For sensitive identifiers, traceability should record the field type, authorized action, verification outcome, and timestamp without copying the raw identifier into the audit record.

### Identity and Sensitive-Data Workflow

BVN and NIN are not ordinary form fields. When required by a bank-approved service:

1. The workflow explains why identity verification is required and follows the bank's consent/notice process.
2. The customer is routed to a bank-approved secure interface or staff-controlled verification procedure.
3. The identity value is not sent to Assista's ordinary AI processing pipeline.
4. Assista receives only the minimum result needed to continue, such as verified/not verified or a scoped reference, where the integration supports it.
5. If no approved integration is available, the bank's existing manual process remains the fallback. The product must not invent its own BVN/NIN verification method.
6. PINs, passwords, and OTPs are never requested by Assista.

This is an architectural requirement, not just a user-interface instruction. It must be verified through data-flow review and testing before any live customer data is processed. Final implementation is subject to bank security, privacy, compliance, and legal approval.

---

# 18. Auditability

For every submission, maintain an event history:

```text
09:41
Session started

09:43
Customer statement captured

09:44
AI extracted transaction amount

09:45
Staff corrected date

09:46
Customer confirmed information

09:47
Complaint submitted
```

This is important for institutional trust.

---

# 19. Technical Architecture

```text
                  ┌──────────────────────┐
                  │     Staff Web App    │
                  │  React + TypeScript  │
                  └──────────┬───────────┘
                             │
                             ▼
                    ┌────────────────┐
                    │   API Layer    │
                    └───────┬────────┘
                            │
          ┌─────────────────┼──────────────────┐
          ▼                 ▼                  ▼
    Authentication       Workflow           AI Layer
                         Engine          Speech / NLP
          │                 │                  │
          └─────────────────┼──────────────────┘
                            ▼
                     PostgreSQL DB
                            │
                            ▼
                   Institution API
```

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

The platform should not assume every bank has the same system. Identity-verification integration must be enabled only through an authorized bank relationship and approved interface. Assista must not independently access NIBSS, NIMC, or other identity services without the required authorization, credentials, contracts, and technical approval.

Start with:

### MVP

Structured export / API integration.

Then expand into:

- Core banking APIs
- CRM
- Case-management systems
- Complaint platforms
- Document management
- SMS providers

Use an integration layer so bank-specific implementation does not contaminate the core product.

---

# 23. Metrics

## North Star Metric

### First-Time-Right Assisted Completion Rate

Percentage of service requests completed correctly without requiring the customer to restart or manually redo the process.

---

# 24. Lead Measures

Lead measures are activities we control.

### Research

- 5 customer interviews/week
- 2–3 staff interviews/week
- 1 workflow observation/week
- Forms/workflows mapped

### Product

- Usability tests completed
- Prototype iterations
- Critical UX issues resolved
- Accessibility tests completed

### Engineering

- Features shipped
- Automated tests
- Security tests
- API integration milestones
- Performance tests

### Validation

- Pilot conversations
- Pilot staff trained
- Requests processed during test period

---

# 25. Lag Measures

Lag measures tell us whether the product actually created value.

### Customer

- Completion rate
- Completion time
- Abandonment rate
- Customer satisfaction
- Customer comprehension

### Accuracy

- Field accuracy
- Form completeness
- Correction rate
- First-time-right rate

### Bank

- Staff time per request
- Requests processed per staff member
- Error rate
- Processing time
- Incomplete submission rate

### Business

- Pilot institutions
- Paying institutions
- Revenue
- Retention
- Expansion by workflow
- Revenue per branch

---

# 26. MVP Success Criteria

The pilot should aim for:

### Customer

- >90% assisted completion
- >95% customer understanding of submitted information

### Accuracy

- Very low critical-field error rate
- 100% confirmation for consequential information

### Efficiency

Demonstrable reduction in staff assistance time.

### Reliability

Successful completion under expected network conditions.

### Security

Zero unresolved critical security vulnerabilities before real production deployment.

### Business

At least one institution willing to continue after pilot evaluation.

These are targets for validation, not guarantees.

---

# 27. Research Plan

Before production development:

### Interview

5–10 bank staff.

### Observe

3–5 customer-service interactions where permission is available.

### Interview

10 potential customers, emphasizing:

- elderly people
- people who struggle with forms
- people who frequently require assistance

### Analyze

At least 3 major service forms/workflows.

Document:

- Required information
- Whether each workflow requires BVN, NIN, account number, or other identifiers
- The lawful/operational purpose for each required field, as confirmed by the institution
- Whether the bank already has the data or an approved verification flow
- Which systems can process and retain each field
- Failure points
- Time required
- Common mistakes
- Current workaround
- Staff burden

---

# 28. Product Development Process

We will use the following process:

## PLAN

Define one problem and one workflow.

↓

## RESEARCH

Gather real evidence.

↓

## OUTLINE

Design the user journey and workflow.

↓

## CODE

Build the smallest functional prototype.

↓

## EDIT

Remove unnecessary complexity.

↓

## STRESS TEST

Attack the product with real-world and failure scenarios.

↓

## SHIP

Pilot with one institution/workflow.

↓

## MEASURE

Compare lead and lag measures.

↓

## ITERATE

Improve based on evidence.

---

# 29. Stress-Test Scenarios

The MVP must be tested against:

1. Incorrect amount spoken.
2. Incorrect date.
3. Mixed-language speech.
4. Background noise.
5. Customer changes their answer.
6. Customer contradicts an earlier answer.
7. AI transcription error.
8. AI extraction error.
9. Missing required information.
10. Network interruption.
11. Staff enters wrong information.
12. Customer cannot hear audio.
13. Customer cannot read small text.
14. Unauthorized staff access.
15. Session left unattended.
16. Duplicate submission.
17. API failure.
18. Bank-system downtime.
19. Unexpected input.
20. Sensitive information accidentally spoken.
21. Customer reads out a BVN or NIN during ordinary voice intake.
22. A sensitive identifier appears in an AI prompt, transcript, error log, analytics event, or crash report.
23. A raw identifier is shown to a staff role that should only see a masked value.
24. The transcription provider retains audio or transcripts beyond the bank-approved policy.
25. The bank-approved identity-verification service is unavailable.
26. An identity check returns an ambiguous or failed result.
27. The system incorrectly claims that BVN/NIN was verified when no authorized verification occurred.
28. A staff member tries to bypass the secure handoff and enters an identifier into the ordinary complaint-description field.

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

```text
Human Language
      ↓
Intent
      ↓
Structured Information
      ↓
Institutional Workflow
      ↓
Completed Service
```

---

# 32. Final Product Principle

The product should never ask:

> **"How do we make customers better at filling forms?"**

It should ask:

> **"Why should the customer have to fill this form at all?"**

The goal is not to remove institutions' required processes.

The goal is to make those processes **accessible, understandable, accurate, and dramatically less stressful for the people using them.**