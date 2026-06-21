# TrustOps Console

A modular internal workflow platform for managing sensitive operational cases across
privacy, vendor risk, security, AI governance, and compliance. Built as a portfolio
project to demonstrate full-stack development skills in a domain-relevant context.

---

## What it is

TrustOps Console is an internal case-management system — the kind of tool that
Trust, Privacy, Risk, and Compliance teams actually use to track sensitive work.

It handles multiple workflow types through a shared operational core:

| Module | Examples |
|--------|---------|
| **Privacy Rights** | GDPR/CCPA/DPDPA data subject requests (DSARs) |
| **Vendor Risk Review** | Annual SOC 2 assessments, new vendor onboarding |
| **Policy Exception** | Data retention exceptions, security control waivers |
| **Security Incident** | Phishing investigations, unauthorized access events |
| **AI Governance** | Model deployment approvals, bias audits |
| **Compliance Case** | Regulatory inquiries, audit findings |

Every case type shares the same core: intake, assignment, SLA tracking, status
lifecycle, audit trail, and resolution. Module-specific metadata (regulation,
framework, consent tracking) appears only where relevant.

---

## The problem it solves

Internal operations teams — privacy, risk, security, compliance — spend enormous
effort tracking sensitive cases in spreadsheets, email threads, or disconnected
tools. Work gets lost. SLAs are missed. There's no audit trail. Regulators ask
questions and teams scramble.

This platform provides a structured, traceable, SLA-enforced workflow for exactly
this kind of work. Every action is logged. Every deadline is visible. Every case
has an owner.

---

## Tech stack

| Layer | Technology | Why |
|-------|-----------|-----|
| Backend | Node.js + Express | Lightweight, real-world REST API |
| Database | sql.js (WebAssembly SQLite) | Zero-install persistence; runs anywhere Node runs |
| Frontend | Vanilla HTML/CSS/JavaScript | No build step; demonstrates DOM/API fundamentals |
| Fonts | IBM Plex Sans + IBM Plex Mono | Clean, professional internal-tool aesthetic |

**No framework, no bundler, no Docker required.** The app runs with `npm start`.

### Why sql.js instead of better-sqlite3?

`better-sqlite3` requires compiling native Node addons — which fails in environments
that block downloading node headers. `sql.js` is a WebAssembly port of SQLite that
runs in pure JavaScript. A custom synchronous compatibility wrapper using the Proxy
pattern + `SyncDB`/`Stmt` classes makes it API-compatible with `better-sqlite3`, so
the rest of the codebase is unaffected. This was a real technical problem solved
during development — documented as a learning point.

---

## Installation

```bash
git clone <your-repo-url>
cd trustops-console
npm install
npm start
```

Open **http://localhost:3000**

Login with **admin / admin123**

That's it. No environment variables. No external services. No database setup.

---

## What happens when the app starts

1. `server.js` calls `await initDatabase()` — waits for the WebAssembly SQLite
   engine to initialize before accepting any requests.
2. `db.js` creates three tables if they don't exist (`users`, `requests`, `audit_logs`).
3. `migrateDatabase()` runs ALTER TABLE to add any new columns to existing databases
   (used to add `module_type` without destroying existing data).
4. `seedSampleData()` inserts 3 users + 12 DSAR cases if the table is empty.
5. `seedModuleData()` inserts 5 non-privacy cases (Vendor Risk, Policy Exception,
   Security Incident, AI Governance) if none exist yet.
6. Express starts serving on port 3000. All API routes are protected by a Bearer token.
7. The browser loads `login.html`, authenticates, and stores the token in `localStorage`.

---

## Main features

### Multi-module case management
- 6 workflow modules with distinct case types, frameworks, and SLA defaults
- One shared core: intake → assignment → status lifecycle → resolution
- Module badges visible throughout the UI (table, dashboard, detail page)
- Module quick-filter links in the sidebar nav

### SLA tracking and overdue alerts
- Due date auto-calculated from module-specific SLA defaults:
  - Privacy Rights / GDPR: 30 days · CCPA: 45 days · DPDPA: 30 days
  - Vendor Risk: 30 days · Policy Exception: 14 days
  - Security Incident: 7 days · AI Governance: 14 days
- Color-coded SLA countdowns: green → yellow → red → overdue
- Dashboard alert banners for overdue and upcoming cases
- Overdue panel on dashboard lists all past-SLA cases with days overdue

### Immutable audit trail
- Every state change is logged: creation, edits, status changes, deletions, logins
- Logs are append-only via API (no DELETE route on audit_logs)
- Searchable audit log page with action-type badges
- Per-case audit timeline on the detail page

