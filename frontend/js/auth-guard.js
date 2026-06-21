/**
 * frontend/js/auth-guard.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Included at the TOP of every protected page (dashboard, requests, etc.).
 * Reads the session token from localStorage and redirects to login if missing.
 *
 * This runs synchronously before any page content renders, preventing a flash
 * of protected content for unauthenticated users.
 */

(function authGuard() {
  const token = localStorage.getItem('trustops_token');
  if (!token) {
    // Preserve where the user was trying to go so we can redirect after login
    sessionStorage.setItem('trustops_redirect', window.location.pathname);
    window.location.replace('login.html');
  }
})();
