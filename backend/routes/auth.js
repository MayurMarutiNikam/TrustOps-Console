/**
 * backend/routes/auth.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Authentication endpoints:
 *   POST /api/auth/login   – validate credentials, return token
 *   GET  /api/auth/verify  – check if current token is still valid
 */

const express            = require('express');
const router             = express.Router();
const { db }             = require('../db');
const { VALID_TOKEN }    = require('../middleware/auth');

// ─────────────────────────────────────────────────────────────────────────────
// POST /api/auth/login
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Validates username + password against the users table.
 * Returns a session token and user profile on success.
 *
 * Body:  { username: string, password: string }
 * Returns: { token, user: { username, full_name, role } }
 */
router.post('/login', (req, res) => {
  const { username, password } = req.body;

  // Input validation
  if (!username || !password) {
    return res.status(400).json({ error: 'Username and password are required.' });
  }

  try {
    // Look up user – passwords stored in plain text for demo only
    // In production: use bcrypt.compare() against a hashed password
    const user = db.prepare(
      'SELECT * FROM users WHERE username = ? AND password = ?'
    ).get(username.trim(), password);

    if (!user) {
      return res.status(401).json({ error: 'Invalid username or password.' });
    }

    // Record login in audit trail
    db.prepare(`
      INSERT INTO audit_logs (request_id, action, performed_by, details)
      VALUES ('SYSTEM', 'User Login', ?, 'User logged in successfully')
    `).run(user.username);

    return res.json({
      token: VALID_TOKEN,
      user: {
        username:  user.username,
        full_name: user.full_name,
        role:      user.role
      }
    });
  } catch (err) {
    console.error('Login error:', err);
    return res.status(500).json({ error: 'Server error during login. Please try again.' });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// GET /api/auth/verify
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Quick token validity check (used by frontend auth-guard on page load).
 * Returns 200 { valid: true } or 401 { valid: false }.
 */
router.get('/verify', (req, res) => {
  const token = (req.headers.authorization || '').replace('Bearer ', '').trim();

  if (token === VALID_TOKEN) {
    return res.json({ valid: true });
  }
  return res.status(401).json({ valid: false });
});

module.exports = router;
