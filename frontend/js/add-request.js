/**
 * frontend/js/add-request.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Powers the "New Case" form. Responsibilities:
 *   1. MODULE_CONFIG drives what options appear per module
 *   2. Module selector updates: case type, framework options, SLA, labels
 *   3. Auto-generates a Case ID with the correct module prefix
 *   4. Auto-calculates SLA due date from module SLA defaults
 *   5. Client-side validation with inline field errors
 *   6. Submits to POST /api/requests (includes module_type)
 *   7. Character counter for notes textarea
 *
 * Privacy Rights (DSAR) is the default module for backward compatibility.
 */

// ─────────────────────────────────────────────────────────────────────────────
// Module configuration
// ─────────────────────────────────────────────────────────────────────────────

const MODULE_CONFIG = {
  'Privacy Rights': {
    sectionTitle:  'Data Subject (Requestor)',
    subjectLabel:  'Full Name',
    placeholder:   'e.g. Jane Smith',
    regionLabel:   'Regulation',
    moduleHint:    'Privacy / DSAR cases under GDPR, CCPA, or DPDPA. 30–45 day SLA.',
    subtypes: [
      { value: 'Access Request',      label: 'Access Request – Right to know what data is held' },
      { value: 'Deletion Request',    label: 'Deletion Request – Right to erasure' },
      { value: 'Correction Request',  label: 'Correction Request – Right to rectification' },
      { value: 'Consent Withdrawal',  label: 'Consent Withdrawal – Withdraw processing consent' },
      { value: 'Data Portability',    label: 'Data Portability – Right to data portability' },
    ],
    frameworks: [
      { value: 'GDPR',  label: 'GDPR – EU/UK (30-day SLA)' },
      { value: 'CCPA',  label: 'CCPA – California, US (45-day SLA)' },
      { value: 'DPDPA', label: 'DPDPA – India (30-day SLA)' },
    ],
    slaByFramework: { GDPR: 30, CCPA: 45, DPDPA: 30 },
    defaultSla:    30,
    showConsent:   true,
  },

  'Vendor Risk Review': {
    sectionTitle:  'Vendor / Third Party',
    subjectLabel:  'Vendor Name',
    placeholder:   'e.g. Salesforce CRM',
    regionLabel:   'Applicable Standard',
    moduleHint:    'Security reviews for third-party vendors and suppliers. 30-day SLA.',
    subtypes: [
      { value: 'Annual Vendor Assessment', label: 'Annual Vendor Assessment – Scheduled security review' },
      { value: 'New Vendor Assessment',    label: 'New Vendor Assessment – Onboarding evaluation' },
      { value: 'Critical Incident Review', label: 'Critical Incident Review – Triggered by security incident' },
      { value: 'Vendor Offboarding',       label: 'Vendor Offboarding – Exit security review' },
    ],
    frameworks: [
      { value: 'SOC 2',     label: 'SOC 2 – Trust Service Criteria (AICPA)' },
      { value: 'ISO 27001', label: 'ISO 27001 – Information Security Management' },
      { value: 'NIST',      label: 'NIST Cybersecurity Framework' },
      { value: 'Internal',  label: 'Internal Vendor Policy' },
    ],
    slaByFramework: {},
    defaultSla:    30,
    showConsent:   false,
  },

  'Policy Exception': {
    sectionTitle:  'Requesting Team / Entity',
    subjectLabel:  'Requestor / Team Name',
    placeholder:   'e.g. Finance Team (Internal)',
    regionLabel:   'Applicable Framework',
    moduleHint:    'Policy exception requests requiring approval and documentation. 14-day SLA.',
    subtypes: [
      { value: 'Data Retention Exception',           label: 'Data Retention Exception' },
      { value: 'Security Control Exception',         label: 'Security Control Exception' },
      { value: 'Access Control Exception',           label: 'Access Control Exception' },
      { value: 'Third-Party Data Sharing Exception', label: 'Third-Party Data Sharing Exception' },
    ],
    frameworks: [
      { value: 'GDPR',      label: 'GDPR – Data retention and processing basis' },
      { value: 'Internal',  label: 'Internal Policy' },
      { value: 'ISO 27001', label: 'ISO 27001 – Security controls' },
      { value: 'SOC 2',     label: 'SOC 2 – Trust criteria' },
    ],
    slaByFramework: {},
    defaultSla:    14,
    showConsent:   false,
  },

  'Security Incident': {
    sectionTitle:  'Affected Party / Reporting Team',
    subjectLabel:  'Affected Team or System',
    placeholder:   'e.g. Engineering Team (Internal)',
    regionLabel:   'Response Framework',
    moduleHint:    'Security incidents requiring triage, investigation, and remediation. 7-day SLA.',
    subtypes: [
      { value: 'Phishing Investigation', label: 'Phishing Investigation' },
      { value: 'Unauthorized Access',    label: 'Unauthorized Access' },
      { value: 'Data Breach Response',   label: 'Data Breach Response' },
      { value: 'Insider Threat Review',  label: 'Insider Threat Review' },
    ],
    frameworks: [
      { value: 'NIST',      label: 'NIST Cybersecurity Framework – Incident Response' },
      { value: 'ISO 27001', label: 'ISO 27001 – Incident Management (A.16)' },
      { value: 'Internal',  label: 'Internal Incident Response Policy' },
      { value: 'GDPR',      label: 'GDPR – Personal Data Breach Notification (Art. 33)' },
    ],
    slaByFramework: {},
    defaultSla:    7,
    showConsent:   false,
  },

  'AI Governance': {
    sectionTitle:  'Requesting Team / AI System',
    subjectLabel:  'System / Model Name',
    placeholder:   'e.g. Customer Churn Model v3',
    regionLabel:   'Governance Framework',
    moduleHint:    'AI model and system governance reviews. 14-day SLA.',
    subtypes: [
      { value: 'Model Deployment Approval', label: 'Model Deployment Approval' },
      { value: 'Bias Audit',                label: 'Bias Audit' },
      { value: 'Model Performance Review',  label: 'Model Performance Review' },
      { value: 'AI System Decommission',    label: 'AI System Decommission' },
    ],
    frameworks: [
      { value: 'EU AI Act',   label: 'EU AI Act – Risk classification (Art. 6)' },
      { value: 'NIST AI RMF', label: 'NIST AI Risk Management Framework' },
      { value: 'Internal',    label: 'Internal AI Governance Policy' },
      { value: 'ISO 31000',   label: 'ISO 31000 – Risk Management' },
    ],
    slaByFramework: {},
    defaultSla:    14,
    showConsent:   false,
  },

  'Compliance Case': {
    sectionTitle:  'Case Subject / Entity',
    subjectLabel:  'Subject Name or Entity',
    placeholder:   'e.g. Finance Division',
    regionLabel:   'Applicable Standard',
    moduleHint:    'Compliance findings, regulatory inquiries, and audit responses. 30-day SLA.',
    subtypes: [
      { value: 'Regulatory Inquiry',       label: 'Regulatory Inquiry' },
      { value: 'Internal Audit Finding',   label: 'Internal Audit Finding' },
      { value: 'Control Gap Remediation',  label: 'Control Gap Remediation' },
    ],
    frameworks: [
      { value: 'Internal',  label: 'Internal Policy' },
      { value: 'ISO 27001', label: 'ISO 27001' },
      { value: 'SOC 2',     label: 'SOC 2' },
      { value: 'GDPR',      label: 'GDPR' },
      { value: 'NIST',      label: 'NIST' },
    ],
    slaByFramework: {},
    defaultSla:    30,
    showConsent:   false,
  },
};

