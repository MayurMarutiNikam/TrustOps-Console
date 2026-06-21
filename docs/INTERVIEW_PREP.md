# TrustOps Console — Interview Study Pack

> Use this file the night before an interview. Everything you need to explain this
> project confidently in 30 seconds, 2 minutes, or a deep technical conversation.

---

## 30-Second Pitch

"I built TrustOps Console — a modular internal workflow platform for Trust, Privacy,
Risk, and Compliance teams. It handles six types of sensitive operational cases —
privacy data requests, vendor security reviews, security incidents, AI governance
reviews, policy exceptions, and compliance findings — through a single shared
workflow engine with SLA enforcement and an immutable audit trail. It's the kind of
tool that OneTrust, ServiceNow, or Vanta sells as enterprise software. I built a
credible version of it from scratch: Node.js backend, vanilla JavaScript frontend,
WebAssembly SQLite, no frameworks, no external services. Runs with npm start."

---

## 2-Minute Walkthrough

**The problem:** Compliance and risk teams track sensitive operational work in
spreadsheets. Deadlines get missed. There's no audit trail. Regulators ask questions
and teams scramble.

**What I built:** A case management platform where every sensitive workflow — a GDPR
deletion request, a vendor security questionnaire, a phishing investigation, an AI
model deployment review — goes through the same operational core: intake, assignment,
SLA tracking, status lifecycle, and an immutable audit trail.

**The interesting architecture decision:** I could have built six separate
mini-applications. Instead, I built one shared data model with a `module_type`
column. The module determines what case types are available, what regulatory framework
applies, what the SLA default is, and what labels appear in the UI. One schema, six
modules. The case lifecycle — Pending → In Progress → Completed or Overdue — is the
same for all of them.

**The SLA engine:** Due dates are auto-calculated per module. Privacy cases under
GDPR get 30 days, CCPA gets 45, DPDPA gets 30. Security incidents default to 7 days.
AI governance reviews get 14. The dashboard shows overdue cases with a days-overdue
counter and alert banners. The case list shows color-coded SLA countdowns on every row.

**The audit trail:** Every action — creation, edit, status change, deletion, even
login — writes an append-only record to the audit_logs table. There's no DELETE route
on audit logs. This is the accountability model that GDPR Article 5(2) and ISO 27001
A.12.4 actually require.

**The technical challenge:** I wanted to use better-sqlite3 but native compilation
failed. I pivoted to sql.js — a WebAssembly port of SQLite. The challenge was that
sql.js has an async initialization model and a different API than better-sqlite3. I
wrote a custom Proxy-based compatibility wrapper that exposes the better-sqlite3 API
synchronously, so all my route handlers could stay unchanged. That's the most
interesting piece of engineering in the project.

**The result:** 17 seeded demo cases across 5 workflow modules. All routes tested.
Full CRUD, dashboard, module filters, SLA alerts, and audit trail working end to end.

---

## 10 Likely Interview Questions

### Q1: Walk me through the architecture of this project.

"Three layers. Backend: Express API with four route modules (auth, requests, dashboard,
audit) and one auth middleware. Persistence: sql.js — a WebAssembly SQLite build — wrapped in a
custom Proxy-based compatibility layer that exposes the better-sqlite3 synchronous API
synchronously, so all my route handlers could stay unchanged. Frontend: vanilla HTML/CSS/JavaScript,
no framework, no build step. Six pages, seven JS modules. The interesting bits are the sql.js
wrapper, the module-aware form logic, and the single-schema design that handles six different
case types."

### Q2: Why didn't you use a frontend framework like React or Vue?

"Two reasons. First, I wanted to demonstrate that I understand the DOM, fetch API,
and event delegation at a fundamental level — not just that I know how to use JSX.
Second, a portfolio project with no build step is easier for a reviewer to run:
npm start and open localhost:3000. No bundler config to break. In a real production
project I'd use React and TypeScript."

### Q3: How does the module system work technically?

"There's a `module_type` column on the requests table, defaulting to 'Privacy Rights'
for backward compatibility with existing DSAR records. The backend validates it against
a `VALID_MODULES` enum. On the frontend, a `MODULE_CONFIG` object in add-request.js
maps each module to its specific case types, framework options, SLA defaults, and UI
labels. When the user selects a module, one function call — `updateFormForModule()` —
rebuilds the type dropdown, framework dropdown, section title, and SLA hint. The case
ID prefix also updates: DSAR-, VRR-, PEX-, SEC-, AIG-, COMP-."