### Dashboard
- Headline stats: total, pending, in-progress, completed, overdue
- Module breakdown: case counts per workflow module
- Bar charts: cases by type, cases by framework/regulation
- Recent cases table with module badges and SLA status
- Overdue case detail panel

### Case list (All Cases)
- Module filter dropdown (filter to one workflow type)
- Status + framework filters
- Full-text search across name, ID, type, assignee, module
- Sortable columns (click headers)
- Deep-linkable via URL params: `?module=Vendor+Risk+Review&status=In+Progress`
- Quick "Mark Complete" action inline

### Case creation (New Case)
- Module selection drives all dependent options:
  - Case type dropdown updates for the selected module
  - Framework/regulation dropdown shows module-appropriate standards
  - SLA due date auto-calculates from module default
  - Section labels change (Data Subject vs. Vendor vs. Affected Team)
  - Consent tracking field shows only for Privacy Rights module
- Case ID auto-generated with module-specific prefix (DSAR-, VRR-, PEX-, SEC-, AIG-, COMP-)

### Case detail + inline edit
- Full case metadata in view mode with module-aware field labels
- Inline edit mode: case type and framework dropdowns filtered to current module
- Module type is read-only in edit (case module cannot be changed)
- Quick status update button
- Audit timeline with chronological event log

---

## Architecture

```
trustops-console/
├── backend/
│   ├── server.js           # Express entry point (async WASM init)
│   ├── db.js               # sql.js wrapper + migration + seed
│   ├── middleware/
│   │   └── auth.js         # Bearer token middleware
│   └── routes/
│       ├── auth.js         # POST /api/auth/login, GET /api/auth/verify
│       ├── requests.js     # Full CRUD /api/requests + module filter
│       ├── dashboard.js    # GET /api/dashboard (stats + byModule)
│       └── audit.js        # GET /api/audit (read-only)
│
├── frontend/
│   ├── login.html          # Auth page
│   ├── dashboard.html      # Dashboard with module breakdown
│   ├── requests.html       # All Cases table with module filter
│   ├── add-request.html    # New Case form with module selector
│   ├── request-detail.html # Case detail + inline edit
│   ├── audit.html          # Audit trail log
│   ├── css/styles.css      # Design system (IBM Plex fonts, CSS variables)
│   └── js/
│       ├── nav.js          # Sidebar + all shared UI helpers
│       ├── api.js          # Fetch wrapper for all API calls
│       ├── auth-guard.js   # Redirect-if-not-logged-in
│       ├── dashboard.js    # Dashboard rendering logic
│       ├── requests.js     # Case list + client-side filter/sort
│       ├── add-request.js  # New Case form + MODULE_CONFIG
│       └── request-detail.js # Detail view + edit + audit timeline
│
├── database/
│   ├── schema.sql          # Schema documentation (not executed directly)
│   └── trustops.db         # SQLite database file (auto-created on first run)
│
├── docs/
│   ├── INTERVIEW_PREP.md   # Study pack: pitches, Q&A, cheat sheets
│   ├── ROLE_ALIGNMENT.md   # How this maps to real job roles
│   └── FINAL_CHECKLIST.md  # Pre-demo checklist
│
└── assets/screenshots/     # UI screenshots for portfolio/README
```

### Data flow

```
Browser → Bearer token header → requireAuth middleware
       → Route handler → SyncDB (Proxy) → sql.js (WASM SQLite)
       → JSON response → Frontend JS → DOM rendering
```

### Key technical decisions

**Single-file API responses**: Dashboard returns one payload (`stats`, `byModule`,
`byType`, `byRegion`, `recentRequests`, `overdueRequests`, `upcomingRequests`) to
minimize round trips.

**Client-side filtering**: The case list fetches all records once and filters in
the browser. This works well for demo scale (<500 records) and keeps the backend
simple. A real system would use server-side pagination.

**Proxy pattern for sql.js**: A `SyncDB` class wraps sql.js's async-initialized
database, exposing `prepare().get()`, `prepare().all()`, `prepare().run()`, and
`transaction()` — matching the `better-sqlite3` API exactly. This allows route
handlers to use synchronous-style database calls despite the WASM async init.

---

## Seed data

The app ships with demo data covering five of the six workflow modules
(Compliance Case is selectable in the form but has no pre-seeded records):

| ID | Module | Type | Status |
|----|--------|------|--------|
| DSAR-2026-001 to -012 | Privacy Rights | Access, Deletion, Correction, etc. | Mixed |
| VRR-2026-001, -002 | Vendor Risk Review | Annual/New Assessment | In Progress, Pending |
| PEX-2026-001 | Policy Exception | Data Retention Exception | Pending |
| SEC-2026-001 | Security Incident | Phishing Investigation | In Progress |
| AIG-2026-001 | AI Governance | Model Deployment Approval | Pending |

