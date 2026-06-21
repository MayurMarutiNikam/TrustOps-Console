# Role Alignment — TrustOps Console

How this project maps to common roles that value trust, risk, privacy, and compliance
engineering experience.

---

## Trust & Safety Engineer / Privacy Engineer

**What they do:** Build systems to handle regulatory obligations (GDPR, CCPA, DPDPA),
process user data rights requests, and implement privacy-by-design practices.

**How this project demonstrates those skills:**
- DSAR workflow with correct SLA windows per regulation (GDPR: 30d, CCPA: 45d, DPDPA: 30d)
- Consent tracking field with audit evidence
- Immutable audit trail (accountability under GDPR Art. 5(2))
- Privacy-by-design: the system makes it easy to track every data subject request
  and prove it was handled within the required SLA
- Multi-regulation support in one workflow engine

**Interview angles:**
> "I built a full DSAR workflow system supporting GDPR, CCPA, and DPDPA with
> per-regulation SLA enforcement and an immutable audit log. The same engine
> was then extended to handle vendor risk reviews and AI governance cases."

---

## GRC / Compliance Engineer

**What they do:** Build or maintain systems that track compliance obligations,
manage risk, generate audit evidence, and support regulatory reporting.

**How this project demonstrates those skills:**
- Governance, Risk, and Compliance (GRC) concepts implemented in code
- Audit trail as the accountability artifact
- SLA enforcement with overdue alerts and dashboard visibility
- Module-based case categorization across multiple risk domains
- Framework mapping: GDPR, CCPA, ISO 27001, SOC 2, NIST, EU AI Act

**Interview angles:**
> "This project shows I understand that compliance isn't just policy — it's
> workflow systems, accountability records, and SLA enforcement. I implemented
> all three."

---

## Security Engineer / Security Operations

**What they do:** Build tooling for incident response, vulnerability tracking,
threat investigation, and security monitoring workflows.

**How this project demonstrates those skills:**
- Security Incident module with Phishing, Unauthorized Access, Data Breach case types
- NIST Cybersecurity Framework applied as the response standard
- Case assignment, triage notes, status lifecycle for security operations
- Audit trail of all investigation actions and findings
- SLA: 7-day default for security incidents (reflects real urgency)

**Interview angles:**
> "I built an incident response case management module on the same workflow
> engine as the privacy tracker. It shows I can apply engineering skills to
> security operations tooling, not just application security."

---

## Full-Stack Software Engineer (at a trust/compliance/risk company)

**What they do:** Build internal tools, dashboards, and workflow systems that
compliance, privacy, or operations teams use to do their work.

**How this project demonstrates those skills:**
- Complete full-stack implementation: REST API, persistence layer, frontend
- Vanilla JavaScript without framework dependency
- Custom WebAssembly SQLite compatibility layer (Proxy pattern)
- Client-side filter/search/sort, SLA calculation, badge rendering
- Modular architecture: one schema, six case types, clean separation of concerns
- Runs locally with `npm start` — no infrastructure required

**Interview angles:**
> "I built the whole stack myself — backend routes, database wrapper, frontend
> rendering, form logic. No framework magic. That means I can explain every line."

---

## What this project is NOT claiming

- It is not a production system. Auth is demo-quality. SQLite doesn't scale.
- It is not an AI/ML project. The AI Governance module tracks governance cases
  about AI systems — it doesn't use AI internally.
- It is not a replacement for OneTrust or ServiceNow. It's a portfolio
  demonstration of how those systems work at a conceptual and implementation level.

The claim is: I understand the domain, I can implement the core workflows, and I
can talk intelligently about what would be needed to take this to production.

