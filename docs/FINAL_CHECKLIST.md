# Pre-Demo / Pre-Interview Checklist — TrustOps Console

Run through this before any demo, interview, or code submission.

---

## 1. App starts correctly

```bash
npm start
```

Expected output:
```
  ✓ Database ready

╔══════════════════════════════════════════════╗
║      TrustOps Console  v2.0.0                ║
╚══════════════════════════════════════════════╝
  ✓ http://localhost:3000   Login: admin / admin123
```

If not, run `rm database/trustops.db` and restart — the database
will rebuild from seed data.

---

## 2. Login works

- [ ] Open http://localhost:3000
- [ ] Verify login page shows "TrustOps Console" branding
- [ ] Log in with admin / admin123
- [ ] Confirm redirect to dashboard

---

## 3. Dashboard shows all modules

- [ ] 5 module tiles visible in "Cases by Module" section
- [ ] Stat cards show: Total (17+), Pending, In Progress, Completed
- [ ] Overdue alert banner visible for the 2 overdue DSAR cases
- [ ] Recent cases table shows module badges
- [ ] Overdue panel shows case detail with correct days-overdue count

---

## 4. All Cases list is working

- [ ] 17 total cases visible
- [ ] Module column shows correct badge for each case type
- [ ] Privacy cases show 🔒, Vendor Risk shows 🔍, Security shows 🛡️, AI shows 🤖
- [ ] Module filter dropdown works (try "Vendor Risk Review" → shows 2 cases)
- [ ] Status filter works (try "Overdue" → shows 2 cases)
- [ ] Framework filter works (try "GDPR" → shows GDPR cases)
- [ ] Search works (type "Salesforce" → finds VRR-2026-001)
- [ ] Sidebar module links work (click "Privacy Rights" → filters to privacy cases)
- [ ] Sort headers work (click "SLA / Due Date" → sorts by deadline)

---

## 5. New Case form is working

- [ ] Navigate to "New Case"
- [ ] Default module is "Privacy Rights (DSAR)"
- [ ] Case type options show 5 DSAR types
- [ ] Framework shows GDPR/CCPA/DPDPA
- [ ] Change module to "Security Incident" — case types change to Phishing, etc.
- [ ] Case ID updates prefix to SEC-YYYY-NNN
- [ ] SLA hint updates (7-day default for Security Incident)
- [ ] Consent section is HIDDEN for non-privacy modules
- [ ] Create a test case — verify success message and link to detail page
- [ ] Verify case appears in All Cases list

---

## 6. Case detail page is working

- [ ] Click any case ID in the list
- [ ] Module badge visible in status banner
- [ ] Field labels adapt: "Data Subject" for privacy, "Vendor / Third Party" for VRR
- [ ] Case subtitle shows "Vendor Risk Review case · SOC 2 · Received..."
- [ ] Audit trail shows all historical events
- [ ] Click "Edit" — enter edit mode
- [ ] In edit mode, case type dropdown shows ONLY the types for the current module
- [ ] Framework dropdown shows ONLY the frameworks for the current module
- [ ] Module field is read-only in edit mode (cannot change module of existing case)
- [ ] Save changes — verify success toast and audit entry added
- [ ] "Mark Complete" button works — status updates and page reloads

---

## 7. Audit log is working

- [ ] Navigate to Audit Log
- [ ] 60+ entries visible (62 from seed data; grows with each action taken)
- [ ] Search works (type "VRR-2026-001" → shows vendor risk audit events)
- [ ] Action badges show correct colors
- [ ] Timestamps are in readable format

---

## 8. All branding is consistent

- [ ] Page titles: "TrustOps Console" everywhere
- [ ] Nav sidebar: "TrustOps Console" with shield icon
- [ ] Login page: "TrustOps" brand name
- [ ] No "Privacy Request Tracker" visible anywhere in UI
- [ ] No "PrivacyTrack" visible anywhere
- [ ] Server banner: "TrustOps Console v2.0.0"

---

## 9. Docs are interview-ready

- [ ] README.md explains the problem, tech stack, architecture clearly
- [ ] docs/INTERVIEW_PREP.md has 30-sec pitch, 2-min walkthrough, Q&A
- [ ] docs/ROLE_ALIGNMENT.md maps to common target roles
- [ ] No company-specific references or placeholder text

---

## 10. Code is clean

- [ ] No console.log debug statements in routes
- [ ] No placeholder TODO comments visible
- [ ] database/trustops.db exists and has 17+ cases
- [ ] .gitignore excludes node_modules and .db file

---

## Quick-reference: Demo talking points

**If asked why vanilla JS:**
"No build step. Shows I understand the DOM at a fundamental level. In production
I'd use React + TypeScript."

**If asked why sql.js instead of better-sqlite3:**
"Native compilation failed in my environment. I wrote a Proxy-based compatibility
wrapper so my route handlers didn't have to change at all. Real problem, real fix."

**If asked what makes this more than a CRUD app:**
"Multi-module architecture, SLA enforcement, immutable audit trail, domain knowledge
in privacy/risk/compliance, and the ability to explain what would be needed to
take it to production."

**If asked what you'd add next:**
"bcrypt + JWT auth, server-side pagination, soft delete, email notifications for
SLA breaches. In that priority order."

