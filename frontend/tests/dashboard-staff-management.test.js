import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  STAFF_ROLES,
  canDeactivateStaffMember,
  getActiveAdminCount,
  renderStaffManagementHtml,
  renderStaffFormHtml,
  renderStaffDeactivationHtml,
  validateStaffForm,
} from "../src/pages/admin/staff-management-view.js";

const branches = [
  { id: "branch-a", name: "Downtown" },
  { id: "branch-b", name: "Riverside" },
];

const staff = [
  { id: "admin-a", restaurantId: "restaurant-a", branchId: null, name: "Restaurant Admin", email: "admin@example.com", role: "Admin", status: "active" },
  { id: "staff-a", restaurantId: "restaurant-a", branchId: "branch-a", name: "Sam Server", email: "sam@example.com", role: "Server", status: "active" },
  { id: "staff-b", restaurantId: "restaurant-a", branchId: "branch-b", name: "Casey Cook", email: "casey@example.com", role: "Cook", status: "active" },
  { id: "staff-other", restaurantId: "restaurant-b", branchId: "branch-a", name: "Other Restaurant", email: "other@example.com", role: "Manager", status: "active" },
];

test("Staff page does not claim to show demo members", () => {
  const page = readFileSync(new URL("../src/pages/admin/staff.html", import.meta.url), "utf8");
  assert.match(page, /<span class="badge">Staff API unavailable<\/span>/);
  assert.doesNotMatch(page, /Demo data/);
});

test("supports only the established backend role names", () => {
  assert.deepEqual(STAFF_ROLES, ["Admin", "Manager", "Cashier", "Server", "Cook"]);
});

test("renders staff only for the selected restaurant and authorized branch scope", () => {
  const html = renderStaffManagementHtml({
    status: "ready",
    staffMembers: staff,
    restaurantId: "restaurant-a",
    restaurantName: "Resto",
    branchId: "branch-a",
    branchName: "Downtown",
    branches,
    canManageStaff: true,
  });

  assert.match(html, /Restaurant: Resto · Branch: Downtown/);
  assert.match(html, /Restaurant Admin/);
  assert.match(html, /Sam Server/);
  assert.match(html, /Restaurant-wide/);
  assert.doesNotMatch(html, /Casey Cook|Other Restaurant/);
  assert.match(html, /data-staff-edit="staff-a"/);
  assert.match(html, /data-staff-deactivate="staff-a"/);
});

test("shows unavailable, loading, error, empty, and missing-branch states without mock data", () => {
  const unavailable = renderStaffManagementHtml({
    restaurantId: "restaurant-a",
    restaurantName: "Resto",
    branchId: "branch-a",
    branchName: "Downtown",
    branches,
    canManageStaff: true,
  });
  assert.match(unavailable, /no confirmed staff-list API/i);
  assert.match(unavailable, /No mock staff data is shown/);
  assert.match(unavailable, /Retry unavailable/);
  assert.match(unavailable, /data-staff-create/);

  assert.match(renderStaffManagementHtml({ status: "loading", branchId: "branch-a", branches }), /Loading staff/);
  assert.match(renderStaffManagementHtml({ status: "error", errorMessage: "Staff service failed", branchId: "branch-a", branches }), /Staff service failed/);
  assert.match(renderStaffManagementHtml({ status: "empty", branchId: "branch-a", branches }), /No staff members are assigned/);
  assert.match(renderStaffManagementHtml({ branchId: "", branches }), /Select an accessible branch/);
});

test("hides staff-management actions from users without the Admin scope", () => {
  const html = renderStaffManagementHtml({
    status: "ready",
    staffMembers: staff,
    restaurantId: "restaurant-a",
    branchId: "branch-a",
    branches,
    canManageStaff: false,
  });
  assert.doesNotMatch(html, /data-staff-create|data-staff-edit|data-staff-deactivate/);
  assert.match(html, /Sam Server/);
  assert.doesNotMatch(html, /Restaurant Admin/);
});

test("create and edit forms escape values and offer only supported roles", () => {
  const createHtml = renderStaffFormHtml({
    restaurantName: "Resto",
    branchName: "Downtown",
    branches,
    selectedBranchId: "branch-a",
  });
  const editHtml = renderStaffFormHtml({
    restaurantName: "Resto",
    branchName: "Downtown",
    branches,
    selectedBranchId: "branch-a",
    staffMember: {
      id: "staff-a",
      name: "<Sam>",
      email: "sam@example.com",
      role: "Server",
      branchId: "branch-a",
      status: "active",
    },
  });

  assert.match(createHtml, /Create staff member/);
  assert.match(editHtml, /Edit staff member/);
  assert.match(editHtml, /&lt;Sam&gt;/);
  STAFF_ROLES.forEach((role) => assert.match(createHtml, new RegExp(`>${role}<`)));
  assert.doesNotMatch(createHtml, />Waiter<|>Kitchen</);
  assert.match(createHtml, /no request/i);
  assert.match(createHtml, /one-active-Admin rule cannot be verified/i);
});

test("validates staff identity, exact role values, branch scope, and the active Admin invariant", () => {
  const invalid = validateStaffForm({
    name: "",
    email: "bad-email",
    role: "Waiter",
    branchId: "foreign-branch",
    accessibleBranches: branches,
  });
  assert.equal(invalid.name, "Enter the staff member's name.");
  assert.equal(invalid.email, "Enter a valid email address.");
  assert.equal(invalid.role, "Choose a supported staff role.");
  assert.equal(invalid.branchId, "Choose a branch you are authorized to manage.");

  const missingBranch = validateStaffForm({
    name: "Alex Staff",
    email: "alex@example.com",
    role: "Manager",
    accessibleBranches: branches,
  });
  assert.match(missingBranch.branchId, /Assign this staff member/);
  assert.match(missingBranch.lastAdmin, /cannot be verified/i);

  const branchAssignedAdmin = validateStaffForm({
    name: "Resto Admin",
    email: "admin@example.com",
    role: "Admin",
    branchId: "branch-a",
    accessibleBranches: branches,
  });
  assert.match(branchAssignedAdmin.branchId, /restaurant-wide/i);

  const lastAdminEdit = validateStaffForm({
    name: "Restaurant Admin",
    email: "admin@example.com",
    role: "Manager",
    branchId: "branch-a",
    accessibleBranches: branches,
    staffMembers: [staff[0]],
    staffMembersAvailable: true,
    editingStaffId: "admin-a",
  });
  assert.match(lastAdminEdit.lastAdmin, /At least one active Admin must remain/);

  assert.deepEqual(validateStaffForm({
    name: "Alex Staff",
    email: "alex@example.com",
    role: "Cashier",
    branchId: "branch-a",
    accessibleBranches: branches,
    staffMembers: staff,
    staffMembersAvailable: true,
  }), {});
});

test("deactivation cannot remove the last active Admin and never reports success", () => {
  assert.equal(getActiveAdminCount([staff[0]]), 1);
  assert.equal(canDeactivateStaffMember(staff[0], [staff[0]], true), false);
  assert.equal(canDeactivateStaffMember(staff[0], [staff[0], { ...staff[0], id: "admin-b" }], true), true);
  assert.equal(canDeactivateStaffMember(staff[0], [staff[0]], false), false);

  const html = renderStaffDeactivationHtml({
    staffMember: staff[0],
    staffMembers: [staff[0]],
    staffMembersAvailable: true,
  });
  assert.match(html, /last active Admin/i);
  assert.match(html, /No request has been sent/);
  assert.match(html, /<button[^>]*disabled[^>]*>Deactivate unavailable/);
});
