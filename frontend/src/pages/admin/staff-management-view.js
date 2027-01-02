import { validators, escapeHtml as h } from "../../utils/validators.js";

export const STAFF_ROLES = ["admin", "manager", "cashier", "server", "cook", "driver"];

export function validateStaffForm({ email = "", role = "", branchId = "", branches = [] } = {}) {
  const errors = {};
  if (validators.email(String(email)) !== "") errors.email = validators.email(String(email));
  if (!STAFF_ROLES.includes(role)) errors.role = "Choose a supported staff role.";
  if (role === "admin" && branchId) errors.branchId = "Admin access is restaurant-wide; leave branch assignment empty.";
  else if (role !== "admin" && !branches.some((branch) => String(branch.id) === String(branchId))) {
    errors.branchId = "Choose an accessible branch.";
  }
  return errors;
}

const labelRole = (role) => String(role || "").replace(/\b\w/g, (letter) => letter.toUpperCase());
const branchLabel = (member, branches) => member.branch_id === null
  ? "Restaurant-wide"
  : member.branch_name || branches.find((branch) => String(branch.id) === String(member.branch_id))?.name || "Branch unavailable";

export function renderStaffManagementHtml({ status = "loading", staffMembers = [], errorMessage = "", restaurantId = "", restaurantName = "", branchId = "", branchName = "", branches = [], canManageStaff = false, query = "" } = {}) {
  let content;
  if (status === "loading") {
    content = `<div class="staff-skeleton" role="status" aria-label="Loading staff"><span></span><span></span><span></span><span></span></div>`;
  } else if (status === "error") {
    content = `<div class="note" role="alert"><p>${h(errorMessage || "Staff could not be loaded.")}</p><button type="button" class="btn btn-outline" data-staff-retry>Retry</button></div>`;
  } else {
    const normalizedQuery = query.trim().toLowerCase();
    const rows = staffMembers.filter((member) => [member.full_name, member.email, member.role, branchLabel(member, branches)].some((value) => String(value || "").toLowerCase().includes(normalizedQuery)));
    content = rows.length ? `<div class="table-wrap"><table><thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Branch</th><th>Status</th>${canManageStaff ? "<th>Actions</th>" : ""}</tr></thead><tbody>${rows.map((member) => `<tr><td>${h(member.full_name || "Name unavailable")}</td><td>${h(member.email || "Email unavailable")}</td><td><span class="badge">${h(labelRole(member.role))}</span></td><td>${h(branchLabel(member, branches))}</td><td><span class="badge badge--${h(member.status)}">${h(member.status || "Unknown")}</span></td>${canManageStaff ? `<td><div class="admin-action-row"><button type="button" class="admin-action" data-staff-edit="${h(member.membership_id)}" aria-label="Edit ${h(member.full_name || member.email || "staff member")}" title="Edit"><span class="material-icons" aria-hidden="true">edit</span></button>${member.status === "active" ? `<button type="button" class="admin-action admin-action--delete" data-staff-deactivate="${h(member.membership_id)}" aria-label="Deactivate ${h(member.full_name || member.email || "staff member")}" title="Deactivate"><span class="material-icons" aria-hidden="true">block</span></button>` : `<button type="button" class="admin-action" data-staff-reactivate="${h(member.membership_id)}" aria-label="Reactivate ${h(member.full_name || member.email || "staff member")}" title="Reactivate"><span class="material-icons" aria-hidden="true">check_circle</span></button>`}</div></td>` : ""}</tr>`).join("")}</tbody></table></div>` : `<p class="text-muted" role="status">${normalizedQuery ? "No staff members match your search." : "No staff yet"}</p>`;
  }
  return `<section class="card pad staff-management"><div class="staff-management-head"><div><h2>Staff Management</h2><p class="text-muted text-sm">Restaurant: <strong>${h(restaurantName || restaurantId || "Not selected")}</strong> · Branch: <strong>${h(branchName || "All accessible branches")}</strong></p></div>${canManageStaff ? '<button type="button" class="btn btn-primary" data-staff-create="true">Add staff</button>' : ""}</div>${content}</section>`;
}

export function renderStaffFormHtml({ staffMember = null, branches = [], selectedBranchId = "", allowedRoles = STAFF_ROLES, errorMessage = "" } = {}) {
  const editing = Boolean(staffMember);
  const role = staffMember?.role || "";
  const selected = staffMember?.branch_id || selectedBranchId;
  const branchField = !role || role === "admin" ? "" : `<label class="field" for="staff-branch">Branch<select class="input" id="staff-branch" required><option value="">Select a branch</option>${branches.map((branch) => `<option value="${h(branch.id)}" ${String(branch.id) === String(selected) ? "selected" : ""}>${h(branch.name)}</option>`).join("")}</select><span id="staff-branch-error" class="field-error" aria-live="polite"></span></label>`;
  return `<div class="staff-management-dialog-content"><h2 id="staff-dialog-title">${editing ? "Edit staff member" : "Add staff"}</h2><form id="staff-management-form" novalidate>${editing ? `<p>${h(staffMember.full_name || staffMember.email)}</p><p class="note">Changing this role may change the person’s access.</p>` : `<p class="staff-management-note" role="note">The person must already have an account with a verified email. This does not create an account or send an invite.</p><label class="field" for="staff-email">Email<input class="input" id="staff-email" name="email" type="email" autocomplete="email" required><span id="staff-email-error" class="field-error" aria-live="polite"></span></label>`}<label class="field" for="staff-role">Role<select class="input" id="staff-role" required>${editing ? "" : '<option value="">Select a role</option>'}${allowedRoles.map((item) => `<option value="${h(item)}" ${item === role ? "selected" : ""}>${h(labelRole(item))}</option>`).join("")}</select><span id="staff-role-error" class="field-error" aria-live="polite"></span></label><div id="staff-branch-wrap">${branchField}</div><p id="staff-form-status" role="status" aria-live="polite">${h(errorMessage)}</p><div class="staff-management-dialog-actions"><button type="button" class="btn btn-outline" data-close>Cancel</button><button type="submit" class="btn btn-primary">${editing ? "Save changes" : "Add staff"}</button></div></form></div>`;
}

export function renderStaffDeactivationHtml({ staffMember, errorMessage = "" } = {}) {
  return `<div class="staff-management-dialog-content"><h2 id="staff-dialog-title">Deactivate staff member?</h2><p><strong>${h(staffMember?.full_name || staffMember?.email || "Staff member")}</strong></p><p class="note">Their restaurant access will be deactivated. You can reactivate them later. This may affect their access to the restaurant.</p><p role="status" aria-live="polite">${h(errorMessage)}</p><div class="staff-management-dialog-actions"><button type="button" class="btn btn-outline" data-close>Cancel</button><button type="button" class="btn btn-primary" data-staff-confirm-deactivate>Deactivate</button></div></div>`;
}
