/**
 * backend/routes/requests.js
 * ─────────────────────────────────────────────────────────────────────────────
 * CRUD endpoints for case/workflow records.
 *
 *   GET    /api/requests             – list all cases (search/filter/sort)
 *   GET    /api/requests/:id         – get single case
 *   POST   /api/requests             – create new case
 *   PUT    /api/requests/:id         – full update
 *   PATCH  /api/requests/:id/status  – quick status-only update
 *   DELETE /api/requests/:id         – delete case (logged to audit trail)
 *
 * All routes are protected by requireAuth middleware.
 *
 * Phase 1 changes (2026-06):
 *   - Added module_type field support (read, write, filter)
 *   - Expanded VALID_TYPES to cover all module case subtypes
 *   - Expanded VALID_REGIONS/FRAMEWORKS to cover non-privacy standards
 *   - Added ?module= filter parameter to GET /api/requests
 *   - module_type in full-text search scope
 *   - All existing DSAR behavior preserved unchanged
 */

const express          = require('express');
const router           = express.Router();
const { db }           = require('../db');
const { requireAuth }  = require('../middleware/auth');

// Protect all request routes with token auth
router.use(requireAuth);

// ── Validation helpers ────────────────────────────────────────────────────────

/**
 * Module types — the top-level workflow category.
 * Adding a new module here is the only backend change needed for new modules.
 */
const VALID_MODULES = [
  'Privacy Rights',
  'Vendor Risk Review',
  'Policy Exception',
  'Security Incident',
  'AI Governance',
  'Compliance Case'
];

/**
 * Case subtypes — union of all modules' allowed subtypes.
 * Privacy Rights subtypes are first (backward compatible).
 */
const VALID_TYPES = [
  // Privacy Rights (existing — do not remove)
  'Access Request',
  'Deletion Request',
  'Correction Request',
  'Consent Withdrawal',
  'Data Portability',

  // Vendor Risk Review
  'Annual Vendor Assessment',
  'New Vendor Assessment',
  'Critical Incident Review',
  'Vendor Offboarding',

  // Policy Exception
  'Data Retention Exception',
  'Security Control Exception',
  'Access Control Exception',
  'Third-Party Data Sharing Exception',

  // Security Incident
  'Phishing Investigation',
  'Unauthorized Access',
  'Data Breach Response',
  'Insider Threat Review',

  // AI Governance
  'Model Deployment Approval',
  'Bias Audit',
  'Model Performance Review',
  'AI System Decommission',

  // Compliance Case (generic)
  'Regulatory Inquiry',
  'Internal Audit Finding',
  'Control Gap Remediation'
];

/**
 * Applicable frameworks / regulations / standards.
 * Privacy regulations are first (backward compatible).
 */
const VALID_REGIONS = [
  // Privacy regulations (existing — do not remove)
  'GDPR',
  'CCPA',
  'DPDPA',

  // Risk / security frameworks
  'ISO 27001',
  'SOC 2',
  'NIST',
  'ISO 31000',

  // AI / emerging
  'EU AI Act',
  'NIST AI RMF',

  // Generic
  'Internal'
];

const VALID_STATUSES   = ['Pending', 'In Progress', 'Completed', 'Overdue'];
const VALID_PRIORITIES = ['Low', 'Medium', 'High'];
const EMAIL_REGEX      = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// ─────────────────────────────────────────────────────────────────────────────
// GET /api/requests
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Returns all cases. Supports:
 *   ?search=   – full-text filter across name, email, ID, assignee, module
 *   ?status=   – filter by status
 *   ?type=     – filter by request_type (case subtype)
 *   ?region=   – filter by region/framework
 *   ?module=   – filter by module_type  ← NEW in Phase 1
 *   ?sort=     – column to sort by (default: created_at)
 *   ?order=    – ASC or DESC (default: DESC)
 */
