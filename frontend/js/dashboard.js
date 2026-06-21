/**
 * frontend/js/dashboard.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Fetches aggregated data from GET /api/dashboard and renders:
 *   1. Overdue / upcoming SLA alert banners
 *   2. Headline stat cards
 *   3. Module breakdown grid  (Phase 2 – shows byModule from API)
 *   4. Bar charts for case type and framework breakdowns
 *   5. Recent cases mini-table  (Phase 2 – includes module badge)
 *   6. Overdue cases detail panel
 */

document.getElementById('current-date').textContent =
  new Date().toLocaleDateString('en-US', { weekday:'long', year:'numeric', month:'long', day:'numeric' });

// ─────────────────────────────────────────────────────────────────────────────
// Main data load
// ─────────────────────────────────────────────────────────────────────────────

async function loadDashboard() {
  try {
    const data = await api.getDashboard();
    renderAlerts(data);
    renderStatCards(data.stats);
    renderModuleBreakdown(data.byModule);   // Phase 2
    renderTypeChart(data.byType, data.stats.total);
    renderRegionChart(data.byRegion, data.stats.total);
    renderRecentTable(data.recentRequests);
    renderOverduePanel(data.overdueRequests);
  } catch (err) {
    console.error('Dashboard load error:', err);
    document.getElementById('stats-grid').innerHTML = `
      <div class="alert alert-overdue" style="grid-column:1/-1;">
        <span class="alert-icon">❌</span>
        <div><strong>Failed to load dashboard data.</strong> ${escHtml(err.message)}</div>
      </div>
    `;
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Alert banners
// ─────────────────────────────────────────────────────────────────────────────

function renderAlerts({ overdueRequests, upcomingRequests }) {
  const overdueAlert  = document.getElementById('overdue-alert');
  const overdueText   = document.getElementById('overdue-alert-text');
  const upcomingAlert = document.getElementById('upcoming-alert');
  const upcomingText  = document.getElementById('upcoming-alert-text');

  if (overdueRequests?.length) {
    const n = overdueRequests.length;
    overdueText.textContent =
      `🚨 ${n} case${n > 1 ? 's are' : ' is'} past their SLA deadline and require${n > 1 ? '' : 's'} immediate attention.`;
    overdueAlert.style.display = 'flex';
  }

  if (upcomingRequests?.length) {
    const n = upcomingRequests.length;
    upcomingText.textContent =
      `⏰ ${n} case${n > 1 ? 's are' : ' is'} due within the next 7 days.`;
    upcomingAlert.style.display = 'flex';
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Headline stat cards
// ─────────────────────────────────────────────────────────────────────────────

function renderStatCards({ total, pending, inProgress, completed, overdue }) {
  const cards = [
    { label: 'Total Cases',  value: total,      icon: '📋', iconClass: 'blue',   meta: 'All cases across all modules' },
    { label: 'Pending',      value: pending,    icon: '🕐', iconClass: 'yellow', meta: 'Awaiting action' },
    { label: 'In Progress',  value: inProgress, icon: '⚙️', iconClass: 'orange', meta: 'Currently being processed' },
    { label: 'Completed',    value: completed,  icon: '✅', iconClass: 'green',  meta: 'Successfully resolved' },
  ];

  if (overdue > 0) {
    cards[3] = { label: 'Overdue', value: overdue, icon: '🚨', iconClass: 'red', meta: 'Past SLA deadline' };
  }

  document.getElementById('stats-grid').innerHTML = cards.map(c => `
    <div class="stat-card">
      <div class="stat-header">
        <span class="stat-label">${escHtml(c.label)}</span>
        <div class="stat-icon ${c.iconClass}">${c.icon}</div>
      </div>
      <div class="stat-value">${c.value}</div>
      <div class="stat-meta">${escHtml(c.meta)}</div>
    </div>
  `).join('');
}

// ─────────────────────────────────────────────────────────────────────────────
// Module breakdown grid (Phase 2)
// ─────────────────────────────────────────────────────────────────────────────

const MODULE_META = {
  'Privacy Rights':    { icon: '🔒', color: '#4338CA', href: 'requests.html?module=Privacy+Rights' },
  'Vendor Risk Review':{ icon: '🔍', color: '#7C3AED', href: 'requests.html?module=Vendor+Risk+Review' },
  'Policy Exception':  { icon: '📋', color: '#C2410C', href: 'requests.html?module=Policy+Exception' },
  'Security Incident': { icon: '🛡️', color: '#B91C1C', href: 'requests.html?module=Security+Incident' },
  'AI Governance':     { icon: '🤖', color: '#0F766E', href: 'requests.html?module=AI+Governance' },
  'Compliance Case':   { icon: '⚖️', color: '#475569', href: 'requests.html?module=Compliance+Case' },
};

function renderModuleBreakdown(byModule) {
  const el = document.getElementById('module-breakdown');
  if (!byModule?.length) {
    el.innerHTML = '<div style="color:var(--gray-400);font-size:13px;">No module data yet.</div>';
    return;
  }

  el.innerHTML = byModule.map(item => {
    const meta = MODULE_META[item.module_type] || { icon: '📁', color: '#475569', href: 'requests.html' };
    return `
      <a href="${meta.href}" class="module-breakdown-item" style="text-decoration:none; cursor:pointer;"
         title="View ${escHtml(item.module_type)} cases">
        <div style="display:flex; align-items:center; gap:6px; margin-bottom:4px;">
          <span style="font-size:16px;">${meta.icon}</span>
          <span style="width:8px;height:8px;border-radius:50%;background:${meta.color};flex-shrink:0;"></span>
        </div>
        <div class="module-breakdown-count">${item.count}</div>
        <div class="module-breakdown-label">${escHtml(item.module_type)}</div>
      </a>
    `;
  }).join('');
}

// ─────────────────────────────────────────────────────────────────────────────
// Bar chart: case types
// ─────────────────────────────────────────────────────────────────────────────

// Privacy subtypes keep their existing colours; module subtypes get module colour
const TYPE_FILL = {
  // Privacy Rights
  'Access Request':     'fill-access',
  'Deletion Request':   'fill-deletion',
  'Correction Request': 'fill-correction',
  'Consent Withdrawal': 'fill-consent',
  'Data Portability':   'fill-portability',
  // Vendor Risk
  'Annual Vendor Assessment': 'fill-vendor',
  'New Vendor Assessment':    'fill-vendor',
  'Critical Incident Review': 'fill-vendor',
  'Vendor Offboarding':       'fill-vendor',
  // Policy Exception
  'Data Retention Exception':           'fill-policy',
  'Security Control Exception':         'fill-policy',
  'Access Control Exception':           'fill-policy',
  'Third-Party Data Sharing Exception': 'fill-policy',
  // Security Incident
  'Phishing Investigation': 'fill-security',
  'Unauthorized Access':    'fill-security',
  'Data Breach Response':   'fill-security',
  'Insider Threat Review':  'fill-security',
  // AI Governance
  'Model Deployment Approval': 'fill-ai',
  'Bias Audit':                'fill-ai',
  'Model Performance Review':  'fill-ai',
  'AI System Decommission':    'fill-ai',
  // Compliance
  'Regulatory Inquiry':        'fill-compliance',
  'Internal Audit Finding':    'fill-compliance',
  'Control Gap Remediation':   'fill-compliance',
};

function renderTypeChart(byType, total) {
  const el = document.getElementById('type-chart');
  if (!byType?.length) {
    el.innerHTML = '<div class="empty-state"><div class="empty-title">No data yet</div></div>';
    return;
  }

  const max = byType[0].count;
  el.innerHTML = byType.map(item => {
    const pct   = total > 0 ? Math.round((item.count / total) * 100) : 0;
    const width = max  > 0 ? (item.count / max) * 100 : 0;
    const cls   = TYPE_FILL[item.request_type] || 'fill-compliance';

    return `
      <div class="chart-bar-item">
        <span class="chart-bar-label" title="${escHtml(item.request_type)}">${escHtml(item.request_type)}</span>
        <div class="chart-bar-track">
          <div class="chart-bar-fill ${cls}" style="width:${width}%"></div>
        </div>
        <span class="chart-bar-count">${item.count}</span>
        <span style="font-size:11px;color:var(--gray-400);min-width:30px;">${pct}%</span>
      </div>
    `;
  }).join('');
}

// ─────────────────────────────────────────────────────────────────────────────
// Bar chart: framework / regulation breakdown (Phase 2 – expanded)
// ─────────────────────────────────────────────────────────────────────────────

const REGION_FILL = {
  // Privacy
  'GDPR':  'fill-gdpr',  'CCPA': 'fill-ccpa',  'DPDPA': 'fill-dpdpa',
  // Security / risk
  'SOC 2': 'fill-soc2',  'ISO 27001': 'fill-iso27001', 'NIST': 'fill-nist',
  'ISO 31000': 'fill-iso27001',
  // AI
  'EU AI Act': 'fill-euai', 'NIST AI RMF': 'fill-euai',
  // Generic
  'Internal': 'fill-internal',
};

const REGION_DESC = {
  // Privacy regulations
  'GDPR':   'EU General Data Protection Regulation – 30-day SLA',
  'CCPA':   'California Consumer Privacy Act – 45-day SLA',
  'DPDPA':  'India Digital Personal Data Protection Act – 30-day SLA',
  // Risk / security
  'SOC 2':     'Trust Services Criteria (AICPA)',
  'ISO 27001': 'Information Security Management Standard',
  'NIST':      'NIST Cybersecurity Framework',
  'ISO 31000': 'Risk Management Standard',
  // AI
  'EU AI Act':   'EU Artificial Intelligence Act risk classification',
  'NIST AI RMF': 'NIST AI Risk Management Framework',
  // Generic
  'Internal': 'Internal policy or procedure',
};

function renderRegionChart(byRegion, total) {
  const el = document.getElementById('region-chart');
  if (!byRegion?.length) {
    el.innerHTML = '<div class="empty-state"><div class="empty-title">No data yet</div></div>';
    return;
  }

  const max = Math.max(...byRegion.map(r => r.count));

  el.innerHTML = byRegion.map(item => {
    const pct   = total > 0 ? Math.round((item.count / total) * 100) : 0;
    const width = max  > 0 ? (item.count / max) * 100 : 0;
    const cls   = REGION_FILL[item.region]  || 'fill-internal';
    const desc  = REGION_DESC[item.region]  || '';

    return `
      <div class="chart-bar-item" style="align-items:flex-start; flex-direction:column; gap:4px;
        padding-bottom:12px; border-bottom:1px solid var(--gray-100);">
        <div style="display:flex; width:100%; align-items:center; gap:10px;">
          ${getRegionBadge(item.region)}
          <div class="chart-bar-track" style="flex:1;">
            <div class="chart-bar-fill ${cls}" style="width:${width}%"></div>
          </div>
          <span class="chart-bar-count">${item.count}</span>
          <span style="font-size:11px;color:var(--gray-400);min-width:30px;">${pct}%</span>
        </div>
        ${desc ? `<span style="font-size:11px; color:var(--gray-400); padding-left:4px;">${desc}</span>` : ''}
      </div>
    `;
  }).join('');
}

// ─────────────────────────────────────────────────────────────────────────────
// Recent cases mini-table (Phase 2 – shows module badge)
// ─────────────────────────────────────────────────────────────────────────────

function renderRecentTable(requests) {
  const tbody = document.getElementById('recent-tbody');

  if (!requests?.length) {
    tbody.innerHTML = `<tr><td colspan="5" style="text-align:center;color:var(--gray-400);padding:24px;">No cases found</td></tr>`;
    return;
  }

  tbody.innerHTML = requests.map(r => {
    const sla = calcSLA(r.due_date, r.status);
    return `
      <tr class="${r.status === 'Overdue' ? 'row-overdue' : ''}">
        <td class="request-id-cell">
          <a href="request-detail.html?id=${encodeURIComponent(r.request_id)}">${escHtml(r.request_id)}</a>
        </td>
        <td><span style="font-weight:500;">${escHtml(r.user_name)}</span></td>
        <td>${getModuleBadge(r.module_type || 'Privacy Rights')}</td>
        <td>${getStatusBadge(r.status)}</td>
        <td class="sla-cell">
          <span class="${sla.cssClass}">${escHtml(sla.label)}</span>
        </td>
      </tr>
    `;
  }).join('');
}

// ─────────────────────────────────────────────────────────────────────────────
// Overdue cases panel
// ─────────────────────────────────────────────────────────────────────────────

function renderOverduePanel(requests) {
  const panel = document.getElementById('overdue-panel');

  if (!requests?.length) {
    panel.innerHTML = `
      <div class="empty-state">
        <div class="empty-icon">✅</div>
        <div class="empty-title">No overdue cases</div>
        <div class="empty-sub">All cases are within their SLA window.</div>
      </div>
    `;
    return;
  }

  panel.innerHTML = requests.map(r => {
    const sla         = calcSLA(r.due_date, r.status);
    const daysOverdue = Math.abs(sla.days);

    return `
      <div style="border:1px solid #FECACA; border-radius:8px; padding:14px; margin-bottom:12px; background:#FFF8F8;">
        <div style="display:flex; align-items:flex-start; justify-content:space-between; gap:8px; margin-bottom:6px;">
          <div>
            <a href="request-detail.html?id=${encodeURIComponent(r.request_id)}"
               style="font-family:'IBM Plex Mono',monospace; font-size:12px; color:var(--navy-600); font-weight:500;">
              ${escHtml(r.request_id)}
            </a>
            <span style="margin-left:8px; font-size:13px; font-weight:600; color:var(--gray-800);">
              ${escHtml(r.user_name)}
            </span>
          </div>
          ${getRegionBadge(r.region)}
        </div>
        <div style="margin-bottom:6px;">
          ${getModuleBadge(r.module_type || 'Privacy Rights')}
        </div>
        <div style="font-size:12.5px; color:var(--gray-600); margin-bottom:6px;">
          ${escHtml(r.request_type)}
          ${r.assigned_to ? `· Assigned: <strong>${escHtml(r.assigned_to)}</strong>` : ''}
        </div>
        <div style="display:flex; align-items:center; justify-content:space-between;">
          <span class="sla-overdue" style="font-size:12px; font-weight:700;">
            🚨 ${daysOverdue} day${daysOverdue !== 1 ? 's' : ''} overdue
          </span>
          <a href="request-detail.html?id=${encodeURIComponent(r.request_id)}"
             class="btn btn-secondary btn-sm" style="font-size:11px;">
            View →
          </a>
        </div>
      </div>
    `;
  }).join('');
}

// ─────────────────────────────────────────────────────────────────────────────
// Initialise
// ─────────────────────────────────────────────────────────────────────────────

loadDashboard();