// ─────────────────────────────────────────────────────────────────────────────
// Update form when module changes
// ─────────────────────────────────────────────────────────────────────────────

function updateFormForModule(moduleType) {
  const config = MODULE_CONFIG[moduleType] || MODULE_CONFIG['Privacy Rights'];

  // Update section title and subject label
  document.getElementById('subject-section-title').textContent = config.sectionTitle;
  document.getElementById('user-name-label').textContent       = config.subjectLabel;
  document.getElementById('user-name').placeholder             = config.placeholder;
  document.getElementById('region-label').textContent          = config.regionLabel;
  document.getElementById('module-hint').textContent           = config.moduleHint;

  // Update case type options
  const typeEl = document.getElementById('request-type');
  typeEl.innerHTML = '<option value="">Select type…</option>' +
    config.subtypes.map(s => `<option value="${s.value}">${s.value} – ${s.label.split('–')[1]?.trim() || s.label}</option>`
      .replace(' – undefined', '')).join('');

  // Actually let's render it properly
  typeEl.innerHTML = '<option value="">Select type…</option>' +
    config.subtypes.map(s => `<option value="${escHtml(s.value)}">${escHtml(s.label)}</option>`).join('');

  // Update framework options
  const regionEl = document.getElementById('region');
  regionEl.innerHTML = '<option value="">Select framework…</option>' +
    config.frameworks.map(f => `<option value="${escHtml(f.value)}">${escHtml(f.label)}</option>`).join('');

  // Show/hide consent section (only relevant for Privacy Rights)
  const consentSection = document.getElementById('consent-section');
  if (consentSection) {
    consentSection.style.display = config.showConsent ? '' : 'none';
    if (!config.showConsent) {
      document.getElementById('consent-tracked').value = 'Not Applicable';
    }
  }

  // Recalculate due date with new module's SLA
  recalcDueDate();
}

