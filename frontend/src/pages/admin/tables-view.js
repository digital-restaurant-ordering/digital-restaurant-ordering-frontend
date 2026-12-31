import { escapeHtml } from "../../utils/validators.js";

const positiveInteger = (value) => /^\d+$/.test(String(value).trim())
  && Number.isSafeInteger(Number(value))
  && Number(value) > 0;

export function validateTableForm({ tableNumber = "", capacity = "" } = {}) {
  const errors = {};
  if (!positiveInteger(tableNumber)) errors.tableNumber = "Enter a positive whole-number table number.";
  if (!positiveInteger(capacity)) errors.capacity = "Enter a positive whole-number seating capacity.";
  return errors;
}

function renderTableRows(tables, canManageTables) {
  const rows = tables.map((table) => `
    <tr>
      <td>${escapeHtml(table.tableNumber)}</td>
      <td>${escapeHtml(table.capacity)}</td>
      <td><span class="badge">${escapeHtml(table.status || "Status unavailable")}</span></td>
      <td><span class="badge">QR unavailable</span></td>
      ${canManageTables ? `<td><div class="admin-action-row">
        <button type="button" class="admin-action" data-table-edit="${escapeHtml(table.id)}" aria-label="Edit table ${escapeHtml(table.tableNumber)}" title="Edit">
          <span class="material-icons" aria-hidden="true">edit</span>
        </button>
        <button type="button" class="admin-action admin-action--delete" data-table-deactivate="${escapeHtml(table.id)}" aria-label="Deactivate table ${escapeHtml(table.tableNumber)}" title="Deactivate">
          <span class="material-icons" aria-hidden="true">block</span>
        </button>
      </div></td>` : ""}
    </tr>
  `);
  const columnCount = canManageTables ? 5 : 4;

  return `
    <div class="table-wrap">
      <table>
        <thead><tr><th>Table number</th><th>Capacity</th><th>Status</th><th>QR code</th>${canManageTables ? "<th>Actions</th>" : ""}</tr></thead>
        <tbody>${rows.join("") || `<tr class="empty"><td colspan="${columnCount}">No tables are registered for this branch.</td></tr>`}</tbody>
      </table>
    </div>
  `;
}

export function renderTablesHtml({
  status = "unavailable",
  branchName = "",
  branchId = "",
  tables = [],
  errorMessage = "",
  canManageTables = false,
} = {}) {
  let content;

  if (!branchId) {
    content = '<p class="note" role="status">Select an accessible branch to view its tables.</p>';
  } else if (status === "loading") {
    content = '<p class="text-muted" role="status">Loading tables…</p>';
  } else if (status === "error") {
    content = `
      <p class="note" role="alert">${escapeHtml(errorMessage || "Tables couldn't be loaded.")}</p>
      <button type="button" class="btn btn-outline" disabled aria-disabled="true" title="No confirmed table-list API is available">Retry unavailable</button>
    `;
  } else if (status === "empty" || status === "ready") {
    content = renderTableRows(
      tables.filter((table) => table.branchId === branchId),
      canManageTables,
    );
  } else {
    content = `
      <p class="note" role="alert">Table records and current statuses cannot be displayed because no confirmed branch-scoped table-list API is available. No mock records are shown.</p>
      <button type="button" class="btn btn-outline" disabled aria-disabled="true" title="No confirmed table-list API is available">Retry unavailable</button>
    `;
  }

  return `
    <section class="card pad">
      <div class="table-management-head">
        <div>
          <h2>Tables for ${escapeHtml(branchName || "selected branch")}</h2>
          <p class="text-muted text-sm">Selected branch: ${escapeHtml(branchName || branchId || "None")}</p>
        </div>
        ${canManageTables && branchId ? '<button type="button" class="btn btn-primary" data-table-create="true">Create table</button>' : ""}
      </div>
      ${content}
      <p class="note table-management-note" role="note">Create, edit, deactivate, table status, and QR generation remain unavailable until their backend contracts and permissions are confirmed. UI forms do not send requests.</p>
    </section>
  `;
}

export function renderTableFormHtml(table = null, branchName = "") {
  const isEditing = Boolean(table);
  return `
    <div class="table-dialog-content">
      <h2>${isEditing ? "Edit table" : "Create table"}</h2>
      <p class="text-muted text-sm">Branch: <strong>${escapeHtml(branchName)}</strong></p>
      <p class="note table-management-note" role="note">This UI-only form validates details. Saving is unavailable until a confirmed table API exists; no request will be sent.</p>
      <form id="table-management-form" novalidate>
        <label class="field" for="table-number">Table number
          <input class="input" id="table-number" name="tableNumber" type="number" min="1" step="1" value="${escapeHtml(table?.tableNumber ?? "")}" aria-describedby="table-number-error" required>
          <span class="field-error" id="table-number-error" aria-live="polite"></span>
        </label>
        <label class="field" for="table-capacity">Seating capacity
          <input class="input" id="table-capacity" name="capacity" type="number" min="1" step="1" value="${escapeHtml(table?.capacity ?? "")}" aria-describedby="table-capacity-error" required>
          <span class="field-error" id="table-capacity-error" aria-live="polite"></span>
        </label>
        <p id="table-form-status" class="text-muted text-sm" role="status" aria-live="polite"></p>
        <div class="table-dialog-actions">
          <button type="button" class="btn btn-outline" data-close>Cancel</button>
          <button type="submit" class="btn btn-primary">Validate details</button>
        </div>
      </form>
    </div>
  `;
}

export function renderDeactivateTableHtml(table, branchName = "") {
  return `
    <div class="table-dialog-content">
      <h2>Deactivate table?</h2>
      <p>Table: <strong>${escapeHtml(table.tableNumber)}</strong></p>
      <p class="text-muted text-sm">Branch: <strong>${escapeHtml(branchName)}</strong></p>
      <p class="note table-management-note" role="alert">Deactivation is unavailable until a confirmed backend contract and permission rules exist. No request has been sent.</p>
      <div class="table-dialog-actions">
        <button type="button" class="btn btn-outline" data-close>Close</button>
        <button type="button" class="btn btn-primary" disabled aria-disabled="true">Deactivate unavailable</button>
      </div>
    </div>
  `;
}
