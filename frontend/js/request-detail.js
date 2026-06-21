/**
 * frontend/js/request-detail.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Powers the Case Detail page. Responsibilities:
 *   1. Read ?id= from URL, load case + audit log in parallel
 *   2. Render full case details in VIEW mode (module-aware)
 *   3. Toggle into EDIT mode — all fields become editable inline
 *   4. Save edits via PUT /api/requests/:id (includes module_type)
 *   5. Quick status update (Mark Complete)
 *   6. Render chronological audit timeline
 *   7. Delete with confirmation
 *
 * Phase 2: module_type shown as badge, field labels adapt per module,
 *   edit form expands type/region options to match current module.
 */

// ─────────────────────────────────────────────────────────────────────────────
// Module-aware config (mirrors add-request.js MODULE_CONFIG)
// ─────────────────────────────────────────────────────────────────────────────

const SUBJECT_LABELS = {
  'Privacy Rights':    'Data Subject',
  'Vendor Risk Review':'Vendor / Third Party',
  'Policy Exception':  'Requestor / Team',
  'Security Incident': 'Affected Party',
  'AI Governance':     'System / Model',
  'Compliance Case':   'Case Subject',
};

const MODULE_TYPES_FOR_EDIT = {
  'Privacy Rights':    ['Access Request','Deletion Request','Correction Request','Consent Withdrawal','Data Portability'],
  'Vendor Risk Review':['Annual Vendor Assessment','New Vendor Assessment','Critical Incident Review','Vendor Offboarding'],
  'Policy Exception':  ['Data Retention Exception','Security Control Exception','Access Control Exception','Third-Party Data Sharing Exception'],
  'Security Incident': ['Phishing Investigation','Unauthorized Access','Data Breach Response','Insider Threat Review'],
  'AI Governance':     ['Model Deployment Approval','Bias Audit','Model Performance Review','AI System Decommission'],
  'Compliance Case':   ['Regulatory Inquiry','Internal Audit Finding','Control Gap Remediation'],
};

const MODULE_FRAMEWORKS_FOR_EDIT = {
  'Privacy Rights':    ['GDPR','CCPA','DPDPA'],
  'Vendor Risk Review':['SOC 2','ISO 27001','NIST','Internal'],
  'Policy Exception':  ['GDPR','Internal','ISO 27001','SOC 2'],
  'Security Incident': ['NIST','ISO 27001','Internal','GDPR'],
  'AI Governance':     ['EU AI Act','NIST AI RMF','Internal','ISO 31000'],
  'Compliance Case':   ['Internal','ISO 27001','SOC 2','GDPR','NIST'],
};

// All valid types + regions (fallback so we never lose existing data)
const ALL_TYPES = [
  'Access Request','Deletion Request','Correction Request','Consent Withdrawal','Data Portability',
  'Annual Vendor Assessment','New Vendor Assessment','Critical Incident Review','Vendor Offboarding',
  'Data Retention Exception','Security Control Exception','Access Control Exception','Third-Party Data Sharing Exception',
  'Phishing Investigation','Unauthorized Access','Data Breach Response','Insider Threat Review',
  'Model Deployment Approval','Bias Audit','Model Performance Review','AI System Decommission',
  'Regulatory Inquiry','Internal Audit Finding','Control Gap Remediation',
];

const ALL_FRAMEWORKS = ['GDPR','CCPA','DPDPA','SOC 2','ISO 27001','NIST','ISO 31000','EU AI Act','NIST AI RMF','Internal'];

function getSubjectLabel(moduleType) {
  return SUBJECT_LABELS[moduleType] || 'Subject / Entity';
}

// ─────────────────────────────────────────────────────────────────────────────
// Read case ID from URL
// ─────────────────────────────────────────────────────────────────────────────

const requestId = new URLSearchParams(window.location.search).get('id');

if (!requestId) {
  document.getElementById('page-body').innerHTML = `
    <div class="alert alert-overdue">
      <span class="alert-icon">❌</span>
      <div>No case ID provided in the URL. <a href="requests.html">← Back to all cases.</a></div>
    </div>
  `;
}

let currentRequest = null;

// ─────────────────────────────────────────────────────────────────────────────
// Load data
// ─────────────────────────────────────────────────────────────────────────────

