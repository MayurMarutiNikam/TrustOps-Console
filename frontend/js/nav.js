/**
 * frontend/js/nav.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Injects the shared sidebar navigation into every protected page,
 * highlights the active menu item, wires up logout, and handles
 * the mobile hamburger toggle.
 *
 * Also exports shared UI helpers used across all pages:
 *   formatDate(), formatDateTime(), calcSLA(),
 *   getStatusBadge(), getPriorityHtml(), getRegionBadge(),
 *   getModuleBadge(), escHtml(), showToast(), generateCaseId()
 *
 * Phase 2 change: rebranded to TrustOps Console; nav extended with
 * module quick-filter links; getRegionBadge and getModuleBadge cover
 * all frameworks; generateCaseId() replaces generateRequestId().
 */

// ─────────────────────────────────────────────────────────────────────────────
// Sidebar HTML injection
// ─────────────────────────────────────────────────────────────────────────────

(function injectNav() {
  const currentPage = window.location.pathname.split('/').pop() || 'dashboard.html';
  const user        = JSON.parse(localStorage.getItem('trustops_user_data') || '{}');
  const fullName    = user.full_name || 'Admin User';
  const role        = user.role      || 'analyst';
  const initials    = fullName.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2);

  const active = (page) => currentPage === page ? 'active' : '';

  // Determine which module link should be highlighted
  const params = new URLSearchParams(window.location.search);
  const activeModule = params.get('module') || '';

  function moduleActive(mod) {
    return (currentPage === 'requests.html' && activeModule === mod) ? 'active' : '';
  }

  const MODULE_NAV = [
    { label: 'Privacy Rights',     mod: 'Privacy Rights',    dot: '#4338CA', icon: '🔒' },
    { label: 'Vendor Risk',        mod: 'Vendor Risk Review', dot: '#7C3AED', icon: '🔍' },
    { label: 'Policy Exceptions',  mod: 'Policy Exception',  dot: '#C2410C', icon: '📋' },
    { label: 'Security Incidents', mod: 'Security Incident', dot: '#B91C1C', icon: '🛡️' },
    { label: 'AI Governance',      mod: 'AI Governance',     dot: '#0F766E', icon: '🤖' },
    { label: 'Compliance Cases',   mod: 'Compliance Case',   dot: '#475569', icon: '⚖️' },
  ];

  const moduleLinks = MODULE_NAV.map(m => `
    <a href="requests.html?module=${encodeURIComponent(m.mod)}"
       class="nav-module-link ${moduleActive(m.mod)}"
       title="${m.label}">
      <span class="nav-module-dot" style="background:${m.dot};"></span>
      ${m.label}
    </a>
  `).join('');

  const sidebarHTML = `
    <nav class="sidebar" id="sidebar" aria-label="Main navigation">

      <!-- Brand -->
      <div class="sidebar-brand">
        <div class="brand-shield">🛡️</div>
        <div class="brand-text">
          <span class="brand-name">TrustOps</span>
          <span class="brand-sub">Console</span>
        </div>
      </div>

      <!-- Primary nav -->
      <div class="nav-section">
        <div class="nav-section-label">Workspace</div>

        <a href="dashboard.html" class="nav-link ${active('dashboard.html')}">
          <span class="nav-icon">📊</span>Dashboard
        </a>

        <a href="requests.html" class="nav-link ${active('requests.html') && !activeModule ? 'active' : ''}">
          <span class="nav-icon">📋</span>All Cases
        </a>

        <a href="add-request.html" class="nav-link ${active('add-request.html')}">
          <span class="nav-icon">➕</span>New Case
        </a>

        <a href="audit.html" class="nav-link ${active('audit.html')}">
          <span class="nav-icon">📜</span>Audit Log
        </a>
      </div>

      <!-- Module quick-filters -->
      <div class="nav-section">
        <div class="nav-section-label">Modules</div>
        ${moduleLinks}
      </div>

      <!-- User panel + logout -->
      <div class="sidebar-footer">
        <div class="user-info">
          <div class="user-avatar">${initials || '👤'}</div>
          <div class="user-details">
            <div class="user-name">${fullName}</div>
            <div class="user-role">${role}</div>
          </div>
        </div>
        <button id="logout-btn" class="logout-btn" aria-label="Logout">
          🚪 Sign Out
        </button>
      </div>
    </nav>

    <!-- Mobile overlay (tapping this closes the sidebar) -->
    <div class="sidebar-overlay" id="sidebar-overlay"></div>
  `;

  document.body.insertAdjacentHTML('afterbegin', sidebarHTML);

  // ── Logout ────────────────────────────────────────────────────────────────
  document.getElementById('logout-btn').addEventListener('click', () => {
    localStorage.removeItem('trustops_token');
    localStorage.removeItem('trustops_user');
    localStorage.removeItem('trustops_user_data');
    window.location.replace('login.html');
  });

  // ── Mobile hamburger ──────────────────────────────────────────────────────
  const hamburger = document.getElementById('hamburger-btn');
  const sidebar   = document.getElementById('sidebar');
  const overlay   = document.getElementById('sidebar-overlay');

  function openSidebar() {
    sidebar.classList.add('open');
    overlay.classList.add('visible');
    document.body.style.overflow = 'hidden';
  }

  function closeSidebar() {
    sidebar.classList.remove('open');
    overlay.classList.remove('visible');
    document.body.style.overflow = '';
  }

  hamburger?.addEventListener('click', () => {
    sidebar.classList.contains('open') ? closeSidebar() : openSidebar();
  });

  overlay?.addEventListener('click', closeSidebar);

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeSidebar();
  });
})();

