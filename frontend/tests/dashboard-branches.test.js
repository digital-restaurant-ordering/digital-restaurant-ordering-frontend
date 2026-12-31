import test from "node:test";
import assert from "node:assert/strict";
import {
  renderBranchesHtml,
  renderBranchFormHtml,
  renderDeactivateBranchHtml,
  validateBranchForm,
} from "../src/pages/admin/branches-view.js";

test("renders branches for the selected restaurant and escapes API values", () => {
  const html = renderBranchesHtml({
    status: "ready",
    restaurantName: "<Osteria>",
    branches: [{ id: 'b"<1>', name: "<Downtown>", address: "Main & First" }],
  });

  assert.match(html, /Branches for &lt;Osteria&gt;/);
  assert.match(html, /&lt;Downtown&gt;/);
  assert.match(html, /Main &amp; First/);
  assert.match(html, /b&quot;&lt;1&gt;/);
});

test("renders management affordances only for restaurant-wide Admin scope", () => {
  const adminHtml = renderBranchesHtml({
    status: "ready",
    canManageBranches: true,
    branches: [{ id: "b1", name: "Downtown", address: "" }],
  });
  const managerHtml = renderBranchesHtml({
    status: "ready",
    canManageBranches: false,
    branches: [{ id: "b1", name: "Downtown", address: "" }],
  });

  assert.match(adminHtml, /data-branch-create/);
  assert.match(adminHtml, /data-branch-edit="b1"/);
  assert.match(adminHtml, /data-branch-deactivate="b1"/);
  assert.doesNotMatch(managerHtml, /data-branch-(?:create|edit|deactivate)/);
  assert.match(adminHtml, /no changes will be sent/i);
});

test("renders loading, error, and empty branch states", () => {
  assert.match(renderBranchesHtml({ status: "loading" }), /Loading branches/);
  assert.match(renderBranchesHtml({ status: "error", errorMessage: "Access denied" }), /Access denied/);
  assert.match(renderBranchesHtml({
    status: "ready",
    branches: [],
    emptyMessage: "No assigned branches",
  }), /No assigned branches/);
});

test("create and edit forms are escaped and validate the required branch name without submitting", () => {
  const createHtml = renderBranchFormHtml(null, "Osteria");
  const editHtml = renderBranchFormHtml({ id: "b1", name: "<Downtown>", address: "Main & First" }, "Osteria");

  assert.match(createHtml, /Create branch/);
  assert.match(createHtml, /Restaurant: <strong>Osteria<\/strong>/);
  assert.match(editHtml, /Edit branch/);
  assert.match(editHtml, /value="&lt;Downtown&gt;"/);
  assert.match(editHtml, /value="Main &amp; First"/);
  assert.doesNotMatch(editHtml, /action="https?:|\/api\//);
  assert.deepEqual(validateBranchForm({ name: "  ", address: "" }), {
    name: "Enter a branch name.",
    address: "Enter a branch address.",
  });
  assert.deepEqual(validateBranchForm({ name: "Downtown", address: "Main Street" }), {});
});

test("deactivation confirmation clearly disables the unavailable operation", () => {
  const html = renderDeactivateBranchHtml({ id: "b1", name: "<Downtown>" }, "Osteria");

  assert.match(html, /Deactivate branch\?/);
  assert.match(html, /&lt;Downtown&gt;/);
  assert.match(html, /backend contract and permission rules are confirmed/);
  assert.match(html, /<button[^>]*disabled[^>]*>Deactivate unavailable/);
  assert.match(html, /No request has been sent/);
});

test("branch load errors expose a retry action", () => {
  const html = renderBranchesHtml({ status: "error", errorMessage: "Unavailable" });

  assert.match(html, /data-branch-retry="true"/);
  assert.match(html, /Try again/);
});