### Q4: What is an audit trail and why does it matter for compliance?

"An audit trail is a chronological, tamper-evident record of every action taken on
a piece of data or a workflow case. In compliance, it's the evidence that you can
produce when a regulator asks 'who did what to this record and when?' GDPR Article
5(2) requires data controllers to demonstrate compliance — that's called
accountability. ISO 27001 A.12.4 requires audit logging of all system events.
In my system, every creation, edit, status change, and deletion writes an
append-only row to audit_logs. There's no API route to delete audit entries. The
audit trail outlives the case itself."

### Q5: How does SLA tracking work in your system?

"SLA — Service Level Agreement — defines the maximum time to resolve a case.
Different regulations and modules have different SLAs: GDPR requires response within
30 days, CCPA within 45, DPDPA within 30. Security incidents default to 7 days. When
a case is created, the due date is auto-calculated. In the backend, the dashboard
query uses SQLite's `date('now')` function to find overdue and upcoming cases. In the
frontend, `calcSLA(due_date, status)` computes days remaining and returns a CSS class
(green/yellow/red) for visual urgency. Completed cases show 'Completed' regardless
of the date."

### Q6: How does authentication work and what are its limitations?

"It's a demo authentication system. Login checks username/password against the users
table, returns a hardcoded token. All API routes check for that token in the
Authorization header via a `requireAuth` middleware. The frontend stores the token in
localStorage and includes it on every fetch call. The limitations: passwords are
stored as plain text (production would use bcrypt), there's one shared token for all
users (production would issue per-session JWTs with expiry), and there's no rate
limiting on the login endpoint. I'm aware of these gaps and could implement bcrypt +
JWT + session management if this were moving to production."

### Q7: How did you solve the sql.js compatibility problem?

"better-sqlite3 requires compiling native Node addons, which failed in my development
environment. sql.js is a pure WebAssembly port of SQLite — no native compilation
needed. The challenge: sql.js has an async initialization model (you await
`initSqlJs()`) and a different API. My route handlers were written for the
synchronous better-sqlite3 style: `db.prepare(sql).get(params)`. I wrote a
compatibility layer: a `SyncDB` class that wraps the sql.js database, a `Stmt` class
with `.get()`, `.all()`, `.run()` methods, and a JavaScript `Proxy` that intercepts
attribute access on the db object. This lets `const { db } = require('../db')` work
identically in route files whether the underlying engine is better-sqlite3 or sql.js.
The route handlers didn't need to change at all."

### Q8: What would you add if you had more time?

"Four things, in priority order. First: real authentication — bcrypt hashed passwords,
JWT tokens with expiry, per-user sessions. Second: server-side pagination, because
client-side filtering of all records doesn't scale past a few hundred cases. Third:
approval workflows — the ability to route a case through a formal review step before
closure. Fourth: email/Slack notifications for SLA breaches and new assignments.
Those four things would take this from a portfolio demo to something a small team
could actually use."

### Q9: What's the difference between a request and a case in this system?

"They're the same underlying data record. 'Request' is the original terminology from
when this was a privacy-only DSAR tracker. A data subject access request is still
a case. I refactored the product language to 'case' because it's more neutral and
applies across all six workflow modules — a vendor security review isn't a 'request'
in the privacy sense. The database table is still called 'requests' for backward
compatibility. The API endpoints are still /api/requests. The UI consistently uses
'case' for the user-facing language."

### Q10: How would you scale this to handle 10,000 cases?

"Several things would need to change. Database: move from SQLite to PostgreSQL with
proper indexes on module_type, status, due_date, created_at. Add a composite index
on (module_type, status) for the dashboard queries. Queries: replace client-side
filtering with server-side pagination — the GET /requests endpoint would accept
limit/offset params and return total count in headers. Caching: the dashboard query
is expensive; cache it with a 60-second TTL using Redis or in-memory. For the audit
log, partition by month so queries against recent events stay fast. The architecture
is already separated cleanly enough that these changes would be incremental, not
a rewrite."

---

## 10 Concept Questions

### Q1: What is GDPR and what does a Data Subject Access Request require?

GDPR is the EU General Data Protection Regulation. It gives individuals (data
subjects) rights over their personal data. A DSAR (Data Subject Access Request)
under Article 15 requires a controller to respond within 30 days with a copy of all
personal data held, where it's processed, and why. Article 17 grants the right to
erasure. Article 20 grants data portability. CCPA (California) has similar rights
under Cal. Civ. Code s.1798.100 with a 45-day SLA. DPDPA (India's Digital Personal
Data Protection Act 2023) grants similar rights under Chapter III.