async function loadRequestDetail() {
  if (!requestId) return;

  try {
    const [request, auditLogs] = await Promise.all([
      api.getRequest(requestId),
      api.getAuditFor(requestId)
    ]);

    currentRequest = request;
    renderPage(request, auditLogs);
  } catch (err) {
    document.getElementById('page-body').innerHTML = `
      <div class="alert alert-overdue">
        <span class="alert-icon">❌</span>
        <div>Failed to load case: ${escHtml(err.message)}
          <br><a href="requests.html" style="color:inherit;">← Return to all cases</a>
        </div>
      </div>
    `;
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Render full page
// ─────────────────────────────────────────────────────────────────────────────

function renderPage(r, auditLogs) {
  const moduleType  = r.module_type || 'Privacy Rights';
  const sla         = calcSLA(r.due_date, r.status);
  const isCompleted = r.status === 'Completed';
  const isOverdue   = r.status === 'Overdue';
  const subjectLabel = getSubjectLabel(moduleType);

  // Title and document.title
  document.getElementById('page-title').textContent = r.request_id;
  document.title = `${r.request_id} – TrustOps Console`;

  // Header action buttons
  document.getElementById('header-actions').innerHTML = `
    <button class="btn btn-secondary btn-sm edit-toggle-btn" id="edit-toggle-btn">✏️ Edit</button>
    <button class="btn btn-primary   btn-sm save-btn"        id="save-btn">💾 Save Changes</button>
    <button class="btn btn-secondary btn-sm cancel-btn"      id="cancel-btn">✕ Cancel</button>
    <button class="btn btn-secondary btn-sm" id="quick-status-btn"
      style="margin-left:8px;"
      ${isCompleted ? 'disabled title="Already completed"' : ''}>
      ${isCompleted ? '✅ Completed' : isOverdue ? '⚠️ Mark Complete' : '✓ Mark Complete'}
    </button>
  `;

  // Build types + frameworks for edit form (use module-specific lists, fallback to all)
  const editTypes     = MODULE_TYPES_FOR_EDIT[moduleType]     || ALL_TYPES;
  const editFrameworks = MODULE_FRAMEWORKS_FOR_EDIT[moduleType] || ALL_FRAMEWORKS;

  // Ensure current values are always in the options (even if the module mapping
  // doesn't include them — e.g. an old record with a type from a different module)
  const typeOptions     = editTypes.includes(r.request_type)
    ? editTypes
    : [r.request_type, ...editTypes];
  const frameworkOptions = editFrameworks.includes(r.region)
    ? editFrameworks
    : [r.region, ...editFrameworks];

  // Consent section: show in edit mode for Privacy Rights, read-only for others
  const showConsent = moduleType === 'Privacy Rights';

  document.getElementById('page-body').innerHTML = `

    ${isOverdue ? `
      <div class="alert alert-overdue">
        <span class="alert-icon">🚨</span>
        <div><strong>This case is overdue</strong> — it exceeded its SLA deadline by
          ${Math.abs(sla.days)} day${Math.abs(sla.days) !== 1 ? 's' : ''}.
          Please take immediate action.
        </div>
      </div>
    ` : ''}

    <!-- ── Status + module banner ────────────────────────────────────────── -->
    <div style="display:flex; gap:10px; align-items:center; flex-wrap:wrap; margin-bottom:20px;">
      ${getModuleBadge(moduleType)}
      ${getStatusBadge(r.status)}
      ${getRegionBadge(r.region)}
      ${getPriorityHtml(r.priority)}
      <span style="font-size:12px; color:var(--gray-400); margin-left:auto;">
        Last modified: ${formatDateTime(r.last_modified)}
      </span>
    </div>

    <!-- ── Main detail card ──────────────────────────────────────────────── -->
    <div class="card mb-24" id="detail-card">
      <div class="card-header">
        <div>
          <div class="card-title">Case Details</div>
          <div class="card-subtitle">
            ${escHtml(moduleType)} case &middot; ${escHtml(r.region)}
            &middot; Received ${formatDate(r.date_received, true)}
          </div>
        </div>
        <div style="display:flex; align-items:center; gap:10px;">
          <span class="${sla.cssClass}" style="font-size:13px; font-weight:600;">
            ⏱ ${escHtml(sla.label)}
          </span>
        </div>
      </div>
      <div class="card-body">

        <!-- VIEW MODE ──────────────────────────────────────────────────────── -->
        <div class="view-fields" id="view-fields">
          <div class="detail-grid">

            <div class="detail-field">
              <span class="detail-label">Case ID</span>
              <span class="detail-value mono">${escHtml(r.request_id)}</span>
            </div>

            <div class="detail-field">
              <span class="detail-label">Module</span>
              <span class="detail-value">${getModuleBadge(moduleType)}</span>
            </div>

            <div class="detail-field">
              <span class="detail-label">${escHtml(subjectLabel)}</span>
              <span class="detail-value">${escHtml(r.user_name)}</span>
            </div>

            <div class="detail-field">
              <span class="detail-label">Email Address</span>
              <span class="detail-value">${escHtml(r.email)}</span>
            </div>

            <div class="detail-field">
              <span class="detail-label">Case Type</span>
              <span class="detail-value">${escHtml(r.request_type)}</span>
            </div>

            <div class="detail-field">
              <span class="detail-label">Framework / Regulation</span>
              <span class="detail-value">${getRegionBadge(r.region)}</span>
            </div>

            <div class="detail-field">
              <span class="detail-label">Status</span>
              <span class="detail-value">${getStatusBadge(r.status)}</span>
            </div>

            <div class="detail-field">
              <span class="detail-label">Priority</span>
              <span class="detail-value">${getPriorityHtml(r.priority)}</span>
            </div>

            <div class="detail-field">
              <span class="detail-label">Assigned To</span>
              <span class="detail-value">${escHtml(r.assigned_to || '—')}</span>
            </div>

            <div class="detail-field">
              <span class="detail-label">Date Received</span>
              <span class="detail-value">${formatDate(r.date_received)}</span>
            </div>

            <div class="detail-field">
              <span class="detail-label">Due Date (SLA)</span>
              <span class="detail-value ${sla.cssClass}">
                ${formatDate(r.due_date)}
                <small style="margin-left:6px;">(${escHtml(sla.label)})</small>
              </span>
            </div>

            ${showConsent ? `
              <div class="detail-field" style="grid-column:1/-1; padding-left:0; border-right:none;">
                <span class="detail-label">Consent Tracking</span>
                <span class="detail-value">${escHtml(r.consent_tracked || 'Not Applicable')}</span>
              </div>
            ` : ''}

          </div>

          ${r.notes ? `
            <div class="detail-notes" style="margin-top:16px;">
              <div class="detail-label" style="margin-bottom:8px;">Case Notes</div>
              <div style="font-size:13.5px; color:var(--gray-700); line-height:1.7;
                background:var(--gray-50); padding:14px; border-radius:6px;
                border-left:3px solid var(--navy-400); white-space:pre-wrap;">
                ${escHtml(r.notes)}
              </div>
            </div>
          ` : ''}
        </div><!-- /view-fields -->

        <!-- EDIT MODE ──────────────────────────────────────────────────────── -->
        <div class="edit-fields" id="edit-fields">
          <form id="edit-form" novalidate>
            <div class="form-grid">

              <!-- Case ID: read-only -->
              <div class="form-group">
                <label class="form-label">Case ID</label>
                <input type="text" class="form-input readonly" value="${escHtml(r.request_id)}" readonly>
              </div>

              <!-- Module: read-only in edit (you can't change a case's module) -->
              <div class="form-group">
                <label class="form-label">Module</label>
                <input type="text" class="form-input readonly" value="${escHtml(moduleType)}" readonly>
                <span class="form-hint">Module type cannot be changed after case creation</span>
              </div>

              <!-- Framework/Regulation: module-specific options -->
              <div class="form-group">
                <label class="form-label" for="edit-region">
                  Framework / Regulation <span class="required">*</span>
                </label>
                <select id="edit-region" class="form-select">
                  ${frameworkOptions.map(f =>
                    `<option value="${escHtml(f)}" ${r.region === f ? 'selected' : ''}>${escHtml(f)}</option>`
                  ).join('')}
                </select>
              </div>

              <!-- Subject name: label adapts per module -->
              <div class="form-group">
                <label class="form-label" for="edit-user-name">
                  ${escHtml(subjectLabel)} <span class="required">*</span>
                </label>
                <input type="text" id="edit-user-name" class="form-input"
                  value="${escHtml(r.user_name)}" required maxlength="120">
              </div>

              <!-- Email -->
              <div class="form-group">
                <label class="form-label" for="edit-email">Email <span class="required">*</span></label>
                <input type="email" id="edit-email" class="form-input"
                  value="${escHtml(r.email)}" required maxlength="200">
              </div>

              <!-- Case type: module-specific options -->
              <div class="form-group">
                <label class="form-label" for="edit-request-type">Case Type</label>
                <select id="edit-request-type" class="form-select">
                  ${typeOptions.map(t =>
                    `<option value="${escHtml(t)}" ${r.request_type === t ? 'selected' : ''}>${escHtml(t)}</option>`
                  ).join('')}
                </select>
              </div>

              <!-- Status -->
              <div class="form-group">
                <label class="form-label" for="edit-status">Status</label>
                <select id="edit-status" class="form-select">
                  ${['Pending','In Progress','Completed','Overdue'].map(s =>
                    `<option value="${s}" ${r.status === s ? 'selected' : ''}>${s}</option>`
                  ).join('')}
                </select>
              </div>

              <!-- Priority -->
              <div class="form-group">
                <label class="form-label" for="edit-priority">Priority</label>
                <select id="edit-priority" class="form-select">
                  ${['Low','Medium','High'].map(p =>
                    `<option value="${p}" ${r.priority === p ? 'selected' : ''}>${p}</option>`
                  ).join('')}
                </select>
              </div>

              <!-- Assigned to -->
              <div class="form-group">
                <label class="form-label" for="edit-assigned-to">Assigned To</label>
                <input type="text" id="edit-assigned-to" class="form-input"
                  value="${escHtml(r.assigned_to || '')}" maxlength="100">
              </div>

              <!-- Date received -->
              <div class="form-group">
                <label class="form-label" for="edit-date-received">Date Received</label>
                <input type="date" id="edit-date-received" class="form-input"
                  value="${r.date_received || ''}">
              </div>

              <!-- Due date -->
              <div class="form-group">
                <label class="form-label" for="edit-due-date">Due Date (SLA)</label>
                <input type="date" id="edit-due-date" class="form-input"
                  value="${r.due_date || ''}">
              </div>

              <!-- Consent tracking: only relevant for Privacy Rights -->
              ${showConsent ? `
                <div class="form-group full-width">
                  <label class="form-label" for="edit-consent-tracked">Consent Tracking</label>
                  <select id="edit-consent-tracked" class="form-select">
                    ${['Not Applicable','Pending verification','Yes – consent confirmed',
                       'No – consent withdrawn','No – deletion request','No – opting out of data sale']
                      .map(c => `<option value="${escHtml(c)}" ${r.consent_tracked === c ? 'selected' : ''}>${escHtml(c)}</option>`)
                      .join('')}
                  </select>
                </div>
              ` : `<input type="hidden" id="edit-consent-tracked" value="${escHtml(r.consent_tracked || 'Not Applicable')}">`}

              <!-- Notes -->
              <div class="form-group full-width">
                <label class="form-label" for="edit-notes">Notes / Case Details</label>
                <textarea id="edit-notes" class="form-textarea"
                  style="min-height:120px;" maxlength="2000">${escHtml(r.notes || '')}</textarea>
              </div>

            </div>
          </form>
        </div><!-- /edit-fields -->

      </div><!-- /card-body -->
    </div><!-- /detail-card -->

    <!-- ── Audit Trail ───────────────────────────────────────────────────── -->
    <div class="card">
      <div class="card-header">
        <div>
          <div class="card-title">📜 Audit Trail</div>
          <div class="card-subtitle">Complete chronological history of this case</div>
        </div>
        <span style="font-size:12px; color:var(--gray-400);">
          ${auditLogs.length} event${auditLogs.length !== 1 ? 's' : ''}
        </span>
      </div>
      <div class="card-body">
        ${renderAuditTimeline(auditLogs)}
      </div>
    </div>

  `; // end page-body

  wireButtons(r, moduleType);
}

// ─────────────────────────────────────────────────────────────────────────────
// Audit timeline
// ─────────────────────────────────────────────────────────────────────────────

function renderAuditTimeline(logs) {
  if (!logs.length) {
    return `<div class="empty-state">
      <div class="empty-icon">📭</div>
      <div class="empty-title">No audit events recorded yet</div>
    </div>`;
  }

  function auditClass(action) {
    const a = action.toLowerCase();
    if (a.includes('complet'))              return 'audit-completed';
    if (a.includes('overdue') || a.includes('escalat') || a.includes('breach')) return 'audit-overdue';
    if (a.includes('system') || a.includes('automated')) return 'audit-system';
    return '';
  }

  return `<div class="audit-timeline">${
    logs.map(entry => `
      <div class="audit-entry ${auditClass(entry.action)}">
        <div class="audit-header">
          <span class="audit-action">${escHtml(entry.action)}</span>
          <span class="audit-performer">${escHtml(entry.performed_by)}</span>
          <span class="audit-time">${formatDateTime(entry.timestamp)}</span>
        </div>
        ${entry.details ? `<div class="audit-details">${escHtml(entry.details)}</div>` : ''}
      </div>
    `).join('')
  }</div>`;
}

// ─────────────────────────────────────────────────────────────────────────────
// Button wiring
// ─────────────────────────────────────────────────────────────────────────────

function wireButtons(r, moduleType) {
  document.getElementById('edit-toggle-btn')?.addEventListener('click', () => {
    document.body.classList.add('edit-mode');
  });

  document.getElementById('cancel-btn')?.addEventListener('click', () => {
    document.body.classList.remove('edit-mode');
  });

  document.getElementById('save-btn')?.addEventListener('click', async () => {
    await handleSave(moduleType);
  });

  document.getElementById('quick-status-btn')?.addEventListener('click', async () => {
    const btn = document.getElementById('quick-status-btn');
    if (btn.disabled) return;
    btn.disabled = true;
    btn.textContent = 'Updating…';

    try {
      await api.updateStatus(requestId, 'Completed');
      showToast('Case marked as Completed.', 'success');
      await loadRequestDetail();
    } catch (err) {
      showToast(`Failed to update status: ${err.message}`, 'error');
      btn.disabled = false;
      btn.textContent = '✓ Mark Complete';
    }
  });
}

// ─────────────────────────────────────────────────────────────────────────────
// Save edited case
// ─────────────────────────────────────────────────────────────────────────────

async function handleSave(moduleType) {
  const saveBtn = document.getElementById('save-btn');
  saveBtn.disabled = true;
  saveBtn.textContent = 'Saving…';

  const payload = {
    user_name:       document.getElementById('edit-user-name').value.trim(),
    email:           document.getElementById('edit-email').value.trim(),
    request_type:    document.getElementById('edit-request-type').value,
    region:          document.getElementById('edit-region').value,
    status:          document.getElementById('edit-status').value,
    priority:        document.getElementById('edit-priority').value,
    assigned_to:     document.getElementById('edit-assigned-to').value.trim(),
    notes:           document.getElementById('edit-notes').value.trim(),
    date_received:   document.getElementById('edit-date-received').value,
    due_date:        document.getElementById('edit-due-date').value,
    consent_tracked: document.getElementById('edit-consent-tracked').value,
    module_type:     moduleType,  // Pass through unchanged
  };

  if (!payload.user_name) {
    showToast(`${getSubjectLabel(moduleType)} name is required.`, 'error');
    saveBtn.disabled = false;
    saveBtn.textContent = '💾 Save Changes';
    return;
  }

  const emailRe = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!emailRe.test(payload.email)) {
    showToast('Please enter a valid email address.', 'error');
    saveBtn.disabled = false;
    saveBtn.textContent = '💾 Save Changes';
    return;
  }

  try {
    await api.updateRequest(requestId, payload);
    document.body.classList.remove('edit-mode');
    showToast('Case updated successfully.', 'success');
    await loadRequestDetail();
  } catch (err) {
    showToast(`Save failed: ${err.message}`, 'error');
  } finally {
    saveBtn.disabled = false;
    saveBtn.textContent = '💾 Save Changes';
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Initialise
// ─────────────────────────────────────────────────────────────────────────────

loadRequestDetail();
