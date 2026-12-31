import { escapeHtml } from "../../utils/validators.js";

export function renderBranchesHtml({
  status = "ready",
  branches = [],
  restaurantName = "",
  errorMessage = "",
  emptyMessage = "",
  canManageBranches = false,
} = {}) {
  let content;

  if (status === "loading") {
    content = '<p class="text-muted" role="status">Loading branches…</p>';
  } else if (status === "error") {
    content = `<div><p class="note" role="alert">${escapeHtml(errorMessage || "Branches couldn't be loaded. Please try again.")}</p><button type="button" class="btn btn-outline" data-branch-retry="true">Try again</button></div>`;
  } else {
    const rows = branches.map((branch) => `
      <tr>
        <td>${escapeHtml(branch.name)}</td>
        <td>${escapeHtml(branch.address || "—")}</td>
        <td>${escapeHtml(branch.id)}</td>
        ${canManageBranches ? `<td><div class="admin-action-row">
          <button type="button" class="admin-action" data-branch-edit="${escapeHtml(branch.id)}" aria-label="Edit ${escapeHtml(branch.name)}" title="Edit">
            <span class="material-icons" aria-hidden="true">edit</span>
          </button>
          <button type="button" class="admin-action admin-action--delete" data-branch-deactivate="${escapeHtml(branch.id)}" aria-label="Deactivate ${escapeHtml(branch.name)}" title="Deactivate">
            <span class="material-icons" aria-hidden="true">block</span>
          </button>
        </div></td>` : ""}
      </tr>
    `);

    content = `
      <div class="table-wrap">
        <table>
          <thead><tr><th>Branch</th><th>Address</th><th>Branch ID</th>${canManageBranches ? "<th>Actions</th>" : ""}</tr></thead>
          <tbody>${rows.join("") || `<tr class="empty"><td colspan="${canManageBranches ? 4 : 3}">${escapeHtml(emptyMessage || "No active branches available for this restaurant.")}</td></tr>`}</tbody>
        </table>
      </div>
    `;
  }

  return `
    <section class="card pad">
      <div class="branch-management-head">
        <div>
          <h2>Branches for ${escapeHtml(restaurantName)}</h2>
          <p class="text-muted text-sm">Branch changes require confirmed backend mutation APIs.</p>
        </div>
        ${canManageBranches && status === "ready" ? `<button type="button" class="btn btn-primary" data-branch-create="true">Create branch</button>` : ""}
      </div>
      ${content}
      <p class="note branch-management-note" role="note">Create, edit, and deactivate are UI-only previews. Saving or deactivating is unavailable until the backend contracts and permissions are confirmed; no changes will be sent.</p>
    </section>
  `;
}

export function validateBranchForm({ name = "", address = "" } = {}) {
  const errors = {};
  if (!String(name).trim()) errors.name = "Enter a branch name.";
  if (!String(address).trim()) errors.address = "Enter a branch address.";
  return errors;
}

export function renderBranchFormHtml(branch = null, restaurantName = "") {
  const isEditing = Boolean(branch);
  return `
    <div class="branch-dialog-content">
      <h2>${isEditing ? "Edit branch" : "Create branch"}</h2>
      <p class="text-muted text-sm">Restaurant: <strong>${escapeHtml(restaurantName)}</strong></p>
      <p class="note branch-management-note" role="note">This form can validate details, but saving is unavailable until the backend contract is confirmed. No request will be sent.</p>
      <form id="branch-management-form" novalidate>
        <label class="field" for="branch-name">Branch name
          <input class="input" id="branch-name" name="name" type="text" value="${escapeHtml(branch?.name || "")}" autocomplete="organization" aria-describedby="branch-name-error" required>
          <span class="field-error" id="branch-name-error" aria-live="polite"></span>
        </label>
        <label class="field" for="branch-address">Address
          <input class="input" id="branch-address" name="address" type="text" value="${escapeHtml(branch?.address || "")}" autocomplete="street-address" aria-describedby="branch-address-error" required>
          <span class="field-error" id="branch-address-error" aria-live="polite"></span>
        </label>
        <p id="branch-form-status" class="text-muted text-sm" role="status" aria-live="polite"></p>
        <div class="branch-dialog-actions">
          <button type="button" class="btn btn-outline" data-close>Cancel</button>
          <button type="submit" class="btn btn-primary">Validate details</button>
        </div>
      </form>
    </div>
  `;
}

export function renderDeactivateBranchHtml(branch, restaurantName = "") {
  return `
    <div class="branch-dialog-content">
      <h2>Deactivate branch?</h2>
      <p class="text-muted text-sm">Restaurant: <strong>${escapeHtml(restaurantName)}</strong></p>
      <p>Branch: <strong>${escapeHtml(branch.name)}</strong></p>
      <p class="note branch-management-note" role="alert">Deactivation is unavailable until the backend contract and permission rules are confirmed. No request has been sent.</p>
      <div class="branch-dialog-actions">
        <button type="button" class="btn btn-outline" data-close>Close</button>
        <button type="button" class="btn btn-primary" disabled aria-disabled="true">Deactivate unavailable</button>
      </div>
    </div>
  `;
}