### Q2: What is an audit trail and what makes it immutable?

An audit trail is a sequential record of events — who did what, when, and to what.
Immutability means existing entries cannot be modified or deleted. In practice:
no UPDATE or DELETE routes on the audit_logs table; entries are inserted only.
In a production system you'd add database-level constraints, write to an append-only
log store (like a WORM storage system), and possibly use cryptographic chaining
(each entry hashes the previous one) to detect tampering.

### Q3: What is SLA and how does it apply to compliance workflows?

SLA = Service Level Agreement. In compliance, it's the time limit within which a
case must be resolved. GDPR mandates 30 days. CCPA mandates 45. These aren't just
internal targets — exceeding them exposes the organization to regulatory enforcement.
Good SLA tracking: calculate due date on intake, show visual urgency as the deadline
approaches, alert when breached, log all events so you can prove when you became
aware of the case.

### Q4: What is privacy-by-design?

Privacy-by-design (GDPR Article 25) means building data protection into systems at
the design stage, not as an afterthought. Practically: collect minimum data needed,
default to most private settings, make rights easy to exercise, build in retention
limits, minimize access. In my system: the DSAR workflow enforces that every
deletion request is tracked to completion with an audit trail — that's privacy
accountability built into the product design.

### Q5: What is vendor risk review and why does it matter?

Organizations share personal data with third-party vendors (processors). GDPR
Article 28 requires written contracts (DPAs) and due diligence on each vendor's
security posture. Vendor risk review is the process of assessing a vendor's controls
before onboarding and periodically thereafter — typically via security questionnaires
(SOC 2 reports, ISO 27001 certificates, custom assessments). A breach at a vendor
can be your breach for GDPR purposes. My VRR module tracks these assessments through
the same workflow core as other case types.

### Q6: What is the EU AI Act and why does AI governance matter?

The EU AI Act (2024) classifies AI systems by risk level and imposes requirements
on high-risk systems (hiring, credit, safety systems) — including bias audits,
explainability documentation, and human oversight. AI governance reviews — as a
workflow type — are how organizations manage model deployment approvals, bias audits,
and decommission decisions in a traceable way. My AIG module handles this: a model
deployment request goes through the same intake → review → approval/rejection
lifecycle as any other case.

### Q7: What is the difference between an analyst and a reviewer role in workflow systems?

In a real multi-role system: an analyst submits and manages cases day-to-day;
a reviewer (or compliance officer) can approve/reject, change status, and has access
to aggregate reporting. My current implementation has a single role (admin and analyst
both have full access), which is a known limitation. A real system would use RBAC
to restrict which users can close high-risk cases or approve exceptions.

### Q8: What is escalation in a compliance workflow?

Escalation is the process of routing a stuck or at-risk case to a more senior
stakeholder. Triggers: SLA breach approaching, legal exposure identified, technical
blocker, sensitivity threshold exceeded. In my audit trail, you can see escalation
events logged on overdue cases: "Legal Escalation" with details about who was
notified and why. A real system would have automated escalation rules: if status is
still Pending after X days and due date is within Y days, notify the manager.

### Q9: What is workflow state management?

State management in a workflow context means defining: what states a case can be in
(Pending / In Progress / Completed / Overdue), what transitions are valid (you can't
go from Completed back to Pending without an explicit re-open action), and who can
trigger each transition. My current system allows any valid status to be set via the
edit form (simple) or a quick "Mark Complete" action (targeted). A more mature system
would have a state machine with explicit transition rules and approval gates.

### Q10: What is accountability in the context of data governance?

Accountability (GDPR Article 5(2)) means a data controller must be able to
demonstrate compliance with the data protection principles. Not just comply — prove
it. This requires records: processing activities, consent records, DPAs with vendors,
training logs, breach response records, and DSAR completion records. The audit trail
in TrustOps Console is the accountability artifact — it proves that a case was
received on date X, assigned on date Y, and completed within the required SLA.

---

## Concept Cheat Sheet

