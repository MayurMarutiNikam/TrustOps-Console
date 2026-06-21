/**
 * frontend/js/api.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Thin wrapper around fetch() that:
 *  - Injects the Authorization header automatically
 *  - Handles 401 (redirect to login) globally
 *  - Throws structured errors for non-2xx responses
 *  - Provides typed helpers: api.get(), api.post(), api.put(), api.patch(), api.delete()
 */

const api = (() => {
  const BASE = '';  // Same origin – Express serves frontend + API

  /** Read the stored session token */
  const getToken = () => localStorage.getItem('trustops_token') || '';
  const getUser  = () => localStorage.getItem('trustops_user')  || 'admin';

  /**
   * Core request helper.
   * @param {string} path   - API path, e.g. '/api/requests'
   * @param {object} opts   - fetch options (method, body, etc.)
   * @returns {Promise<any>}
   */
  async function request(path, opts = {}) {
    const headers = {
      'Content-Type':  'application/json',
      'Authorization': `Bearer ${getToken()}`,
      'X-User':        getUser(),
      ...opts.headers
    };

    let res;
    try {
      res = await fetch(BASE + path, { ...opts, headers });
    } catch (networkErr) {
      throw new Error('Network error – is the server running on port 3000?');
    }

    // Session expired or invalid token → send back to login
    if (res.status === 401) {
      localStorage.removeItem('trustops_token');
      localStorage.removeItem('trustops_user');
      window.location.replace('login.html');
      return;
    }

    let data;
    try {
      data = await res.json();
    } catch {
      throw new Error(`Server returned non-JSON response (status ${res.status})`);
    }

    if (!res.ok) {
      throw new Error(data.error || `Request failed with status ${res.status}`);
    }

    return data;
  }

  // ── Convenience methods ─────────────────────────────────────────────────────

  const get    = (path)         => request(path, { method: 'GET' });
  const post   = (path, body)   => request(path, { method: 'POST',   body: JSON.stringify(body) });
  const put    = (path, body)   => request(path, { method: 'PUT',    body: JSON.stringify(body) });
  const patch  = (path, body)   => request(path, { method: 'PATCH',  body: JSON.stringify(body) });
  const del    = (path)         => request(path, { method: 'DELETE' });

  // ── Domain-specific helpers ─────────────────────────────────────────────────

  const getDashboard   = ()       => get('/api/dashboard');
  const getRequests    = (params) => get('/api/requests?' + new URLSearchParams(params));
  const getRequest     = (id)     => get(`/api/requests/${id}`);
  const createRequest  = (data)   => post('/api/requests', data);
  const updateRequest  = (id, d)  => put(`/api/requests/${id}`, d);
  const updateStatus   = (id, s)  => patch(`/api/requests/${id}/status`, { status: s });
  const deleteRequest  = (id)     => del(`/api/requests/${id}`);
  const getAudit       = (params) => get('/api/audit?' + new URLSearchParams(params));
  const getAuditFor    = (id)     => get(`/api/audit/${id}`);

  return {
    get, post, put, patch, delete: del,
    getDashboard, getRequests, getRequest,
    createRequest, updateRequest, updateStatus, deleteRequest,
    getAudit, getAuditFor
  };
})();
