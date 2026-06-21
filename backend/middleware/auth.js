/**
 * backend/middleware/auth.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Simple Bearer token authentication middleware.
 *
 * In production this would validate a JWT with expiry, user claims, and
 * refresh-token logic. For this portfolio demo, a hardcoded shared token
 * is sufficient to demonstrate the concept of session-protected API routes.
 *
 * Token lifecycle:
 *   1. User POSTs credentials to /api/auth/login
 *   2. Server returns VALID_TOKEN if credentials match
 *   3. Frontend stores token in localStorage
 *   4. Every subsequent API request includes: Authorization: Bearer <token>
 *   5. This middleware validates that header on every protected route
 */

const VALID_TOKEN = 'trustops-demo-token-2026';

/**
 * requireAuth middleware
 * Reads the Authorization header, validates the Bearer token,
 * and either passes control to the next handler or returns 401.
 *
 * @param {express.Request}  req
 * @param {express.Response} res
 * @param {express.NextFunction} next
 */
function requireAuth(req, res, next) {
  const authHeader = req.headers.authorization;

  // Reject missing or malformed header
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({
      error: 'Authentication required. Please log in.',
      code:  'MISSING_TOKEN'
    });
  }

  const token = authHeader.replace('Bearer ', '').trim();

  if (token !== VALID_TOKEN) {
    return res.status(401).json({
      error: 'Invalid or expired session. Please log in again.',
      code:  'INVALID_TOKEN'
    });
  }

  // Token is valid – proceed to the route handler
  next();
}

module.exports = { requireAuth, VALID_TOKEN };
