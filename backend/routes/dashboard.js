/**
 * backend/routes/dashboard.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Dashboard aggregation endpoint.
 *
 *   GET /api/dashboard – returns all statistics for the dashboard view
 *
 * Returns a single JSON payload containing:
 *   - stats           { total, pending, inProgress, completed, overdue }
 *   - byModule        [ { module_type, count } ... ]   ← NEW Phase 1
 *   - byType          [ { request_type, count } ... ]
 *   - byRegion        [ { region, count } ... ]
 *   - byPriority      [ { priority, count } ... ]
 *   - byStatus        [ { status, count } ... ]
 *   - recentRequests  – last 5 cases added
 *   - overdueRequests – all overdue cases (for the alert panel)
 *   - upcomingRequests – cases due within 7 days
 *
 * Phase 1 changes (2026-06):
 *   - Added byModule breakdown query
 *   - All existing queries and response shape preserved unchanged
 */

const express          = require('express');
const router           = express.Router();
const { db }           = require('../db');
const { requireAuth }  = require('../middleware/auth');

router.use(requireAuth);

// ─────────────────────────────────────────────────────────────────────────────
// GET /api/dashboard
// ─────────────────────────────────────────────────────────────────────────────

router.get('/', (req, res) => {
  try {
    // ── Headline stats ───────────────────────────────────────────────────────
    const total      = db.prepare("SELECT COUNT(*) as n FROM requests").get().n;
    const pending    = db.prepare("SELECT COUNT(*) as n FROM requests WHERE status='Pending'").get().n;
    const inProgress = db.prepare("SELECT COUNT(*) as n FROM requests WHERE status='In Progress'").get().n;
    const completed  = db.prepare("SELECT COUNT(*) as n FROM requests WHERE status='Completed'").get().n;
    const overdue    = db.prepare("SELECT COUNT(*) as n FROM requests WHERE status='Overdue'").get().n;

    // ── Module breakdown ─────────────────────────────────────────────────────
    // NEW in Phase 1: cross-module summary for platform-level visibility
    const byModule = db.prepare(`
      SELECT module_type, COUNT(*) as count
      FROM requests GROUP BY module_type ORDER BY count DESC
    `).all();

    // ── Breakdowns ───────────────────────────────────────────────────────────
    const byType = db.prepare(`
      SELECT request_type, COUNT(*) as count
      FROM requests GROUP BY request_type ORDER BY count DESC
    `).all();

    const byRegion = db.prepare(`
      SELECT region, COUNT(*) as count
      FROM requests GROUP BY region ORDER BY count DESC
    `).all();

    const byPriority = db.prepare(`
      SELECT priority, COUNT(*) as count
      FROM requests GROUP BY priority
    `).all();

    const byStatus = db.prepare(`
      SELECT status, COUNT(*) as count
      FROM requests GROUP BY status
    `).all();

    // ── Recent requests ──────────────────────────────────────────────────────
    const recentRequests = db.prepare(`
      SELECT * FROM requests ORDER BY created_at DESC LIMIT 5
    `).all();

    // ── Overdue detail for alert banner ─────────────────────────────────────
    const overdueRequests = db.prepare(`
      SELECT * FROM requests WHERE status = 'Overdue' ORDER BY due_date ASC
    `).all();

    // ── Upcoming (due within 7 days, not yet overdue) ────────────────────────
    const upcomingRequests = db.prepare(`
      SELECT * FROM requests
      WHERE status NOT IN ('Completed','Overdue')
        AND due_date BETWEEN date('now') AND date('now','+7 days')
      ORDER BY due_date ASC
    `).all();

    return res.json({
      stats: { total, pending, inProgress, completed, overdue },
      byModule,          // ← Phase 1 addition
      byType,
      byRegion,
      byPriority,
      byStatus,
      recentRequests,
      overdueRequests,
      upcomingRequests
    });
  } catch (err) {
    console.error('GET /dashboard error:', err);
    return res.status(500).json({ error: 'Failed to fetch dashboard data.' });
  }
});

module.exports = router;