| Concept | One-line definition |
|---------|-------------------|
| **DSAR** | Data Subject Access Request — individual exercising data rights under GDPR/CCPA/DPDPA |
| **SLA** | Service Level Agreement — maximum time to respond/resolve a case |
| **Audit trail** | Append-only log of every action on a case for accountability and compliance |
| **Escalation** | Routing a stuck or high-risk case to a more senior reviewer |
| **Workflow state** | Discrete status values (Pending → In Progress → Completed/Overdue) with allowed transitions |
| **Privacy-by-design** | Building data protection into systems at design time (GDPR Art. 25) |
| **Vendor risk review** | Security due-diligence assessment of a third-party data processor |
| **AI governance** | Structured review process for AI model deployment, bias, and performance |
| **RBAC** | Role-Based Access Control — restricting actions based on user role |
| **Accountability** | Ability to demonstrate compliance via records (GDPR Art. 5(2)) |
| **module_type** | Database field that categorizes a case by workflow domain |
| **Case ID prefix** | DSAR-, VRR-, PEX-, SEC-, AIG-, COMP- — identifies case category at a glance |
| **Immutable log** | No DELETE/UPDATE on audit_logs — once written, it stays |
| **DPA** | Data Processing Agreement — contract required by GDPR Art. 28 with vendors |

---

## How This Maps to Real Internal Tools

Companies like Anthropic, Stripe, Airbnb, and every large enterprise run some version
of this internally:

| Real tool category | This project equivalent |
|-------------------|------------------------|
| OneTrust (privacy requests) | Privacy Rights module |
| Prevalent / ProcessUnity (vendor risk) | Vendor Risk Review module |
| ServiceNow / Jira (incident management) | Security Incident module |
| Vanta / Drata (compliance tracking) | Compliance Case module |
| Internal GRC platforms (AI/model review) | AI Governance module |

The difference between enterprise and portfolio: scale, integrations, hardened auth,
and years of edge-case handling. The workflow core — intake, assign, SLA, audit —
is conceptually identical.

---

## Why This Project Is Advanced (For a Portfolio)

1. **Domain depth**: Demonstrates understanding of actual regulatory concepts —
   not just "I made a CRUD app about privacy."

2. **Modular architecture**: One data model supports six fundamentally different
   case types. That's a real design decision, not an accident.

3. **Technical problem-solving**: The sql.js Proxy wrapper is non-trivial engineering,
   not a tutorial copy-paste.

4. **Production-aware limitations**: I can articulate exactly what would need to
   change to make this production-ready. That shows engineering judgment.

5. **Audit trail**: Most portfolio CRUD apps skip accountability. This one makes it
   a first-class feature with real regulatory reasoning behind it.

6. **SLA engine**: Deadline tracking with color-coded countdowns and overdue alerts
   is operational UX, not just data display.

---

## How I Would Improve This Next

**Week 1 (high ROI, low risk):**
- Add bcrypt password hashing and JWT authentication
- Add server-side pagination to GET /requests
- Add soft delete (status: 'Archived') instead of hard delete

**Week 2:**
- Add email notification for SLA breach (nodemailer + SMTP)
- Add per-case comment thread (separate from audit log)
- Add CSV export for compliance reporting

**Month 1:**
- Add approval workflow state (Pending → Under Review → Approved/Rejected)
- Add RBAC (analyst vs. reviewer vs. admin roles)
- Add a reporting dashboard with trend charts (cases per week, SLA breach rate)

---

## Risks and Limitations

| Risk | Current state | Production fix |
|------|--------------|---------------|
| Auth security | Hardcoded token, plaintext passwords | bcrypt + JWT + refresh tokens |
| Concurrent access | SQLite not safe for >1 writer | PostgreSQL with connection pool |
| Scale | Client-side filtering | Server-side pagination + indexes |
| Data loss | Hard delete, no backup | Soft delete, automated backups |
| No notifications | SLA alerts are UI-only | Email/Slack integration |
| No RBAC | All users have full access | Role-based permission model |
| Single-server | No redundancy | Load balancer + read replicas |

---

## Pre-Interview Checklist

- [ ] Run `npm start` and verify login works (admin / admin123)
- [ ] Confirm dashboard shows all 5 modules with correct case counts
- [ ] Open a DSAR case — verify audit trail shows all events
- [ ] Open a VRR case — verify module badge, framework label, case type are correct
- [ ] Create a new Security Incident case — verify ID is SEC-YYYY-NNN
- [ ] Verify module filter links in sidebar work
- [ ] Verify SLA countdowns are visible and color-coded on the case list
- [ ] Be ready to explain the sql.js Proxy wrapper in detail
- [ ] Be ready to explain the single-schema multi-module design
- [ ] Be ready to explain what you would add next and why