Two privacy cases are intentionally overdue to demonstrate SLA alert behavior.

---

## Screenshots

Screenshots are in `assets/screenshots/`:

- `dashboard.png` — Dashboard stat cards and case overview
- `requests-table.png` — Case list table with filters and sort
- `request-detail.png` — Case detail view with audit timeline

> **Note:** The screenshots in this repository were taken from an earlier build.
> To generate current screenshots reflecting the full TrustOps module-aware UI
> (module badges, module filter dropdown, module breakdown section), run `npm start`
> and capture the live app at `http://localhost:3000`.

---

## Scope and limitations

This is a portfolio project, not a production system. Known limitations:

- **Authentication**: Single hardcoded demo token. A production system would use
  JWT with expiry, bcrypt-hashed passwords, and per-user sessions.
- **Database**: SQLite via sql.js is not suitable for concurrent multi-user access.
  Production would use PostgreSQL or MySQL with connection pooling.
- **Scale**: Client-side filtering works at demo scale. A real system needs
  server-side pagination and indexed queries.
- **No file attachments**: Real compliance cases often require document uploads
  (identity verification, vendor questionnaires). Not implemented.
- **No role-based access control**: All authenticated users have full access.
  Production would have analyst vs. reviewer vs. admin roles.
- **No email notifications**: SLA alerts exist in the UI but don't send emails.
- **No soft delete**: Deleted cases are hard-deleted. Production systems preserve
  records for regulatory audit purposes.

---

## Future improvements

**Near-term (low effort, high value):**
- Server-side pagination for the case list
- Per-case comments/notes thread (separate from the audit log)
- Case export to CSV (evidence for audits)
- Soft delete with an archived state

**Medium-term:**
- Real authentication (JWT, bcrypt, sessions)
- Email/Slack notifications for SLA breaches and assignments
- Multi-user assignment with notification preferences
- Role-based access (analyst / reviewer / admin)

**Advanced:**
- Approval workflows (request → review → approved/rejected)
- Integration with identity providers (LDAP, SAML, OAuth)
- Metrics dashboard with trend charts
- API webhooks for downstream system integration
- Reporting module (summary PDFs for regulatory submissions)

---

## Security notes

For a demo, the security model is deliberately minimal:
- Passwords stored as plain text in SQLite (a production system uses bcrypt)
- Single shared token for all demo users
- No rate limiting on login endpoint
- CORS allows all origins (configured in `server.js`)
- XSS: user-supplied data is HTML-escaped via `escHtml()` throughout the frontend
- SQL injection: all queries use parameterized placeholders via sql.js `prepare().run()`

The XSS escaping and parameterized queries are production-quality. The auth model
is not, and is documented as such.

---

## Personal reflection

I built this project because I wanted to understand what internal workflow tools
actually look like in the wild — the ones that privacy teams, risk teams, and
compliance analysts use every day.

The interesting part wasn't the CRUD. It was the constraint design: how do you
build one data model that handles a GDPR deletion request, a vendor security
questionnaire, an AI model deployment review, and a phishing incident response —
without creating four separate applications?

The answer is a shared workflow core with module-specific metadata. The `module_type`
field enables the branching. The rest of the system — SLA tracking, audit trails,
assignment, status lifecycle — is the same for every case type. That's the key
architectural insight I wanted to demonstrate.

The sql.js challenge was real. When native compilation of `better-sqlite3` failed
(blocked node headers), I had to understand the sql.js API deeply enough to write
a compatibility wrapper that let the rest of the codebase stay unchanged. That's
the kind of problem-solving that shows up in real engineering work.

---

## Interview summary

TrustOps Console is a full-stack case management platform for internal Trust,
Privacy, Risk, and Compliance operations. It supports six workflow modules
(Privacy Rights/DSAR, Vendor Risk Review, Policy Exception, Security Incident,
AI Governance, Compliance Case) through a shared operational core — one data model,
one audit trail, one SLA engine. Built with Node.js + Express + WebAssembly SQLite
(sql.js) on the backend and vanilla JavaScript on the frontend. The interesting
engineering is in the sql.js compatibility layer (Proxy pattern), the module-aware
form logic (MODULE_CONFIG drives conditional field rendering), and the design
choice to handle very different case types through a single shared schema rather
than separate tables. Demonstrates domain knowledge in privacy compliance (GDPR
Art. 15/17, CCPA, DPDPA), vendor risk management, AI governance (EU AI Act),
and audit accountability — alongside the full-stack technical implementation.

---

*Built as a portfolio project demonstrating full-stack development, domain
knowledge in trust/risk/compliance operations, and technical problem-solving.*
