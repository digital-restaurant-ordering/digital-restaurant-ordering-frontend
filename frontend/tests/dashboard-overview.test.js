import test from "node:test";
import assert from "node:assert/strict";
import { createOverviewController, getDataBadgeText, renderOverviewHtml } from "../src/pages/admin/overview-controller.js";

const REST_A = "10000000-0000-4000-8000-000000000001";
const BRANCH_A1 = "20000000-0000-4000-8000-000000000001";
const BRANCH_A2 = "20000000-0000-4000-8000-000000000002";
const BRANCHES = [
  { id: BRANCH_A1, restaurant_id: REST_A, name: "Boeung Keng Kang" },
  { id: BRANCH_A2, restaurant_id: REST_A, name: "Toul Kork" },
];

test("loads branch summary with multi-currency gross paid revenue and all-time period", async () => {
  const states = [];
  const controller = createOverviewController({
    fetchSummary: async (branchId, opts) => {
      assert.equal(branchId, BRANCH_A1);
      assert.equal(opts.restaurantId, REST_A);
      return {
        ok: true,
        status: 200,
        data: {
          success: true,
          branch: BRANCHES[0],
          summary: {
            period: { scope: "all_time", from: null, to: null },
            total_orders: 3,
            orders_by_status: [
              { status: "completed", count: 2 },
              { status: "placed", count: 1 },
            ],
            sales_by_currency: [
              { currency: "KHR", paid_payment_count: 1, gross_paid_revenue: "15000.00" },
              { currency: "USD", paid_payment_count: 2, gross_paid_revenue: "10.00" },
            ],
            recent_orders: [
              { id: "o1", order_number: "ORD-1", order_type: "dine_in", status: "completed", currency: "USD", total: "10.00", customer_name: "Maly Sok", created_at: "2026-12-24T01:00:00Z" },
            ],
          },
        },
      };
    },
    onStateChange: (s) => states.push(s),
  });

  const finalState = await controller.load({ branchId: BRANCH_A1, restaurantId: REST_A, accessibleBranches: BRANCHES });
  assert.equal(states[0].status, "loading");
  assert.equal(states[0].summary, null);
  assert.equal(finalState.status, "ready");

  const html = renderOverviewHtml(finalState, { branchName: "Boeung Keng Kang" });
  assert.match(html, /All-time/);
  assert.match(html, /Gross Paid \(KHR\)/);
  assert.match(html, /KHR\s*15,000/);
  assert.match(html, /Gross Paid \(USD\)/);
  assert.match(html, /\$10\.00/);
  assert.match(html, /#ORD-1/);
  assert.match(html, /Maly Sok/);
});

test("branch switching clears previous data immediately and prevents stale responses", async () => {
  const resolvers = new Map();
  const states = [];
  const controller = createOverviewController({
    fetchSummary: (branchId) => new Promise((resolve) => { resolvers.set(branchId, resolve); }),
    onStateChange: (s) => states.push(s),
  });

  const p1 = controller.load({ branchId: BRANCH_A1, restaurantId: REST_A, accessibleBranches: BRANCHES });
  assert.equal(controller.getState().status, "loading");
  assert.equal(controller.getState().branchId, BRANCH_A1);

  const p2 = controller.load({ branchId: BRANCH_A2, restaurantId: REST_A, accessibleBranches: BRANCHES });
  assert.equal(controller.getState().status, "loading");
  assert.equal(controller.getState().branchId, BRANCH_A2);
  assert.equal(controller.getState().summary, null);

  resolvers.get(BRANCH_A2)({
    ok: true,
    status: 200,
    data: {
      success: true,
      summary: { period: { scope: "all_time", from: null, to: null }, total_orders: 5, orders_by_status: [], sales_by_currency: [], recent_orders: [] },
    },
  });
  await p2;
  assert.equal(controller.getState().branchId, BRANCH_A2);
  assert.equal(controller.getState().summary.total_orders, 5);

  resolvers.get(BRANCH_A1)({
    ok: true,
    status: 200,
    data: {
      success: true,
      summary: { period: { scope: "all_time", from: null, to: null }, total_orders: 99, orders_by_status: [], sales_by_currency: [], recent_orders: [] },
    },
  });
  await p1;
  assert.equal(controller.getState().branchId, BRANCH_A2);
  assert.equal(controller.getState().summary.total_orders, 5);
});

test("renders loading, empty branch, and empty orders states", async () => {
  assert.match(renderOverviewHtml({ status: "loading", summary: null }), /Loading branch overview/);

  const controller = createOverviewController({
    fetchSummary: async () => assert.fail("should not fetch without branchId"),
  });
  const emptyBranchState = await controller.load({ branchId: "", restaurantId: REST_A, accessibleBranches: [] });
  assert.equal(emptyBranchState.status, "empty_branch");
  assert.match(renderOverviewHtml(emptyBranchState), /No active branch selected/);

  const emptyOrdersHtml = renderOverviewHtml({
    status: "ready",
    branchId: BRANCH_A2,
    summary: { period: { scope: "all_time", from: null, to: null }, total_orders: 0, orders_by_status: [], sales_by_currency: [], recent_orders: [] },
  });
  assert.match(emptyOrdersHtml, /No orders recorded for this branch yet/);
  assert.match(emptyOrdersHtml, /No recent orders for this branch/);
});

test("handles 401 unauthenticated, 403 forbidden, and unauthorized branch selection", async () => {
  let unauthCalled = 0;
  const unauthController = createOverviewController({
    fetchSummary: async () => ({ ok: false, status: 401, error: { message: "Session expired." } }),
    onUnauthenticated: () => { unauthCalled += 1; },
  });
  const unauthState = await unauthController.load({ branchId: BRANCH_A1, restaurantId: REST_A, accessibleBranches: BRANCHES });
  assert.equal(unauthState.status, "unauthenticated");
  assert.equal(unauthCalled, 1);

  const forbiddenController = createOverviewController({
    fetchSummary: async () => ({ ok: false, status: 403, error: { message: "Forbidden." } }),
  });
  const forbiddenState = await forbiddenController.load({ branchId: BRANCH_A1, restaurantId: REST_A, accessibleBranches: BRANCHES });
  assert.equal(forbiddenState.status, "forbidden");
  assert.match(renderOverviewHtml(forbiddenState), /Access denied/);

  const blockedController = createOverviewController({
    fetchSummary: async () => assert.fail("unassigned branch must not be requested"),
  });
  const blockedState = await blockedController.load({ branchId: "20000000-0000-4000-8000-000000000099", restaurantId: REST_A, accessibleBranches: BRANCHES });
  assert.equal(blockedState.status, "forbidden");
});

test("handles API and network failures without falling back to mock data", async () => {
  const controller = createOverviewController({
    fetchSummary: async () => ({ ok: false, status: 503, error: { message: "Service unavailable" } }),
  });
  const errState = await controller.load({ branchId: BRANCH_A1, restaurantId: REST_A, accessibleBranches: BRANCHES });
  assert.equal(errState.status, "error");
  assert.equal(errState.summary, null);
  const html = renderOverviewHtml(errState);
  assert.match(html, /Unable to load dashboard overview/);
  assert.match(html, /Service unavailable/);
  assert.doesNotMatch(html, /Osteria Bella|ORD-/);
});

test("propagates AbortSignal and handles aborted requests without setting an error state", async () => {
  const seenSignals = [];
  const controller = createOverviewController({
    fetchSummary: (branchId, opts) => {
      seenSignals.push(opts.signal);
      return new Promise((resolve) => {
        opts.signal.addEventListener("abort", () => {
          resolve({ ok: false, status: 0, aborted: true, error: { message: "Request aborted." } });
        }, { once: true });
      });
    },
  });

  const p1 = controller.load({ branchId: BRANCH_A1, restaurantId: REST_A, accessibleBranches: BRANCHES });
  assert.equal(seenSignals.length, 1);
  assert.equal(seenSignals[0].aborted, false);

  controller.clear();
  await p1;
  assert.equal(seenSignals[0].aborted, true);
  assert.equal(controller.getState().status, "idle");
});

test("contextual data badge reflects live, loading, error, and demo views accurately", () => {
  assert.equal(getDataBadgeText("overview", { status: "idle" }), "Loading");
  assert.equal(getDataBadgeText("overview", { status: "loading" }), "Loading");
  assert.equal(getDataBadgeText("overview", { status: "ready" }), "Live data");
  assert.equal(getDataBadgeText("overview", { status: "empty_branch" }), "No branch");
  assert.equal(getDataBadgeText("overview", { status: "forbidden" }), "Access denied");
  assert.equal(getDataBadgeText("overview", { status: "unauthenticated" }), "Session expired");
  assert.equal(getDataBadgeText("overview", { status: "error" }), "Unavailable");

  assert.equal(getDataBadgeText("orders", { status: "ready" }), "Live data");
  assert.equal(getDataBadgeText("payments", { status: "ready" }), "Live data");
  for (const mockRoute of ["reports", "settings", "menu"]) {
    assert.equal(getDataBadgeText(mockRoute, { status: "ready" }), "Demo data");
  }
});