// ─────────────────────────────────────────────────────────────────────────────
// SLA auto-calculation (module-aware)
// ─────────────────────────────────────────────────────────────────────────────

function recalcDueDate() {
  const moduleType   = document.getElementById('module-type').value || 'Privacy Rights';
  const region       = document.getElementById('region').value;
  const dateReceived = document.getElementById('date-received').value;
  const hintEl       = document.getElementById('sla-hint');
  const config       = MODULE_CONFIG[moduleType] || MODULE_CONFIG['Privacy Rights'];

  if (!dateReceived) {
    hintEl.textContent = 'Enter date received to auto-calculate the due date';
    return;
  }

  // Determine SLA days: per-framework override first, then module default
  const slaDays = (region && config.slaByFramework[region])
    ? config.slaByFramework[region]
    : config.defaultSla;

  const received = new Date(dateReceived + 'T00:00:00');
  const due      = new Date(received);
  due.setDate(due.getDate() + slaDays);

  const dueDateStr = due.toISOString().split('T')[0];
  document.getElementById('due-date').value = dueDateStr;

  const frameworkLabel = region || moduleType;
  hintEl.textContent = `${frameworkLabel} SLA: ${slaDays} days → due by ${formatDate(dueDateStr, true)}`;
}

// ─────────────────────────────────────────────────────────────────────────────
// Initialise
// ─────────────────────────────────────────────────────────────────────────────

(async function init() {
  const today = new Date().toISOString().split('T')[0];
  document.getElementById('date-received').value = today;

  // Initialise form for default module (Privacy Rights)
  updateFormForModule('Privacy Rights');

  // Generate first case ID
  try {
    const id = await generateCaseId('Privacy Rights');
    document.getElementById('request-id').value = id;
  } catch {
    document.getElementById('request-id').value =
      `DSAR-${new Date().getFullYear()}-${Date.now().toString().slice(-4)}`;
  }

  recalcDueDate();
})();

// Module selector change handler
document.getElementById('module-type').addEventListener('change', async function () {
  const moduleType = this.value;
  updateFormForModule(moduleType);

  // Regenerate case ID with new prefix
  try {
    const id = await generateCaseId(moduleType);
    document.getElementById('request-id').value = id;
  } catch {
    const prefixes = { 'Privacy Rights':'DSAR','Vendor Risk Review':'VRR','Policy Exception':'PEX',
                       'Security Incident':'SEC','AI Governance':'AIG','Compliance Case':'COMP' };
    const prefix = prefixes[moduleType] || 'CASE';
    document.getElementById('request-id').value =
      `${prefix}-${new Date().getFullYear()}-${Date.now().toString().slice(-4)}`;
  }
});

document.getElementById('region').addEventListener('change', recalcDueDate);
document.getElementById('date-received').addEventListener('change', recalcDueDate);

// Notes character counter
document.getElementById('notes').addEventListener('input', function () {
  document.getElementById('notes-count').textContent = this.value.length;
});

// ─────────────────────────────────────────────────────────────────────────────
// Validation
// ─────────────────────────────────────────────────────────────────────────────

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function validateField(fieldId, errorId, isValid) {
  const el  = document.getElementById(fieldId);
  const err = document.getElementById(errorId);
  if (!el || !err) return isValid;

  if (isValid) {
    el.classList.remove('invalid');
    err.classList.remove('visible');
  } else {
    el.classList.add('invalid');
    err.classList.add('visible');
  }
  return isValid;
}

function validateForm() {
  const userName    = document.getElementById('user-name').value.trim();
  const email       = document.getElementById('email').value.trim();
  const requestType = document.getElementById('request-type').value;
  const region      = document.getElementById('region').value;
  const dateRec     = document.getElementById('date-received').value;
  const dueDateVal  = document.getElementById('due-date').value;

  return [
    validateField('user-name',    'user-name-error',    userName.length > 0),
    validateField('email',        'email-error',        EMAIL_RE.test(email)),
    validateField('request-type', 'request-type-error', requestType.length > 0),
    validateField('region',       'region-error',       region.length > 0),
    validateField('date-received','date-received-error', dateRec.length > 0),
    validateField('due-date',     'due-date-error',
      dueDateVal.length > 0 && new Date(dueDateVal) >= new Date(dateRec))
  ].every(Boolean);
}