router.get('/', (req, res) => {
  try {
    const {
      search, status, type, region, module: moduleType,
      sort  = 'created_at',
      order = 'DESC'
    } = req.query;

    let query  = 'SELECT * FROM requests WHERE 1=1';
    const params = [];

    // Full-text search across key fields — now includes module_type
    if (search) {
      query += ' AND (user_name LIKE ? OR email LIKE ? OR request_id LIKE ? OR assigned_to LIKE ? OR request_type LIKE ? OR region LIKE ? OR module_type LIKE ?)';
      const s = `%${search}%`;
      params.push(s, s, s, s, s, s, s);
    }

    if (status)     { query += ' AND status = ?';       params.push(status); }
    if (type)       { query += ' AND request_type = ?'; params.push(type); }
    if (region)     { query += ' AND region = ?';       params.push(region); }
    if (moduleType) { query += ' AND module_type = ?';  params.push(moduleType); } // ← Phase 1

    // Whitelist sortable columns to prevent SQL injection
    const SORTABLE = [
      'request_id', 'user_name', 'email', 'request_type', 'region',
      'status', 'priority', 'due_date', 'date_received', 'created_at',
      'module_type'  // ← Phase 1
    ];
    const safeSort  = SORTABLE.includes(sort) ? sort : 'created_at';
    const safeOrder = order.toUpperCase() === 'ASC' ? 'ASC' : 'DESC';

    query += ` ORDER BY ${safeSort} ${safeOrder}`;

    const requests = db.prepare(query).all(...params);
    return res.json(requests);
  } catch (err) {
    console.error('GET /requests error:', err);
    return res.status(500).json({ error: 'Failed to fetch requests.' });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// GET /api/requests/:id
// ─────────────────────────────────────────────────────────────────────────────

/** Returns a single case record by its request_id. */
router.get('/:id', (req, res) => {
  try {
    const request = db.prepare(
      'SELECT * FROM requests WHERE request_id = ?'
    ).get(req.params.id);

    if (!request) {
      return res.status(404).json({ error: `Request ${req.params.id} not found.` });
    }
    return res.json(request);
  } catch (err) {
    console.error('GET /requests/:id error:', err);
    return res.status(500).json({ error: 'Failed to fetch request.' });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// POST /api/requests
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Creates a new case record.
 * module_type is optional — defaults to 'Privacy Rights' for backward
 * compatibility with the existing add-request form.
 */
router.post('/', (req, res) => {
  const {
    request_id, user_name, email, request_type, region,
    status, priority, assigned_to, notes,
    date_received, due_date, consent_tracked,
    module_type  // ← Phase 1: optional, defaults below
  } = req.body;

  // ── Required-field validation ─────────────────────────────────────────────
  const missing = [];
  if (!request_id)    missing.push('request_id');
  if (!user_name)     missing.push('user_name');
  if (!email)         missing.push('email');
  if (!request_type)  missing.push('request_type');
  if (!region)        missing.push('region');
  if (!date_received) missing.push('date_received');
  if (!due_date)      missing.push('due_date');

  if (missing.length > 0) {
    return res.status(400).json({ error: `Missing required fields: ${missing.join(', ')}` });
  }

  // ── Enum validation ───────────────────────────────────────────────────────
  if (!VALID_TYPES.includes(request_type)) {
    return res.status(400).json({ error: `Invalid request_type. Allowed: ${VALID_TYPES.join(', ')}` });
  }
  if (!VALID_REGIONS.includes(region)) {
    return res.status(400).json({ error: `Invalid region/framework. Allowed: ${VALID_REGIONS.join(', ')}` });
  }
  if (status   && !VALID_STATUSES.includes(status)) {
    return res.status(400).json({ error: `Invalid status. Allowed: ${VALID_STATUSES.join(', ')}` });
  }
  if (priority && !VALID_PRIORITIES.includes(priority)) {
    return res.status(400).json({ error: `Invalid priority. Allowed: ${VALID_PRIORITIES.join(', ')}` });
  }

  // ── module_type validation — defaults to 'Privacy Rights' ─────────────────
  const resolvedModule = module_type || 'Privacy Rights';
  if (!VALID_MODULES.includes(resolvedModule)) {
    return res.status(400).json({ error: `Invalid module_type. Allowed: ${VALID_MODULES.join(', ')}` });
  }

  // ── Email format check ────────────────────────────────────────────────────
  if (!EMAIL_REGEX.test(email)) {
    return res.status(400).json({ error: 'Invalid email address format.' });
  }

  // ── Date validation ───────────────────────────────────────────────────────
  if (new Date(due_date) < new Date(date_received)) {
    return res.status(400).json({ error: 'Due date cannot be before the date received.' });
  }

  try {
    db.prepare(`
      INSERT INTO requests
        (request_id, user_name, email, request_type, region, status, priority,
         assigned_to, notes, date_received, due_date, consent_tracked, module_type)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)
    `).run(
      request_id, user_name.trim(), email.trim(), request_type, region,
      status || 'Pending', priority || 'Medium',
      assigned_to?.trim() || null,
      notes?.trim() || null,
      date_received, due_date,
      consent_tracked?.trim() || 'Not Applicable',
      resolvedModule  // ← Phase 1
    );

    // Log creation in audit trail
    const performer = req.headers['x-user'] || 'admin';
    db.prepare(`
      INSERT INTO audit_logs (request_id, action, performed_by, details)
      VALUES (?, 'Request Created', ?, ?)
    `).run(
      request_id, performer,
      `New ${resolvedModule} case created: ${request_type} (${region}) for ${user_name}`
    );

    const created = db.prepare('SELECT * FROM requests WHERE request_id = ?').get(request_id);
    return res.status(201).json(created);
  } catch (err) {
    if (err.message.includes('UNIQUE constraint')) {
      return res.status(409).json({ error: `Request ID "${request_id}" already exists. Please refresh to get a new ID.` });
    }
    console.error('POST /requests error:', err);
    return res.status(500).json({ error: 'Failed to create request.' });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// PUT /api/requests/:id
// ─────────────────────────────────────────────────────────────────────────────

/** Full update of an existing case record. Updates last_modified timestamp. */
router.put('/:id', (req, res) => {
  const { id } = req.params;
  const {
    user_name, email, request_type, region, status, priority,
    assigned_to, notes, date_received, due_date, consent_tracked,
    module_type  // ← Phase 1
  } = req.body;

  try {
    const existing = db.prepare('SELECT * FROM requests WHERE request_id = ?').get(id);
    if (!existing) return res.status(404).json({ error: `Request ${id} not found.` });

    // Light validation on update
    if (email        && !EMAIL_REGEX.test(email))
      return res.status(400).json({ error: 'Invalid email format.' });
    if (request_type && !VALID_TYPES.includes(request_type))
      return res.status(400).json({ error: 'Invalid request_type.' });
    if (region       && !VALID_REGIONS.includes(region))
      return res.status(400).json({ error: 'Invalid region/framework.' });
    if (status       && !VALID_STATUSES.includes(status))
      return res.status(400).json({ error: 'Invalid status.' });
    if (priority     && !VALID_PRIORITIES.includes(priority))
      return res.status(400).json({ error: 'Invalid priority.' });
    if (module_type  && !VALID_MODULES.includes(module_type))
      return res.status(400).json({ error: 'Invalid module_type.' });

    db.prepare(`
      UPDATE requests
      SET user_name=?, email=?, request_type=?, region=?, status=?, priority=?,
          assigned_to=?, notes=?, date_received=?, due_date=?, consent_tracked=?,
          module_type=?,
          last_modified=CURRENT_TIMESTAMP
      WHERE request_id=?
    `).run(
      user_name    || existing.user_name,
      email        || existing.email,
      request_type || existing.request_type,
      region       || existing.region,
      status       || existing.status,
      priority     || existing.priority,
      assigned_to  !== undefined ? assigned_to : existing.assigned_to,
      notes        !== undefined ? notes        : existing.notes,
      date_received || existing.date_received,
      due_date      || existing.due_date,
      consent_tracked !== undefined ? consent_tracked : existing.consent_tracked,
      module_type  || existing.module_type,  // ← Phase 1
      id
    );

    // Audit the update
    const performer = req.headers['x-user'] || 'admin';
    db.prepare(`
      INSERT INTO audit_logs (request_id, action, performed_by, details)
      VALUES (?, 'Request Updated', ?, 'Case details modified via edit form')
    `).run(id, performer);

    const updated = db.prepare('SELECT * FROM requests WHERE request_id = ?').get(id);
    return res.json(updated);
  } catch (err) {
    console.error('PUT /requests/:id error:', err);
    return res.status(500).json({ error: 'Failed to update request.' });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// PATCH /api/requests/:id/status
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Quick status-only update (e.g. the "Mark Complete" button in the table).
 * Body: { status: 'Completed' }
 */
router.patch('/:id/status', (req, res) => {
  const { id } = req.params;
  const { status } = req.body;

  if (!status || !VALID_STATUSES.includes(status)) {
    return res.status(400).json({
      error: `Invalid or missing status. Allowed values: ${VALID_STATUSES.join(', ')}`
    });
  }

  try {
    const existing = db.prepare('SELECT * FROM requests WHERE request_id = ?').get(id);
    if (!existing) return res.status(404).json({ error: `Request ${id} not found.` });

    db.prepare(`
      UPDATE requests SET status=?, last_modified=CURRENT_TIMESTAMP WHERE request_id=?
    `).run(status, id);

    // Audit the status change with before/after values
    const performer = req.headers['x-user'] || 'admin';
    db.prepare(`
      INSERT INTO audit_logs (request_id, action, performed_by, details)
      VALUES (?, 'Status Updated', ?, ?)
    `).run(id, performer, `Status changed: ${existing.status} → ${status}`);

    return res.json({ success: true, request_id: id, status });
  } catch (err) {
    console.error('PATCH /requests/:id/status error:', err);
    return res.status(500).json({ error: 'Failed to update status.' });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// DELETE /api/requests/:id
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Deletes a case record. Audit log entry is written BEFORE deletion so the
 * trail is preserved even though the case record is removed.
 *
 * Note: In a production compliance system, prefer soft-delete (deleted=1 flag)
 * so records remain available for regulatory audits.
 */
router.delete('/:id', (req, res) => {
  const { id } = req.params;

  try {
    const existing = db.prepare('SELECT * FROM requests WHERE request_id = ?').get(id);
    if (!existing) return res.status(404).json({ error: `Request ${id} not found.` });

    // Write audit log BEFORE deleting (preserved in audit trail)
    const performer = req.headers['x-user'] || 'admin';
    db.prepare(`
      INSERT INTO audit_logs (request_id, action, performed_by, details)
      VALUES (?, 'Request Deleted', ?, ?)
    `).run(
      id, performer,
      `Case deleted. Module: ${existing.module_type}, Type: ${existing.request_type}, ` +
      `Subject: ${existing.user_name} (${existing.email}), Region: ${existing.region}`
    );

    db.prepare('DELETE FROM requests WHERE request_id = ?').run(id);

    return res.json({ success: true, message: `Request ${id} has been deleted.` });
  } catch (err) {
    console.error('DELETE /requests/:id error:', err);
    return res.status(500).json({ error: 'Failed to delete request.' });
  }
});

/**
 * Expose the valid enum lists for use by other parts of the system
 * (e.g. future admin endpoints, documentation generation).
 */
module.exports = router;
module.exports.VALID_MODULES    = VALID_MODULES;
module.exports.VALID_TYPES      = VALID_TYPES;
module.exports.VALID_REGIONS    = VALID_REGIONS;
module.exports.VALID_STATUSES   = VALID_STATUSES;
module.exports.VALID_PRIORITIES = VALID_PRIORITIES;