// ─────────────────────────────────────────────────────────────────────────────
// SHARED UI UTILITY FUNCTIONS
// ─────────────────────────────────────────────────────────────────────────────

/**
 * formatDate – formats an ISO date string to a human-readable format.
 */
function formatDate(dateStr, short = false) {
  if (!dateStr) return '—';
  const d = new Date(dateStr + 'T00:00:00');
  if (isNaN(d)) return dateStr;
  const opts = short
    ? { month: 'short', day: 'numeric', year: 'numeric' }
    : { month: 'long',  day: 'numeric', year: 'numeric' };
  return d.toLocaleDateString('en-US', opts);
}

/**
 * formatDateTime – formats a full ISO datetime string.
 */
function formatDateTime(dtStr) {
  if (!dtStr) return '—';
  const d = new Date(dtStr.replace(' ', 'T'));
  if (isNaN(d)) return dtStr;
  return d.toLocaleString('en-US', {
    month: 'short', day: 'numeric', year: 'numeric',
    hour: '2-digit', minute: '2-digit'
  });
}

/**
 * calcSLA – returns days remaining (positive) or days overdue (negative).
 */
function calcSLA(dueDateStr, status) {
  if (!dueDateStr) return { days: 0, label: '—', cssClass: '' };

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const due  = new Date(dueDateStr + 'T00:00:00');
  const days = Math.ceil((due - today) / (1000 * 60 * 60 * 24));

  if (status === 'Completed') {
    return { days, label: 'Completed', cssClass: 'sla-ok' };
  }
  if (days < 0)  return { days, label: `${Math.abs(days)}d overdue`, cssClass: 'sla-overdue' };
  if (days === 0) return { days, label: 'Due today!',                 cssClass: 'sla-danger' };
  if (days <= 3)  return { days, label: `${days}d left`,              cssClass: 'sla-danger' };
  if (days <= 7)  return { days, label: `${days}d left`,              cssClass: 'sla-warn' };
  return           { days, label: `${days}d left`,                    cssClass: 'sla-ok' };
}

/**
 * getStatusBadge – returns HTML for a colour-coded status badge.
 */
function getStatusBadge(status) {
  const map = {
    'Pending':     'badge-pending',
    'In Progress': 'badge-in-progress',
    'Completed':   'badge-completed',
    'Overdue':     'badge-overdue'
  };
  return `<span class="badge ${map[status] || 'badge-pending'}">${status}</span>`;
}

/**
 * getRegionBadge – returns HTML for a regulation / framework badge.
 * Phase 2: expanded beyond GDPR/CCPA/DPDPA to cover all supported frameworks.
 */
function getRegionBadge(region) {
  const map = {
    // Privacy regulations
    'GDPR':        'badge-gdpr',
    'CCPA':        'badge-ccpa',
    'DPDPA':       'badge-dpdpa',
    // Security / risk frameworks
    'SOC 2':       'badge-soc2',
    'ISO 27001':   'badge-iso27001',
    'NIST':        'badge-nist',
    'ISO 31000':   'badge-iso31000',
    // AI / emerging
    'EU AI Act':   'badge-eu-ai',
    'NIST AI RMF': 'badge-nistai',
    // Generic
    'Internal':    'badge-internal',
  };
  const cls = map[region] || 'badge-internal';
  return `<span class="badge ${cls}">${region}</span>`;
}

/**
 * getModuleBadge – returns a small coloured badge for the module type.
 * Phase 2 addition.
 */
