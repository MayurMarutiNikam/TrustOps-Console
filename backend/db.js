/**
 * backend/db.js  —  sql.js (pure-JS WebAssembly SQLite)
 *
 * Wraps sql.js in a better-sqlite3-compatible synchronous interface.
 * The Proxy pattern lets routes use `const { db } = require('../db')` as-is.
 *
 * Phase 1 changes (2026-06):
 *   - Added module_type column to requests table (DEFAULT 'Privacy Rights')
 *   - Added migrateDatabase() for in-place schema upgrades on existing DBs
 *   - Added seedModuleData() with demo cases for Vendor Risk, Policy Exception,
 *     Security Incident, and AI Governance modules
 */

const initSqlJs = require('sql.js');
const path = require('path');
const fs   = require('fs');

const dbDir  = path.join(__dirname, '..', 'database');
const dbPath = path.join(dbDir, 'trustops.db');
if (!fs.existsSync(dbDir)) fs.mkdirSync(dbDir, { recursive: true });

let _db = null;   // set by initDatabase()

// Proxy: routes can do `const { db } = require('../db')` before initDatabase()
const db = new Proxy({}, {
  get(_, prop) {
    if (!_db) throw new Error('Database not initialized');
    const v = _db[prop];
    return typeof v === 'function' ? v.bind(_db) : v;
  }
});

// ── Statement: mimics better-sqlite3 .get() / .all() / .run() ────────────────
class Stmt {
  constructor(sqlDb, sql, sdb) { this._d = sqlDb; this._sql = sql; this._sdb = sdb; }

  _norm(a) {
    if (a.length === 0) return [];
    if (a.length === 1 && Array.isArray(a[0])) return a[0];
    return a;
  }

  get(...a) {
    const p = this._norm(a);
    const stmt = this._d.prepare(this._sql);
    if (p.length) stmt.bind(p);
    const row = stmt.step() ? stmt.getAsObject() : null;
    stmt.free();
    return row;
  }

  all(...a) {
    const p = this._norm(a);
    const stmt = this._d.prepare(this._sql);
    if (p.length) stmt.bind(p);
    const rows = [];
    while (stmt.step()) rows.push(stmt.getAsObject());
    stmt.free();
    return rows;
  }

  run(...a) {
    const p = this._norm(a);
    this._d.run(this._sql, p.length ? p : []);
    this._sdb._save();
    return this;
  }
}

// ── SyncDB: the actual db object exposed via Proxy ────────────────────────────
class SyncDB {
  constructor(sqlDb) { this._d = sqlDb; this._inTx = false; }

  _save() {
    if (this._inTx) return;
    try { fs.writeFileSync(dbPath, Buffer.from(this._d.export())); }
    catch (e) { console.error('DB save error:', e.message); }
  }

  pragma()     {}
  exec(sql)    { this._d.run(sql); this._save(); return this; }
  prepare(sql) { return new Stmt(this._d, sql, this); }

  transaction(fn) {
    return (...args) => {
      this._d.run('BEGIN');
      this._inTx = true;
      try   { fn(...args); this._d.run('COMMIT'); }
      catch (e) { try { this._d.run('ROLLBACK'); } catch {} throw e; }
      finally   { this._inTx = false; this._save(); }
    };
  }
}

// ── Schema ────────────────────────────────────────────────────────────────────
// Creates tables on a fresh database. Does NOT modify existing tables —
// that is handled separately by migrateDatabase() below.
function createTables(sdb) {
  sdb.exec(`CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT UNIQUE NOT NULL, password TEXT NOT NULL,
    full_name TEXT NOT NULL, role TEXT DEFAULT 'analyst',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP)`);

  sdb.exec(`CREATE TABLE IF NOT EXISTS requests (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    request_id TEXT UNIQUE NOT NULL, user_name TEXT NOT NULL,
    email TEXT NOT NULL, request_type TEXT NOT NULL, region TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'Pending', priority TEXT NOT NULL DEFAULT 'Medium',
    assigned_to TEXT, notes TEXT, date_received DATE NOT NULL, due_date DATE NOT NULL,
    consent_tracked TEXT DEFAULT 'Not Applicable',
    module_type TEXT NOT NULL DEFAULT 'Privacy Rights',
    last_modified DATETIME DEFAULT CURRENT_TIMESTAMP,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP)`);

  sdb.exec(`CREATE TABLE IF NOT EXISTS audit_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    request_id TEXT NOT NULL, action TEXT NOT NULL,
    performed_by TEXT NOT NULL, details TEXT,
    timestamp DATETIME DEFAULT CURRENT_TIMESTAMP)`);
}

