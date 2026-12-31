import { validators, escapeHtml as h } from "../../utils/validators.js";

export const STAFF_ROLES = ["Admin", "Manager", "Cashier", "Server", "Cook"];

function isAdmin(staffMember) {
  return String(staffMember?.role || "").trim().toLowerCase() === "admin";
}

function isActive(staffMember) {
  return String(staffMember?.status || "").trim().toLowerCase() === "active";
}

export function getActiveAdminCount(staffMembers = []) {
  return staffMembers.filter((staffMember) => isAdmin(staffMember) && isActive(staffMember)).length;
}

export function canDeactivateStaffMember(
  staffMember,
  staffMembers = [],
  staffMembersAvailable = false,
) {
  if (!staffMembersAvailable) return false;
  if (!isAdmin(staffMember) || !isActive(staffMember)) return true;
  return getActiveAdminCount(staffMembers) > 1;
}

function isInScope(staffMember, {
  restaurantId,
  branchId,
  canManageStaff,
}) {
  if (!restaurantId || !branchId || String(staffMember.restaurantId) !== String(restaurantId)) {
    return false;
  }
  if (String(staffMember.branchId || "") === String(branchId)) return true;
  return canManageStaff && !staffMember.branchId && isAdmin(staffMember);
}

function displayStatus(status) {
  if (!status) return "Status unavailable";
  return String(status).replace(/_/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function staffRows(staffMembers, branches, scope, canManageStaff) {
  const branchNames = new Map(branches.map((branch) => [String(branch.id), branch.name]));
  const rows = staffMembers
    .filter((staffMember) => isInScope(staffMember, scope))
    .map((staffMember) => {
      const branchName = staffMember.branchId
        ? branchNames.get(String(staffMember.branchId)) || "Branch unavailable"
        : "Restaurant-wide";
      return `
        <tr>
          <td>${h(staffMember.name || "Name unavailable")}</td>
          <td>${h(staffMember.email || "Email unavailable")}</td>
          <td>${h(staffMember.role || "Role unavailable")}</td>
          <td>${h(branchName)}</td>
          <td><span class="badge">${h(displayStatus(staffMember.status))}</span></td>
          ${canManageStaff ? `<td><div class="admin-action-row">
            <button type="button" class="admin-action" data-staff-edit="${h(staffMember.id)}" aria-label="Edit ${h(staffMember.name || "staff member")}" title="Edit">
              <span class="material-icons" aria-hidden="true">edit</span>
            </button>
            <button type="button" class="admin-action admin-action--delete" data-staff-deactivate="${h(staffMember.id)}" aria-label="Deactivate ${h(staffMember.name || "staff member")}" title="Deactivate">
              <span class="material-icons" aria-hidden="true">block</span>
            </button>
          </div></td>` : ""}
        </tr>
      `;
    });
  const columns = canManageStaff ? 6 : 5;
  return `<div class="table-wrap"><table>
    <thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Branch assignment</th><th>Account status</th>${canManageStaff ? "<th>Actions</th>" : ""}</tr></thead>
    <tbody>${rows.join("") || `<tr class="empty"><td colspan="${columns}">No staff members are assigned to this branch.</td></tr>`}</tbody>
  </table></div>`;
}

function renderStaffState(status, errorMessage) {
  if (status === "loading") {
    return '<p class="text-muted" role="status">Loading staff…</p>';
  }
  if (status === "empty") {
    return '<p class="text-muted" role="status">No staff members are assigned to this branch.</p>';
  }
  if (status === "error") {
    return `<p class="note" role="alert">${h(errorMessage || "Staff could not be loaded.")}</p>
      <button type="button" class="btn btn-outline" disabled aria-disabled="true" title="No confirmed staff-list API is available">Retry unavailable</button>`;
  }
  return `<p class="note" role="alert">Staff records cannot be displayed because no confirmed staff-list API is available. No mock staff data is shown.</p>
    <button type="button" class="btn btn-outline" disabled aria-disabled="true" title="No confirmed staff-list API is available">Retry unavailable</button>`;
}

export function renderStaffManagementHtml({
  status = "unavailable",
  staffMembers = [],
  errorMessage = "",
  restaurantId = "",
  restaurantName = "",
  branchId = "",
  branchName = "",
  branches = [],
  canManageStaff = false,
  query = "",
} = {}) {
  let content;
  if (!branchId || !branches.some((branch) => String(branch.id) === String(branchId))) {
    content = '<p class="note" role="status">Select an accessible branch to view staff assignments.</p>';
  } else if (status === "ready") {
    const scopedMembers = staffMembers
      .filter((staffMember) => isInScope(staffMember, { restaurantId, branchId, canManageStaff }))
      .filter((staffMember) => JSON.stringify(staffMember).toLowerCase().includes(query.toLowerCase()));
    content = scopedMembers.length
      ? staffRows(scopedMembers, branches, { restaurantId, branchId, canManageStaff }, canManageStaff)
      : `<p class="text-muted" role="status">${query ? "No staff members match your search." : "No staff members are assigned to this branch."}</p>`;
  } else {
    content = renderStaffState(status, errorMessage);
  }

  const canCreate = canManageStaff && Boolean(branchId) &&
    branches.some((branch) => String(branch.id) === String(branchId));

  return `
    <section class="card pad staff-management">
      <div class="staff-management-head">
        <div>
          <h2>Staff Management</h2>
          <p class="text-muted text-sm">Restaurant: ${h(restaurantName || "Not selected")} · Branch: ${h(branchName || "Not selected")}</p>
        </div>
        ${canCreate ? '<button type="button" class="btn btn-primary" data-staff-create="true">Create staff</button>' : ""}
      </div>
      ${content}
      <p class="note staff-management-note" role="note">Staff-list and mutation APIs are not confirmed. Create is a UI-only preview; edit and deactivate require a real staff record. Management previews are limited to restaurant-wide Admins. The backend must enforce that at least one active Admin remains.</p>
    </section>
  `;
}

export function validateStaffForm({
  name = "",
  email = "",
  role = "",
  branchId = "",
  accessibleBranches = [],
  staffMembers = [],
  staffMembersAvailable = false,
  editingStaffId = "",
} = {}) {
  const errors = {};
  if (validators.fullName(String(name)) !== "") errors.name = "Enter the staff member's name.";
  if (validators.email(String(email)) !== "") errors.email = validators.email(String(email));
  if (!STAFF_ROLES.includes(role)) errors.role = "Choose a supported staff role.";

  if (role === "Admin" && branchId) {
    errors.branchId = "Admin access is restaurant-wide; leave branch assignment empty.";
  } else if (branchId && !accessibleBranches.some((branch) => String(branch.id) === String(branchId))) {
    errors.branchId = "Choose a branch you are authorized to manage.";
  } else if (!branchId && role !== "Admin") {
    errors.branchId = "Assign this staff member to an accessible branch.";
  }

  if (staffMembersAvailable) {
    const activeAdmins = staffMembers.filter((staffMember) => isAdmin(staffMember) && isActive(staffMember));
    const currentStaff = staffMembers.find(
      (staffMember) => String(staffMember.id) === String(editingStaffId),
    );
    const removesLastAdmin = currentStaff && isAdmin(currentStaff) && isActive(currentStaff)
      && role !== "Admin" && activeAdmins.length <= 1;
    const createsNoAdmin = !editingStaffId && activeAdmins.length === 0 && role !== "Admin";
    if (removesLastAdmin || createsNoAdmin) {
      errors.lastAdmin = "At least one active Admin must remain for this restaurant.";
    }
  } else if (role !== "Admin") {
    errors.lastAdmin = "The one-active-Admin rule cannot be verified without the staff-list API.";
  }

  return errors;
}

export function renderStaffFormHtml({
  staffMember = null,
  restaurantName = "",
  branchName = "",
  branches = [],
  selectedBranchId = "",
  staffMembers = [],
  staffMembersAvailable = false,
} = {}) {
  const editing = Boolean(staffMember);
  const assignedBranchId = staffMember ? staffMember.branchId || "" : selectedBranchId;
  const lastAdminCount = getActiveAdminCount(staffMembers);
  return `
    <div class="staff-management-dialog-content">
      <h2>${editing ? "Edit staff member" : "Create staff member"}</h2>
      <p class="text-muted text-sm">Restaurant: <strong>${h(restaurantName)}</strong> · Selected branch: <strong>${h(branchName || "Not selected")}</strong>. Admin is restaurant-wide and should have no branch assignment.</p>
      <p class="note staff-management-note" role="note">This UI-only form validates details but sends no request. No staff-write API is confirmed. ${staffMembersAvailable ? `Active Admins currently in the loaded scope: ${lastAdminCount}.` : "The one-active-Admin rule cannot be verified until a staff-list API is available."}</p>
      <form id="staff-management-form" novalidate>
        <label class="field" for="staff-name">Name
          <input class="input" id="staff-name" name="name" value="${h(staffMember?.name || "")}" required aria-describedby="staff-name-error">
          <span class="field-error" id="staff-name-error" aria-live="polite"></span>
        </label>
        <label class="field" for="staff-email">Email
          <input class="input" id="staff-email" name="email" type="email" value="${h(staffMember?.email || "")}" required aria-describedby="staff-email-error">
          <span class="field-error" id="staff-email-error" aria-live="polite"></span>
        </label>
        <label class="field" for="staff-role">Role
          <select class="input" id="staff-role" name="role" required aria-describedby="staff-role-error">
            <option value="">Select a role</option>
            ${STAFF_ROLES.map((role) => `<option value="${role}" ${role === staffMember?.role ? "selected" : ""}>${role}</option>`).join("")}
          </select>
          <span class="field-error" id="staff-role-error" aria-live="polite"></span>
        </label>
        <label class="field" for="staff-branch">Branch assignment
          <select class="input" id="staff-branch" name="branchId" required aria-describedby="staff-branch-error">
            <option value="">Restaurant-wide (Admin only)</option>
            ${branches.map((branch) => `<option value="${h(branch.id)}" ${String(branch.id) === String(assignedBranchId) ? "selected" : ""}>${h(branch.name)}</option>`).join("")}
          </select>
          <span class="field-error" id="staff-branch-error" aria-live="polite"></span>
        </label>
        <p id="staff-last-admin-error" class="field-error" role="alert"></p>
        <p id="staff-form-status" class="text-muted text-sm" role="status" aria-live="polite"></p>
        <div class="staff-management-dialog-actions">
          <button type="button" class="btn btn-outline" data-close>Cancel</button>
          <button type="submit" class="btn btn-primary">Validate details</button>
        </div>
      </form>
    </div>
  `;
}

export function renderStaffDeactivationHtml({
  staffMember,
  staffMembers = [],
  staffMembersAvailable = false,
} = {}) {
  const isLastAdmin = staffMembersAvailable && isAdmin(staffMember) && isActive(staffMember)
    && getActiveAdminCount(staffMembers) <= 1;
  const canDeactivate = canDeactivateStaffMember(staffMember, staffMembers, staffMembersAvailable);
  const explanation = isLastAdmin
    ? "This is the last active Admin. Deactivation is blocked to preserve restaurant access."
    : !staffMembersAvailable
      ? "The staff list is unavailable, so the one-active-Admin rule cannot be checked."
      : "Deactivation is unavailable until a confirmed staff API and permission contract exist.";

  return `
    <div class="staff-management-dialog-content">
      <h2>Deactivate staff member?</h2>
      <p>Name: <strong>${h(staffMember?.name || "Staff member unavailable")}</strong></p>
      <p>Role: <strong>${h(staffMember?.role || "Role unavailable")}</strong></p>
      <p class="note staff-management-note" role="alert">${h(explanation)} No request has been sent.</p>
      <div class="staff-management-dialog-actions">
        <button type="button" class="btn btn-outline" data-close>Close</button>
        <button type="button" class="btn btn-primary" disabled aria-disabled="true" title="${canDeactivate ? "No confirmed staff deactivation API is available" : "Cannot deactivate the last active Admin"}">Deactivate unavailable</button>
      </div>
    </div>
  `;
}