function getModuleBadge(moduleType) {
  const map = {
    'Privacy Rights':    { cls: 'badge-module-privacy',    icon: '🔒' },
    'Vendor Risk Review':{ cls: 'badge-module-vendor',     icon: '🔍' },
    'Policy Exception':  { cls: 'badge-module-policy',     icon: '📋' },
    'Security Incident': { cls: 'badge-module-security',   icon: '🛡️' },
    'AI Governance':     { cls: 'badge-module-ai',         icon: '🤖' },
    'Compliance Case':   { cls: 'badge-module-compliance', icon: '⚖️' },
  };
  const { cls, icon } = map[moduleType] || { cls: 'badge-module-compliance', icon: '📁' };
  return `<span class="badge module-badge ${cls}">${icon} ${moduleType}</span>`;
}

/**
 * getPriorityHtml – returns styled priority text.
 */
function getPriorityHtml(priority) {
  const map = { 'High': 'priority-high', 'Medium': 'priority-medium', 'Low': 'priority-low' };
  return `<span class="${map[priority] || ''}">${priority === 'High' ? '▲' : priority === 'Low' ? '▽' : '—'} ${priority}</span>`;
}

/**
 * escHtml – basic HTML escaping to prevent XSS when rendering user data.
 */
function escHtml(str) {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * showToast – displays a temporary notification banner.
 */
function showToast(msg, type = 'success') {
  document.querySelectorAll('.toast').forEach(t => t.remove());

  const icons  = { success: '✅', error: '❌', info: 'ℹ️' };
  const colors = {
    success: 'background:#059669;',
    error:   'background:#DC2626;',
    info:    'background:#0052A3;'
  };

  const toast = document.createElement('div');
  toast.className = 'toast';
  toast.style.cssText = `
    position:fixed; bottom:24px; right:24px; z-index:9999;
    padding:12px 18px; border-radius:8px; color:#fff;
    font-family:'IBM Plex Sans',sans-serif; font-size:13.5px; font-weight:500;
    display:flex; align-items:center; gap:8px;
    box-shadow:0 8px 24px rgba(0,0,0,0.18);
    animation: slideUp 0.3s ease;
    max-width:340px; ${colors[type]}
  `;
  toast.innerHTML = `<span>${icons[type]}</span><span>${escHtml(msg)}</span>`;

  const style = document.createElement('style');
  style.textContent = `@keyframes slideUp { from{opacity:0;transform:translateY(16px)} to{opacity:1;transform:none} }`;
  document.head.appendChild(style);

  document.body.appendChild(toast);
  setTimeout(() => toast.remove(), 3500);
}

// ─────────────────────────────────────────────────────────────────────────────
// Case ID generation
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Module-to-ID-prefix mapping.
 * Each module uses a distinct prefix so cases are identifiable at a glance.
 */
const MODULE_ID_PREFIX = {
  'Privacy Rights':    'DSAR',
  'Vendor Risk Review':'VRR',
  'Policy Exception':  'PEX',
  'Security Incident': 'SEC',
  'AI Governance':     'AIG',
  'Compliance Case':   'COMP',
};

/**
 * generateCaseId – creates a new case ID in the format PREFIX-YYYY-NNN.
 * Accepts an optional moduleType to determine the prefix.
 * Falls back to 'DSAR' for backward compatibility.
 *
 * @param {string} [moduleType] – e.g. 'Privacy Rights' or 'Vendor Risk Review'
 * @returns {Promise<string>}   – e.g. 'DSAR-2026-013' or 'VRR-2026-003'
 */
async function generateCaseId(moduleType = 'Privacy Rights') {
  try {
    const cases  = await api.getRequests({});
    const year   = new Date().getFullYear();
    const prefix = MODULE_ID_PREFIX[moduleType] || 'CASE';
    const yearPrefix = `${prefix}-${year}-`;

    const existing = cases
      .filter(r => r.request_id.startsWith(yearPrefix))
      .map(r => parseInt(r.request_id.replace(yearPrefix, '')) || 0);

    const next = existing.length ? Math.max(...existing) + 1 : 1;
    return `${yearPrefix}${String(next).padStart(3, '0')}`;
  } catch {
    const prefix = MODULE_ID_PREFIX[moduleType] || 'CASE';
    return `${prefix}-${new Date().getFullYear()}-${Date.now().toString().slice(-4)}`;
  }
}

/**
 * generateRequestId – alias kept for backward compatibility.
 * @deprecated Use generateCaseId() instead.
 */
async function generateRequestId() {
  return generateCaseId('Privacy Rights');
}
