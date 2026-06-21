-- ─────────────────────────────────────────────────────────────────────────────
-- TrustOps Console — Database Schema (documentation reference)
-- ─────────────────────────────────────────────────────────────────────────────
-- This file documents the schema. The live schema is created/migrated by
-- backend/db.js (createTables + migrateDatabase) on server startup.
--
-- Phase 1 change (2026-06): added module_type column to requests table.
-- Existing rows receive DEFAULT 'Privacy Rights' via ALTER TABLE migration.
-- ─────────────────────────────────────────────────────────────────────────────

-- Users table
-- Stores operator/analyst accounts. Passwords are plain-text for this demo;
-- production would use bcrypt-hashed values.
CREATE TABLE IF NOT EXISTS users (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  username    TEXT UNIQUE NOT NULL,
  password    TEXT NOT NULL,                     -- demo only: plain text
  full_name   TEXT NOT NULL,
  role        TEXT DEFAULT 'analyst',            -- 'admin' | 'analyst'
  created_at  DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Requests / Cases table
-- Stores all workflow cases across all modules (Privacy Rights, Vendor Risk,
-- Policy Exception, Security Incident, AI Governance, Compliance Case).
--
-- module_type  — top-level workflow category (e.g. 'Privacy Rights')
-- request_type — case subtype within the module (e.g. 'Access Request')
-- region       — applicable regulation or framework (e.g. 'GDPR', 'SOC 2')
CREATE TABLE IF NOT EXISTS requests (
  id               INTEGER PRIMARY KEY AUTOINCREMENT,
  request_id       TEXT UNIQUE NOT NULL,          -- e.g. DSAR-2026-001, VRR-2026-001
  user_name        TEXT NOT NULL,                 -- subject name or requestor entity
  email            TEXT NOT NULL,                 -- contact email
  request_type     TEXT NOT NULL,                 -- case subtype (varies by module)
  region           TEXT NOT NULL,                 -- regulation / framework
  status           TEXT NOT NULL DEFAULT 'Pending',
  priority         TEXT NOT NULL DEFAULT 'Medium',
  assigned_to      TEXT,                          -- analyst assigned to this case
  notes            TEXT,                          -- free-form case notes
  date_received    DATE NOT NULL,
  due_date         DATE NOT NULL,
  consent_tracked  TEXT DEFAULT 'Not Applicable', -- privacy-specific field
  module_type      TEXT NOT NULL DEFAULT 'Privacy Rights', -- ← Phase 1 addition
  last_modified    DATETIME DEFAULT CURRENT_TIMESTAMP,
  created_at       DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Audit log table
-- Append-only event trail. Never modified via API.
-- request_id = 'SYSTEM' is used for login events.
CREATE TABLE IF NOT EXISTS audit_logs (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  request_id    TEXT NOT NULL,
  action        TEXT NOT NULL,
  performed_by  TEXT NOT NULL,
  details       TEXT,
  timestamp     DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- ─────────────────────────────────────────────────────────────────────────────
-- Valid values (enforced in backend/routes/requests.js)
-- ─────────────────────────────────────────────────────────────────────────────

-- module_type:
--   'Privacy Rights' | 'Vendor Risk Review' | 'Policy Exception'
--   'Security Incident' | 'AI Governance' | 'Compliance Case'

-- request_type (varies by module — see VALID_TYPES in requests.js):
--   Privacy Rights:      Access Request, Deletion Request, Correction Request,
--                        Consent Withdrawal, Data Portability
--   Vendor Risk Review:  Annual Vendor Assessment, New Vendor Assessment,
--                        Critical Incident Review, Vendor Offboarding
--   Policy Exception:    Data Retention Exception, Security Control Exception,
--                        Access Control Exception, Third-Party Data Sharing Exception
--   Security Incident:   Phishing Investigation, Unauthorized Access,
--                        Data Breach Response, Insider Threat Review
--   AI Governance:       Model Deployment Approval, Bias Audit,
--                        Model Performance Review, AI System Decommission
--   Compliance Case:     Regulatory Inquiry, Internal Audit Finding,
--                        Control Gap Remediation

-- region / framework:
--   Privacy:   GDPR | CCPA | DPDPA
--   Security:  ISO 27001 | SOC 2 | NIST | ISO 31000
--   AI:        EU AI Act | NIST AI RMF
--   Generic:   Internal

-- status:    Pending | In Progress | Completed | Overdue
-- priority:  Low | Medium | High
-- role:      admin | analyst
