/**
 * frontend/js/requests.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Powers the "All Cases" page. Responsibilities:
 *   1. Fetch all cases from the API
 *   2. Client-side real-time search, module filter, status filter, framework filter
 *   3. Client-side sortable column headers
 *   4. Render the table with module badges, status badges, SLA countdowns
 *   5. Mark Complete quick action (PATCH /status)
 *   6. Delete with confirmation modal
 *   7. Apply URL query params (?module=, ?status=, ?region=) for deep-linking
 *
 * Phase 2 changes:
 *   - filter-type replaced by filter-module (module-level filter)
 *   - module_type added to search haystack
 *   - Module badge column shown in table
 *   - URL ?module= param applied on load (used by module nav links)
 *   - Module filter banner shown when filtering by module
 *   - All "request/requests" copy updated to "case/cases"
 *   - colspan updated to 10 (added Module column)
 */

// ─────────────────────────────────────────────────────────────────────────────
// State
// ─────────────────────────────────────────────────────────────────────────────

let allRequests     = [];
let sortCol         = 'created_at';
let sortDir         = 'desc';
let pendingDeleteId = null;

// ─────────────────────────────────────────────────────────────────────────────
// Load data
// ─────────────────────────────────────────────────────────────────────────────

async function loadRequests() {
  try {
    allRequests = await api.getRequests({});
    applyFiltersAndRender();
  } catch (err) {
    console.error('Load cases error:', err);
    document.getElementById('requests-tbody').innerHTML = `
      <tr><td colspan="10" style="text-align:center;padding:32px;color:var(--red-600);">
        ❌ Failed to load cases: ${escHtml(err.message)}
      </td></tr>
    `;
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Filter + Search (client-side)
// ─────────────────────────────────────────────────────────────────────────────

function applyFiltersAndRender() {
  const search   = document.getElementById('search-input').value.trim().toLowerCase();
  const status   = document.getElementById('filter-status').value;
  const module_  = document.getElementById('filter-module').value;  // Phase 2
  const region   = document.getElementById('filter-region').value;
  const resetBtn = document.getElementById('reset-filters');

  const hasFilters = !!(search || status || module_ || region);
  resetBtn.style.display = hasFilters ? 'inline-flex' : 'none';

  let filtered = allRequests.filter(r => {
    if (search) {
      // Phase 2: module_type now included in full-text search
      const haystack = [
        r.request_id, r.user_name, r.email,
        r.request_type, r.region, r.status,
        r.assigned_to, r.notes,
        r.module_type   // ← Phase 2
      ].filter(Boolean).join(' ').toLowerCase();
      if (!haystack.includes(search)) return false;
    }

    if (status  && r.status      !== status)   return false;
    if (module_ && r.module_type !== module_)  return false;  // ← Phase 2
    if (region  && r.region      !== region)   return false;

    return true;
  });

  filtered = sortRequests(filtered);

  // Update count displays
  const total   = allRequests.length;
  const showing = filtered.length;
  document.getElementById('result-count').textContent = hasFilters
    ? `${showing} of ${total} case${total !== 1 ? 's' : ''}`
    : `${total} case${total !== 1 ? 's' : ''}`;
  document.getElementById('case-count-header').textContent = `(${total})`;

  renderTable(filtered);
}

// ─────────────────────────────────────────────────────────────────────────────
// Sort
// ─────────────────────────────────────────────────────────────────────────────

function sortRequests(rows) {
  return [...rows].sort((a, b) => {
    let va = a[sortCol] ?? '';
    let vb = b[sortCol] ?? '';

    if (['due_date', 'date_received', 'created_at', 'last_modified'].includes(sortCol)) {
      va = new Date(va);
      vb = new Date(vb);
    } else {
      va = String(va).toLowerCase();
      vb = String(vb).toLowerCase();
    }

    let cmp = 0;
    if (va < vb) cmp = -1;
    if (va > vb) cmp =  1;
    return sortDir === 'asc' ? cmp : -cmp;
  });
}

function updateSortIndicators() {
  document.querySelectorAll('.data-table th.sortable').forEach(th => {
    th.classList.remove('sort-asc', 'sort-desc');
    if (th.dataset.col === sortCol) {
      th.classList.add(sortDir === 'asc' ? 'sort-asc' : 'sort-desc');
    }
  });
}

// ─────────────────────────────────────────────────────────────────────────────
// Table rendering
// ─────────────────────────────────────────────────────────────────────────────

function renderTable(requests) {
  const tbody = document.getElementById('requests-tbody');

  if (!requests.length) {
    tbody.innerHTML = `
      <tr><td colspan="10">
        <div class="empty-state">
          <div class="empty-icon">🔍</div>
          <div class="empty-title">No cases match your filters</div>
          <div class="empty-sub">Try adjusting the search or filter criteria.</div>
        </div>
      </td></tr>
    `;
    return;
  }

  tbody.innerHTML = requests.map(r => {
    const sla         = calcSLA(r.due_date, r.status);
    const isOverdue   = r.status === 'Overdue';
    const isCompleted = r.status === 'Completed';
    const dueFmt      = r.due_date ? formatDate(r.due_date, true) : '—';
    const moduleType  = r.module_type || 'Privacy Rights';

    return `
      <tr class="${isOverdue ? 'row-overdue' : ''}" data-id="${escHtml(r.request_id)}">

        <!-- Case ID -->
        <td class="request-id-cell">
          <a href="request-detail.html?id=${encodeURIComponent(r.request_id)}">
            ${escHtml(r.request_id)}
          </a>
          ${isOverdue ? '<span title="Overdue" style="margin-left:4px;">🚨</span>' : ''}
        </td>

        <!-- Subject / Entity -->
        <td class="subject-cell">
          <div class="subject-name">${escHtml(r.user_name)}</div>
          <div class="subject-email">${escHtml(r.email)}</div>
        </td>

        <!-- Module badge (Phase 2 – hidden on mobile) -->
        <td class="col-hide-mobile">
          ${getModuleBadge(moduleType)}
        </td>

        <!-- Case type (hidden on mobile) -->
        <td class="col-hide-mobile" style="font-size:12.5px; color:var(--gray-600);">
          ${escHtml(r.request_type)}
        </td>

        <!-- Framework badge (hidden on mobile) -->
        <td class="col-hide-mobile">${getRegionBadge(r.region)}</td>

        <!-- Status -->
        <td>${getStatusBadge(r.status)}</td>

        <!-- Priority (hidden on mobile) -->
        <td class="col-hide-mobile">${getPriorityHtml(r.priority)}</td>

        <!-- SLA countdown -->
        <td class="sla-cell">
          <div style="font-size:12px; color:var(--gray-400); margin-bottom:2px;">${dueFmt}</div>
          <span class="${sla.cssClass}">${escHtml(sla.label)}</span>
        </td>

        <!-- Assigned to (hidden on mobile) -->
        <td class="col-hide-mobile" style="font-size:12.5px; color:var(--gray-600);">
          ${escHtml(r.assigned_to || '—')}
        </td>

        <!-- Actions -->
        <td>
          <div style="display:flex; gap:5px; flex-wrap:wrap;">
            <a href="request-detail.html?id=${encodeURIComponent(r.request_id)}"
               class="action-btn btn-view">
              ✏️ View
            </a>
            <button
              class="action-btn btn-complete"
              data-id="${escHtml(r.request_id)}"
              data-action="complete"
              ${isCompleted ? 'disabled title="Already completed"' : ''}
              ${isOverdue   ? 'title="Mark as completed (was overdue)"' : ''}
            >
              ✓ Done
            </button>
            <button
              class="action-btn btn-delete"
              data-id="${escHtml(r.request_id)}"
              data-name="${escHtml(r.user_name)}"
              data-action="delete"
            >
              🗑
            </button>
          </div>
        </td>
      </tr>
    `;
  }).join('');
}

// ─────────────────────────────────────────────────────────────────────────────
// Action handlers (event delegation)
// ─────────────────────────────────────────────────────────────────────────────

document.getElementById('requests-tbody').addEventListener('click', async (e) => {
  const btn = e.target.closest('[data-action]');
  if (!btn) return;

  const caseId = btn.dataset.id;
  const action = btn.dataset.action;

  if (action === 'complete') await handleMarkComplete(caseId, btn);
  if (action === 'delete')   openDeleteModal(caseId, btn.dataset.name);
});

async function handleMarkComplete(caseId, btn) {
  btn.disabled = true;
  btn.textContent = '…';

  try {
    await api.updateStatus(caseId, 'Completed');
    showToast(`Case ${caseId} marked as completed.`, 'success');
    await loadRequests();
  } catch (err) {
    showToast(`Failed to update status: ${err.message}`, 'error');
    btn.disabled = false;
    btn.textContent = '✓ Done';
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Delete modal
// ─────────────────────────────────────────────────────────────────────────────

function openDeleteModal(caseId, name) {
  pendingDeleteId = caseId;
  document.getElementById('delete-modal-text').textContent =
    `Delete case ${caseId} for "${name}"? This cannot be undone.`;
  document.getElementById('delete-modal').style.display = 'flex';
}

document.getElementById('delete-cancel').addEventListener('click', () => {
  document.getElementById('delete-modal').style.display = 'none';
  pendingDeleteId = null;
});

document.getElementById('delete-confirm').addEventListener('click', async () => {
  if (!pendingDeleteId) return;

  const confirmBtn = document.getElementById('delete-confirm');
  confirmBtn.disabled = true;
  confirmBtn.textContent = 'Deleting…';

  try {
    await api.deleteRequest(pendingDeleteId);
    document.getElementById('delete-modal').style.display = 'none';
    showToast(`Case ${pendingDeleteId} has been deleted.`, 'success');
    pendingDeleteId = null;
    await loadRequests();
  } catch (err) {
    showToast(`Delete failed: ${err.message}`, 'error');
  } finally {
    confirmBtn.disabled = false;
    confirmBtn.textContent = 'Delete Case';
  }
});

document.getElementById('delete-modal').addEventListener('click', (e) => {
  if (e.target === document.getElementById('delete-modal')) {
    document.getElementById('delete-modal').style.display = 'none';
    pendingDeleteId = null;
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// Sort header click handlers
// ─────────────────────────────────────────────────────────────────────────────

document.querySelectorAll('.data-table th[data-col]').forEach(th => {
  th.addEventListener('click', () => {
    const col = th.dataset.col;
    if (sortCol === col) {
      sortDir = sortDir === 'asc' ? 'desc' : 'asc';
    } else {
      sortCol = col;
      sortDir = 'asc';
    }
    updateSortIndicators();
    applyFiltersAndRender();
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Filter/search event listeners
// ─────────────────────────────────────────────────────────────────────────────

let searchDebounce;
document.getElementById('search-input').addEventListener('input', () => {
  clearTimeout(searchDebounce);
  searchDebounce = setTimeout(applyFiltersAndRender, 250);
});

// Phase 2: filter-type replaced by filter-module; filter-region relabelled
['filter-status', 'filter-module', 'filter-region'].forEach(id => {
  const el = document.getElementById(id);
  if (el) el.addEventListener('change', applyFiltersAndRender);
});

document.getElementById('reset-filters').addEventListener('click', () => {
  document.getElementById('search-input').value  = '';
  document.getElementById('filter-status').value = '';
  document.getElementById('filter-module').value = '';  // Phase 2
  document.getElementById('filter-region').value = '';
  // Clear module banner
  document.getElementById('module-filter-banner').style.display = 'none';
  // Clear URL param without reload
  history.replaceState({}, '', window.location.pathname);
  applyFiltersAndRender();
});

// ─────────────────────────────────────────────────────────────────────────────
// Apply URL query params (e.g. ?module=Vendor+Risk+Review from module nav links)
// ─────────────────────────────────────────────────────────────────────────────

(function applyUrlParams() {
  const params  = new URLSearchParams(window.location.search);
  const status  = params.get('status');
  const region  = params.get('region');
  const module_ = params.get('module');  // Phase 2

  if (status)  document.getElementById('filter-status').value = status;
  if (region)  document.getElementById('filter-region').value = region;

  if (module_) {
    const moduleEl = document.getElementById('filter-module');
    if (moduleEl) moduleEl.value = module_;

    // Show module filter banner to make it clear a module is active
    const banner = document.getElementById('module-filter-banner');
    const label  = document.getElementById('active-module-label');
    if (banner && label) {
      label.textContent = module_;
      banner.style.display = 'block';
    }
  }
})();

// ─────────────────────────────────────────────────────────────────────────────
// Initialise
// ─────────────────────────────────────────────────────────────────────────────

updateSortIndicators();
loadRequests();