['user-name', 'email', 'request-type', 'region', 'date-received', 'due-date'].forEach(id => {
  const el = document.getElementById(id);
  if (!el) return;
  ['input', 'change'].forEach(evt => {
    el.addEventListener(evt, () => {
      el.classList.remove('invalid');
      document.getElementById(`${id}-error`)?.classList.remove('visible');
    });
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Form submission
// ─────────────────────────────────────────────────────────────────────────────

document.getElementById('add-request-form').addEventListener('submit', async (e) => {
  e.preventDefault();

  document.getElementById('success-msg').style.display = 'none';
  document.getElementById('error-msg').style.display   = 'none';

  if (!validateForm()) {
    document.querySelector('.form-input.invalid, .form-select.invalid')
      ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    return;
  }

  const submitBtn = document.getElementById('submit-btn');
  submitBtn.disabled = true;
  submitBtn.textContent = 'Creating…';

  const moduleType = document.getElementById('module-type').value || 'Privacy Rights';

  const payload = {
    request_id:      document.getElementById('request-id').value.trim(),
    user_name:       document.getElementById('user-name').value.trim(),
    email:           document.getElementById('email').value.trim(),
    request_type:    document.getElementById('request-type').value,
    region:          document.getElementById('region').value,
    status:          document.getElementById('status').value,
    priority:        document.getElementById('priority').value,
    assigned_to:     document.getElementById('assigned-to').value.trim(),
    notes:           document.getElementById('notes').value.trim(),
    date_received:   document.getElementById('date-received').value,
    due_date:        document.getElementById('due-date').value,
    consent_tracked: document.getElementById('consent-tracked').value,
    module_type:     moduleType,   // ← Phase 2: required for multi-module support
  };

  try {
    const created = await api.createRequest(payload);

    document.getElementById('success-text').innerHTML =
      `Case <a href="request-detail.html?id=${encodeURIComponent(created.request_id)}"
        style="font-family:'IBM Plex Mono',monospace; color:var(--green-600); font-weight:600;">
        ${escHtml(created.request_id)}</a> created successfully.
        <a href="requests.html" style="margin-left:8px; color:var(--green-600);">View all cases →</a>`;

    const successEl = document.getElementById('success-msg');
    successEl.style.display = 'flex';
    successEl.scrollIntoView({ behavior: 'smooth', block: 'center' });

    await resetForm();

  } catch (err) {
    const errorEl = document.getElementById('error-msg');
    document.getElementById('error-text').textContent = `Failed to create case: ${err.message}`;
    errorEl.style.display = 'flex';
    errorEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
  } finally {
    submitBtn.disabled = false;
    submitBtn.textContent = '➕ Create Case';
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// Reset form
// ─────────────────────────────────────────────────────────────────────────────

async function resetForm() {
  const form = document.getElementById('add-request-form');

  form.querySelectorAll('input:not(#request-id), textarea').forEach(el => {
    el.value = el.defaultValue || '';
    el.classList.remove('invalid');
  });

  // Reset module to Privacy Rights (default)
  document.getElementById('module-type').value = 'Privacy Rights';
  document.getElementById('priority').value    = 'Medium';
  document.getElementById('status').value      = 'Pending';
  document.getElementById('consent-tracked').value = 'Not Applicable';
  document.getElementById('notes-count').textContent = '0';
  document.getElementById('date-received').value = new Date().toISOString().split('T')[0];

  document.querySelectorAll('.form-error').forEach(el => el.classList.remove('visible'));

  // Re-initialise form for default module
  updateFormForModule('Privacy Rights');

  // Regenerate case ID
  try {
    const id = await generateCaseId('Privacy Rights');
    document.getElementById('request-id').value = id;
  } catch {
    document.getElementById('request-id').value =
      `DSAR-${new Date().getFullYear()}-${Date.now().toString().slice(-4)}`;
  }

  recalcDueDate();
}

document.getElementById('reset-btn').addEventListener('click', () => {
  document.getElementById('success-msg').style.display = 'none';
  document.getElementById('error-msg').style.display   = 'none';
  resetForm();
});