// ── Migration: safe in-place schema upgrades for existing databases ───────────
// Runs AFTER createTables(). Uses PRAGMA table_info to check before altering.
function migrateDatabase(sdb) {
  const raw = sdb._d;

  // ── Add module_type column if not present ──────────────────────────────────
  // Existing rows automatically receive DEFAULT 'Privacy Rights', preserving
  // all 12 DSAR records without any data change.
  const cols = sdb.prepare('PRAGMA table_info(requests)').all();
  const hasModuleType = cols.some(c => c.name === 'module_type');
  if (!hasModuleType) {
    raw.run("ALTER TABLE requests ADD COLUMN module_type TEXT NOT NULL DEFAULT 'Privacy Rights'");
    sdb._save();
    console.log("  ✓ Migration: added module_type column (existing records → 'Privacy Rights')");
  }
}

// ── Seed: core privacy/DSAR demo data ─────────────────────────────────────────
function seedSampleData(sdb) {
  const raw = sdb._d;

  // Users
  if (sdb.prepare('SELECT COUNT(*) as n FROM users').get().n === 0) {
    raw.run('BEGIN');
    [['admin','admin123','Alex Morgan','admin'],
     ['sarah.chen','chen2026','Sarah Chen','analyst'],
     ['rahul.nair','nair2026','Rahul Nair','analyst']]
      .forEach(r => raw.run('INSERT INTO users (username,password,full_name,role) VALUES (?,?,?,?)', r));
    raw.run('COMMIT');
  }

  // Privacy / DSAR requests + audit logs
  if (sdb.prepare('SELECT COUNT(*) as n FROM requests').get().n > 0) return;

  // Explicit module_type included in every insert (privacy seed = 'Privacy Rights')
  const REQS = `INSERT INTO requests
    (request_id,user_name,email,request_type,region,status,priority,
     assigned_to,notes,date_received,due_date,consent_tracked,module_type) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`;

  const LOGS = `INSERT INTO audit_logs
    (request_id,action,performed_by,details,timestamp) VALUES (?,?,?,?,?)`;

  raw.run('BEGIN');

  [['DSAR-2026-001','Maria Santos','maria.santos@emailexample.com','Access Request','GDPR','Completed','Low','Sarah Chen','Data subject requested full copy of personal data held under EU GDPR Article 15. Delivered via encrypted package to verified email.','2026-03-10','2026-04-09','Yes - consent confirmed on 2026-03-12','Privacy Rights'],
   ['DSAR-2026-002','James Wilson','james.wilson@mailsample.com','Deletion Request','CCPA','In Progress','Medium','Alex Morgan','California resident requested deletion of all personal data under Cal. Civ. Code s.1798.105. Coordinating with marketing, CRM, and payment processor teams.','2026-04-15','2026-05-30','No - deletion request; all consent revoked','Privacy Rights'],
   ['DSAR-2026-003','Priya Sharma','priya.sharma@examplemail.com','Data Portability','DPDPA','Pending','High','Rahul Nair','Request for machine-readable data export under India DPDPA 2023. Awaiting identity verification via Aadhaar-linked process.','2026-05-20','2026-06-19','Yes - digital consent obtained on registration','Privacy Rights'],
   ['DSAR-2026-004','Robert Chen','robert.chen@sampleemail.com','Correction Request','GDPR','Completed','Medium','Sarah Chen','Incorrect date of birth in customer record. Updated after identity verification with supporting government documentation.','2026-02-28','2026-03-29','Yes - verified via government-issued ID','Privacy Rights'],
   ['DSAR-2026-005','Aisha Patel','aisha.patel@testinbox.com','Access Request','CCPA','Overdue','High','Alex Morgan','ESCALATED: 45-day CCPA SLA exceeded. Delays due to third-party processor response. Legal team notified. Formal extension notice sent to data subject.','2026-03-25','2026-05-09','Pending verification','Privacy Rights'],
   ['DSAR-2026-006','Thomas Mueller','thomas.mueller@demomail.com','Consent Withdrawal','GDPR','Pending','Low','Sarah Chen','Request to withdraw marketing consent under GDPR Art. 7(3). Added to opt-out processing queue.','2026-05-28','2026-06-27','No - consent being withdrawn','Privacy Rights'],
   ['DSAR-2026-007','Sarah Johnson','sarah.johnson@sampledomain.com','Deletion Request','DPDPA','In Progress','Medium','Rahul Nair','Data principal erasure request under DPDPA Sec. 13. Sub-processors notified. Confirmations expected within 5 business days.','2026-05-01','2026-05-31','No - erasure request','Privacy Rights'],
   ['DSAR-2026-008','Michael Lee','michael.lee@mailtest.com','Data Portability','CCPA','Overdue','High','Alex Morgan','CRITICAL OVERDUE: Data portability SLA severely exceeded. Legacy system migration blocked export pipeline. California AG notification prepared. Legal counsel engaged.','2026-03-01','2026-04-15','Yes - consent on file','Privacy Rights'],
   ['DSAR-2026-009','Fatima Al-Hassan','fatima.alhassan@exampledomain.com','Access Request','GDPR','Pending','Medium','Sarah Chen','Subject Access Request under GDPR Art. 15. Identity verification email sent to registered address. Awaiting confirmation.','2026-05-30','2026-06-29','Pending verification','Privacy Rights'],
   ['DSAR-2026-010','Carlos Rodriguez','carlos.rodriguez@testmail.com','Correction Request','DPDPA','Completed','Low','Rahul Nair','Address correction verified against utility bill. Updated across 3 internal systems. Sub-processors notified. Confirmation sent to data principal.','2026-04-10','2026-05-10','Yes - identity verified','Privacy Rights'],
   ['DSAR-2026-011','Emma Thompson','emma.thompson@demoemail.com','Consent Withdrawal','CCPA','In Progress','Medium','Alex Morgan','Opt-out of sale of personal information under s.1798.120 (CCPA). Opt-out signals sent to 6 advertising technology partners. Awaiting confirmations.','2026-05-05','2026-06-19','No - opting out of data sale','Privacy Rights'],
   ['DSAR-2026-012','Raj Patel','raj.patel@sampleinbox.com','Deletion Request','GDPR','Pending','High','Sarah Chen','Right to erasure under GDPR Art. 17. Data subject previously withdrew consent. All legitimate grounds for processing under review. HIGH PRIORITY.','2026-05-25','2026-06-24','No - consent withdrawn; deletion requested','Privacy Rights']
  ].forEach(r => raw.run(REQS, r));

  [['DSAR-2026-001','Case Created','admin','New GDPR Access Request created for Maria Santos','2026-03-10 09:15:00'],
   ['DSAR-2026-001','Identity Verified','sarah.chen','Identity confirmed via email verification link','2026-03-12 11:30:00'],
   ['DSAR-2026-001','Status Updated','sarah.chen','Status changed: Pending → In Progress','2026-03-12 11:31:00'],
   ['DSAR-2026-001','Data Compiled','sarah.chen','Export package prepared: profile data, transaction history, preferences (3 MB)','2026-03-25 14:20:00'],
   ['DSAR-2026-001','Request Completed','sarah.chen','Encrypted package delivered to verified email. Status set to Completed.','2026-04-02 16:45:00'],
   ['DSAR-2026-002','Case Created','admin','New CCPA Deletion Request for James Wilson (CA resident)','2026-04-15 10:05:00'],
   ['DSAR-2026-002','Status Updated','admin','Status changed: Pending → In Progress','2026-04-18 09:00:00'],
   ['DSAR-2026-002','Data Mapping Initiated','alex.morgan','Identified 4 data repositories: CRM, analytics, email platform, payments','2026-04-22 13:15:00'],
   ['DSAR-2026-002','Sub-processors Notified','alex.morgan','Deletion requests forwarded to 4 sub-processors per CCPA requirements','2026-05-01 10:30:00'],
   ['DSAR-2026-003','Case Created','admin','New DPDPA Data Portability Request for Priya Sharma','2026-05-20 14:00:00'],
   ['DSAR-2026-003','Assigned','admin','Request assigned to Rahul Nair (DPDPA compliance specialist)','2026-05-20 14:05:00'],
   ['DSAR-2026-003','Identity Requested','rahul.nair','Aadhaar-linked identity verification initiated','2026-05-22 10:00:00'],
   ['DSAR-2026-004','Case Created','admin','New GDPR Correction Request for Robert Chen','2026-02-28 08:30:00'],
   ['DSAR-2026-004','Status Updated','sarah.chen','Status changed: Pending → In Progress. Verification docs requested.','2026-03-02 10:00:00'],
   ['DSAR-2026-004','Documentation Received','sarah.chen','Government-issued ID received and verified against customer record','2026-03-10 11:15:00'],
   ['DSAR-2026-004','Record Updated','sarah.chen','Date of birth corrected in customer database and 2 linked systems','2026-03-15 15:30:00'],
   ['DSAR-2026-004','Request Completed','sarah.chen','Confirmation letter sent to data subject. Case closed.','2026-03-20 09:45:00'],
   ['DSAR-2026-005','Case Created','admin','New CCPA Access Request for Aisha Patel','2026-03-25 11:00:00'],
   ['DSAR-2026-005','Status Updated','alex.morgan','Status changed: Pending → In Progress','2026-03-27 09:30:00'],
   ['DSAR-2026-005','SLA Alert','system','AUTOMATED: Request approaching 45-day CCPA deadline. Escalation triggered.','2026-05-05 00:00:00'],
   ['DSAR-2026-005','Status Updated','admin','Status set to Overdue. SLA of 45 days exceeded. Legal notified.','2026-05-10 08:00:00'],
   ['DSAR-2026-005','Legal Escalation','admin','Third-party processor delays documented. CA AG notification prepared.','2026-05-15 14:00:00'],
   ['DSAR-2026-006','Case Created','admin','New GDPR Consent Withdrawal for Thomas Mueller','2026-05-28 16:20:00'],
   ['DSAR-2026-006','Assigned','admin','Request assigned to Sarah Chen for processing','2026-05-28 16:21:00'],
   ['DSAR-2026-007','Case Created','admin','New DPDPA Deletion Request for Sarah Johnson','2026-05-01 09:00:00'],
   ['DSAR-2026-007','Identity Verified','rahul.nair','Identity verified via Aadhaar-linked e-KYC','2026-05-03 11:00:00'],
   ['DSAR-2026-007','Status Updated','rahul.nair','Status changed: Pending → In Progress. Sub-processors notified.','2026-05-03 11:05:00'],
   ['DSAR-2026-007','Sub-processors Notified','rahul.nair','Deletion instructions sent to 3 registered data processors','2026-05-10 14:30:00'],
   ['DSAR-2026-008','Case Created','admin','New CCPA Data Portability Request for Michael Lee','2026-03-01 10:00:00'],
   ['DSAR-2026-008','Status Updated','alex.morgan','Status changed: Pending → In Progress','2026-03-04 09:00:00'],
   ['DSAR-2026-008','Technical Blocker','alex.morgan','Legacy system migration preventing data export. Delay documented.','2026-04-01 15:00:00'],
   ['DSAR-2026-008','SLA Alert','system','AUTOMATED: CCPA 45-day SLA exceeded. Critical escalation.','2026-04-15 00:00:00'],
   ['DSAR-2026-008','Status Updated','admin','Status set to Overdue. Legal counsel engaged. Extension notice sent.','2026-04-16 09:00:00'],
   ['DSAR-2026-008','Legal Escalation','admin','Formal extension notice filed. CA AG notification prepared.','2026-04-20 14:00:00'],
   ['DSAR-2026-009','Case Created','admin','New GDPR Access Request for Fatima Al-Hassan','2026-05-30 10:30:00'],
   ['DSAR-2026-009','Identity Verification Sent','sarah.chen','Verification email sent to registered address','2026-05-31 09:00:00'],
   ['DSAR-2026-010','Case Created','admin','New DPDPA Correction Request for Carlos Rodriguez','2026-04-10 11:00:00'],
   ['DSAR-2026-010','Status Updated','rahul.nair','Status changed: Pending → In Progress','2026-04-12 10:00:00'],
   ['DSAR-2026-010','Verification Complete','rahul.nair','Address confirmed against utility bill provided by data principal','2026-04-18 14:00:00'],
   ['DSAR-2026-010','Data Updated','rahul.nair','Address corrected in 3 internal systems. Sub-processors notified.','2026-04-22 16:00:00'],
   ['DSAR-2026-010','Request Completed','rahul.nair','Confirmation sent to Carlos Rodriguez. Case closed.','2026-04-30 09:00:00'],
   ['DSAR-2026-011','Case Created','admin','New CCPA Consent Withdrawal (Do Not Sell) for Emma Thompson','2026-05-05 13:00:00'],
   ['DSAR-2026-011','Status Updated','alex.morgan','Status changed: Pending → In Progress','2026-05-07 09:30:00'],
   ['DSAR-2026-011','Opt-Out Propagated','alex.morgan','Opt-out signals sent to 6 advertising technology partners','2026-05-15 11:00:00'],
   ['DSAR-2026-012','Case Created','admin','New GDPR Right to Erasure request for Raj Patel','2026-05-25 15:00:00'],
   ['DSAR-2026-012','Priority Escalated','admin','Priority raised to High. Subject has active consent withdrawal on record.','2026-05-25 15:05:00'],
   ['DSAR-2026-012','Legal Grounds Review','admin','Reviewing all processing grounds under GDPR Art. 17 exemptions','2026-05-28 10:00:00'],
   ['SYSTEM','User Login','admin','User admin logged in','2026-06-06 08:00:00'],
   ['SYSTEM','User Login','sarah.chen','User sarah.chen logged in','2026-06-05 09:15:00'],
   ['SYSTEM','User Login','rahul.nair','User rahul.nair logged in','2026-06-04 08:30:00']
  ].forEach(r => raw.run(LOGS, r));

  raw.run('COMMIT');
}

