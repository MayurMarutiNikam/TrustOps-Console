/**
 * backend/routes/audit.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Audit log endpoints – read-only; logs are never modified via the API.
 *
 *   GET /api/audit              – all logs (newest first, optional ?requestId= filter)
 *   GET /api/audit/:requestId   – logs for one specific request (chronological)
 */

const express          = require('express');
const router           = express.Router();
const { db }           = require('../db');
const { requireAuth }  = require('../middleware/auth');

router.use(requireAuth);

// ─────────────────────────────────────────────────────────────────────────────
// GET /api/audit
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Returns audit log entries. Supports:
 *   ?requestId=  – filter to a single request's history
 *   ?limit=      – max records to return (default 200)
 */
router.get('/', (req, res) => {
  try {
    const { requestId, limit = 200 } = req.query;
    const safeLimit = Math.min(parseInt(limit) || 200, 1000);

    let query  = 'SELECT * FROM audit_logs';
    const params = [];

    if (requestId) {
      query += ' WHERE request_id = ?';
      params.push(requestId);
    }

    query += ' ORDER BY timestamp DESC LIMIT ?';
    params.push(safeLimit);

    const logs = db.prepare(query).all(...params);
    return res.json(logs);
  } catch (err) {
    console.error('GET /audit error:', err);
    return res.status(500).json({ error: 'Failed to fetch audit logs.' });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// GET /api/audit/:requestId
// ─────────────────────────────────────────────────────────────────────────────

/** Returns the complete chronological audit trail for one DSAR request. */
router.get('/:requestId', (req, res) => {
  try {
    const logs = db.prepare(
      'SELECT * FROM audit_logs WHERE request_id = ? ORDER BY timestamp ASC'
    ).all(req.params.requestId);

    return res.json(logs);
  } catch (err) {
    console.error('GET /audit/:requestId error:', err);
    return res.status(500).json({ error: 'Failed to fetch audit logs for request.' });
  }
});

module.exports = router;
