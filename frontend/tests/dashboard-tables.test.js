import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  renderTablesHtml,
  renderTableFormHtml,
  renderDeactivateTableHtml,
  validateTableForm,
} from "../src/pages/admin/tables-view.js";

test("renders tables only for the selected branch and escapes table data", () => {
  const html = renderTablesHtml({
    status: "ready",
    branchId: "branch-a",
    branchName: "Downtown",
    canManageTables: true,
    tables: [
      { id: 't"<1>', branchId: "branch-a", tableNumber: 7, capacity: 4, status: "<Occupied>" },
      { id: "other", branchId: "branch-b", tableNumber: 8, capacity: 2, status: "Free" },
    ],
  });

  assert.match(html, /Table number/);
  assert.match(html, /&lt;Occupied&gt;/);
  assert.match(html, /QR unavailable/);
  assert.match(html, /data-table-edit="t&quot;&lt;1&gt;"/);
  assert.match(html, /data-table-deactivate="t&quot;&lt;1&gt;"/);
  assert.doesNotMatch(html, />8</);
});

test("renders API-unavailable, branch-selection, loading, error, and empty states without sample rows", () => {
  const unavailable = renderTablesHtml({ status: "unavailable", branchId: "branch-a" });
  assert.match(unavailable, /no confirmed branch-scoped table-list API/i);
  assert.match(unavailable, /No mock records are shown/);
  assert.match(unavailable, /Retry unavailable/);
  assert.doesNotMatch(unavailable, /Table 4|Table 7/);

  assert.match(renderTablesHtml({ branchId: "" }), /Select an accessible branch/);
  assert.match(renderTablesHtml({ status: "loading", branchId: "branch-a" }), /Loading tables/);
  assert.match(renderTablesHtml({ status: "error", branchId: "branch-a", errorMessage: "Network unavailable" }), /Network unavailable/);
  assert.match(renderTablesHtml({ status: "empty", branchId: "branch-a" }), /No tables are registered/);
});

test("Tables page starts with an unavailable-API badge instead of a demo-data claim", () => {
  const page = readFileSync(new URL("../src/pages/admin/tables.html", import.meta.url), "utf8");
  assert.match(page, /<span class="badge">Table API unavailable<\/span>/);
  assert.doesNotMatch(page, /Demo data/);
});

test("table forms validate positive whole numbers and never claim to save", () => {
  const createHtml = renderTableFormHtml(null, "Downtown");
  const editHtml = renderTableFormHtml({
    id: "table-1",
    tableNumber: 7,
    capacity: 4,
    branchId: "branch-a",
  }, "Downtown");

  assert.match(createHtml, /Create table/);
  assert.match(editHtml, /Edit table/);
  assert.match(editHtml, /value="7"/);
  assert.match(editHtml, /value="4"/);
  assert.match(createHtml, /no request will be sent/i);
  assert.doesNotMatch(createHtml, /action="https?:|\/api\//);

  assert.deepEqual(validateTableForm({ tableNumber: "", capacity: "" }), {
    tableNumber: "Enter a positive whole-number table number.",
    capacity: "Enter a positive whole-number seating capacity.",
  });
  assert.notDeepEqual(validateTableForm({ tableNumber: "2.5", capacity: "4" }), {});
  assert.notDeepEqual(validateTableForm({ tableNumber: "0", capacity: "4" }), {});
  assert.deepEqual(validateTableForm({ tableNumber: "07", capacity: "4" }), {});
});

test("table deactivation confirmation is explicit and its operation is disabled", () => {
  const html = renderDeactivateTableHtml({
    tableNumber: 7,
    branchId: "branch-a",
  }, "Downtown");

  assert.match(html, /Deactivate table\?/);
  assert.match(html, /Branch: <strong>Downtown<\/strong>/);
  assert.match(html, /No request has been sent/);
  assert.match(html, /<button[^>]*disabled[^>]*>Deactivate unavailable/);
});