// ── Seed: non-privacy module demo cases ───────────────────────────────────────
// Runs separately from seedSampleData() so it is safe to add to existing
// databases that already have the 12 DSAR records.
// Guards against re-seeding by checking for existing non-privacy records.
function seedModuleData(sdb) {
  const raw = sdb._d;

  // Only seed if there are no non-privacy-rights cases yet
  const nonPrivacyCount = sdb.prepare(
    "SELECT COUNT(*) as n FROM requests WHERE module_type != 'Privacy Rights'"
  ).get().n;

  if (nonPrivacyCount > 0) return;

  const REQS = `INSERT INTO requests
    (request_id,user_name,email,request_type,region,status,priority,
     assigned_to,notes,date_received,due_date,consent_tracked,module_type) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`;

  const LOGS = `INSERT INTO audit_logs
    (request_id,action,performed_by,details,timestamp) VALUES (?,?,?,?,?)`;

  raw.run('BEGIN');

  // ── Vendor Risk Review cases ───────────────────────────────────────────────
  [['VRR-2026-001','Salesforce (CRM Platform)','vendor-security@salesforce.com','Annual Vendor Assessment','SOC 2','In Progress','High','Alex Morgan','Annual security review of Salesforce CRM. Requesting updated SOC 2 Type II report and completion of internal vendor security questionnaire. Critical dependency: houses customer PII for 180k accounts.','2026-05-15','2026-06-14','Not Applicable','Vendor Risk Review'],
   ['VRR-2026-002','OpenAI (API Integration)','security@openai.com','New Vendor Assessment','ISO 27001','Pending','High','Rahul Nair','New vendor onboarding risk assessment for OpenAI API integration proposed by the ML team. Evaluating data processing agreements, model training data policies, and residency requirements under GDPR Art. 28.','2026-06-01','2026-06-30','Not Applicable','Vendor Risk Review']
  ].forEach(r => raw.run(REQS, r));

  [['VRR-2026-001','Case Created','admin','Vendor Risk Review initiated for Salesforce CRM annual SOC 2 assessment cycle','2026-05-15 09:00:00'],
   ['VRR-2026-001','Questionnaire Sent','alex.morgan','Security questionnaire (63 controls) dispatched to Salesforce vendor contact','2026-05-16 10:30:00'],
   ['VRR-2026-001','Status Updated','alex.morgan','Status changed: Pending → In Progress. Initial documentation received.','2026-05-22 14:00:00'],
   ['VRR-2026-002','Case Created','admin','New vendor onboarding risk assessment initiated for OpenAI API integration','2026-06-01 11:00:00'],
   ['VRR-2026-002','Assigned','admin','Assigned to Rahul Nair for AI vendor security and DPA evaluation','2026-06-01 11:05:00']
  ].forEach(r => raw.run(LOGS, r));

  // ── Policy Exception case ─────────────────────────────────────────────────
  [['PEX-2026-001','Finance Team (Internal)','finance-ops@company.internal','Data Retention Exception','GDPR','Pending','Medium','Sarah Chen','Finance team requests exception to standard 3-year data retention policy. Audit requirements under ICAI mandate 7-year retention of financial records containing personal data. Legal review required to confirm GDPR Art. 17(3)(b) legitimate basis for extended retention.','2026-06-03','2026-06-17','Not Applicable','Policy Exception']
  ].forEach(r => raw.run(REQS, r));

  [['PEX-2026-001','Case Created','admin','Policy exception requested: Finance seeking 7-year data retention (standard is 3 years)','2026-06-03 09:30:00'],
   ['PEX-2026-001','Assigned','admin','Assigned to Sarah Chen for GDPR Art. 17(3)(b) legal basis review','2026-06-03 09:31:00']
  ].forEach(r => raw.run(LOGS, r));

  // ── Security Incident case ────────────────────────────────────────────────
  [['SEC-2026-001','Engineering Team (Internal)','security-response@company.internal','Phishing Investigation','NIST','In Progress','High','Alex Morgan','Credential phishing campaign targeting engineering team via spoofed GitHub notification emails. 3 accounts clicked malicious link. Immediate password resets enforced. MFA status verified. Investigating whether credentials were exfiltrated before reset.','2026-06-08','2026-06-15','Not Applicable','Security Incident']
  ].forEach(r => raw.run(REQS, r));

  [['SEC-2026-001','Incident Reported','admin','Credential phishing incident flagged: 3 engineering accounts received spoofed GitHub 2FA email','2026-06-08 14:00:00'],
   ['SEC-2026-001','Initial Triage','alex.morgan','Affected accounts identified. Forced password resets applied. MFA re-verified on all 3 accounts.','2026-06-08 15:30:00'],
   ['SEC-2026-001','Status Updated','alex.morgan','Status changed: Pending → In Progress. Root cause analysis and log review underway.','2026-06-08 16:00:00']
  ].forEach(r => raw.run(LOGS, r));

  // ── AI Governance case ────────────────────────────────────────────────────
  [['AIG-2026-001','ML Platform Team','ml-platform@company.internal','Model Deployment Approval','EU AI Act','Pending','High','Rahul Nair','Deployment review for Customer Churn Prediction Model v3 (XGBoost, trained on 24-month transaction history). Model will influence contract renewal outreach for 40k enterprise accounts. Requires bias audit, explainability documentation, and EU AI Act Article 6 risk classification before production deployment.','2026-06-10','2026-06-24','Not Applicable','AI Governance']
  ].forEach(r => raw.run(REQS, r));

  [['AIG-2026-001','Case Created','admin','AI governance review initiated: Customer Churn Prediction Model v3 proposed for production','2026-06-10 10:00:00'],
   ['AIG-2026-001','Assigned','admin','Assigned to Rahul Nair for bias audit and EU AI Act Art. 6 risk classification','2026-06-10 10:05:00']
  ].forEach(r => raw.run(LOGS, r));

  raw.run('COMMIT');
  console.log('  ✓ Module seed: 5 demo cases added (Vendor Risk ×2, Policy Exception ×1, Security Incident ×1, AI Governance ×1)');
}

// ── Public init ───────────────────────────────────────────────────────────────
async function initDatabase() {
  const SQL   = await initSqlJs();
  const sqlDb = fs.existsSync(dbPath)
    ? new SQL.Database(fs.readFileSync(dbPath))
    : new SQL.Database();

  const sdb = new SyncDB(sqlDb);

  createTables(sdb);      // creates tables on new DB; no-op on existing
  migrateDatabase(sdb);   // adds new columns to existing DB if needed
  seedSampleData(sdb);    // seeds privacy/DSAR records if table is empty
  seedModuleData(sdb);    // seeds non-privacy module records if none exist

  sdb._save();

  _db = sdb;
  console.log('  ✓ Database ready');
}

module.exports = { db, initDatabase };
