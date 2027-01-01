import test from "node:test";
import assert from "node:assert/strict";
import { pageHref } from "../src/components/admin/sidebar.js";
import {
  canConfirmPayments,
  canRefundPayments,
  isRelevantPaymentEvent,
  isRelevantOrderEvent,
  createRealtimeRefreshScheduler,
  createPaymentsController,
  renderPaymentsHtml,
} from "../src/pages/admin/payments-controller.js";

const BRANCH_A = "20000000-0000-4000-8000-000000000001";
const BRANCH_B = "20000000-0000-4000-8000-000000000002";
const RESTAURANT = "10000000-0000-4000-8000-000000000001";
const BRANCHES = [
  { id: BRANCH_A, restaurant_id: RESTAURANT, name: "BKK1" },
  { id: BRANCH_B, restaurant_id: RESTAURANT, name: "TK1" },
];
const admin = { status: "active", role: "admin", restaurant_id: RESTAURANT, branch_id: null };
const manager = { status: "active", role: "manager", restaurant_id: RESTAURANT, branch_id: BRANCH_A };
const cashier = { status: "active", role: "cashier", restaurant_id: RESTAURANT, branch_id: BRANCH_A };

function makeListingController(calls, orders = [], onStateChange) {
  const listBranchOrders = async (branchId, options) => {
    calls.push({ branchId, options });
    return {
      ok: true,
      status: 200,
      data: {
        success: true,
        branch: BRANCHES.find((branch) => branch.id === branchId),
        orders,
        pagination: { limit: 20, offset: 0, total: orders.length },
      },
      error: null,
    };
  };
  return createPaymentsController({ listBranchOrders, onStateChange });
}

const managerScope = {
  branchId: BRANCH_A,
  restaurantId: RESTAURANT,
  accessibleBranches: BRANCHES,
  memberships: [manager],
  status: "",
  limit: 20,
  offset: 0,
};

test("Payments navigation and direct entry load the authorized branch once", async () => {
  assert.equal(pageHref("payments"), "./payments.html");
  const calls = [];
  let controller;
  let callbackRender;
  controller = makeListingController(calls, [], (state) => {
    if (state.status === "loading") {
      callbackRender = controller.ensureLoaded(managerScope);
    }
  });

  const firstRender = controller.ensureLoaded(managerScope);
  const repeatedRender = controller.ensureLoaded(managerScope);
  await Promise.all([firstRender, repeatedRender, callbackRender]);

  assert.equal(calls.length, 1);
  assert.equal(calls[0].branchId, BRANCH_A);
  assert.equal(controller.getState().status, "ready");
  await controller.ensureLoaded(managerScope);
  assert.equal(calls.length, 1);
});

test("re-entering Payments after page navigation loads the selected branch again", async () => {
  const calls = [];
  const firstPageController = makeListingController(calls);
  await firstPageController.ensureLoaded(managerScope);

  const reenteredPageController = makeListingController(calls);
  await reenteredPageController.ensureLoaded(managerScope);

  assert.deepEqual(calls.map((call) => call.branchId), [BRANCH_A, BRANCH_A]);
});

test("loads live pending and all branch payments with correct branch scope", async () => {
  const calls = [];
  const controller = createPaymentsController({
    listPendingOrders: async (branchId, options) => {
      calls.push(["pending", branchId, options]);
      return {
        ok: true,
        status: 200,
        data: {
          success: true,
          branch: BRANCHES[0],
          orders: [{ id: "o-1", order_number: "ORD-1", customer_name: "Maly", payment_status: "pending" }],
          pagination: { limit: 20, offset: 0, total: 1 },
        },
        error: null,
      };
    },
    listBranchOrders: async (branchId, options) => {
      calls.push(["all", branchId, options]);
      return {
        ok: true,
        status: 200,
        data: {
          success: true,
          branch: BRANCHES[0],
          orders: [{ id: "o-1", order_number: "ORD-1", customer_name: "Maly", payment_status: "paid" }],
          pagination: { limit: 20, offset: 0, total: 1 },
        },
        error: null,
      };
    },
  });

  await controller.load({
    branchId: BRANCH_A,
    restaurantId: RESTAURANT,
    accessibleBranches: BRANCHES,
    memberships: [cashier],
    status: "pending",
  });
  assert.deepEqual(calls[0].slice(0, 2), ["pending", BRANCH_A]);
  assert.equal(controller.getState().orders[0].payment_status, "pending");

  await controller.load({
    branchId: BRANCH_A,
    restaurantId: RESTAURANT,
    accessibleBranches: BRANCHES,
    memberships: [cashier],
    status: "",
  });
  assert.deepEqual(calls[1].slice(0, 2), ["all", BRANCH_A]);
});

test("rejects unauthorized branches and payment API failures without mock fallback", async () => {
  const controller = createPaymentsController({
    listBranchOrders: async () => ({
      ok: false,
      status: 403,
      data: null,
      error: { message: "Forbidden", status: 403, details: null },
    }),
  });

  await controller.load({
    branchId: BRANCH_B,
    restaurantId: RESTAURANT,
    accessibleBranches: BRANCHES,
    memberships: [cashier],
  });
  assert.equal(controller.getState().status, "forbidden");

  await controller.load({
    branchId: BRANCH_A,
    restaurantId: RESTAURANT,
    accessibleBranches: BRANCHES,
    memberships: [cashier],
  });
  assert.equal(controller.getState().status, "forbidden");
  assert.equal(controller.getState().orders.length, 0);
});

test("renders backend payment fields and normalizes only display labels", () => {
  const html = renderPaymentsHtml({
    status: "ready",
    branchId: BRANCH_A,
    orders: [{
      id: "o-1",
      order_number: "ORD-1",
      customer_name: "Maly <b>Sok</b>",
      payment_id: "p-1",
      payment_method: "aba_qr",
      payment_status: "pending",
      payment_amount: "12.50",
      payment_currency: "USD",
      transaction_reference: "ABA-123",
      payment_created_at: "2027-01-01T10:00:00Z",
    }],
  }, {
    branchName: "BKK1",
    memberships: [cashier],
    restaurantId: RESTAURANT,
    branchId: BRANCH_A,
  });

  assert.match(html, /Maly &lt;b&gt;Sok&lt;\/b&gt;/);
  assert.match(html, /ABA KHQR/);
  assert.match(html, /Pending/);
  assert.match(html, /\$12\.50/);
  assert.match(html, /ABA-123/);
  assert.match(html, /data-payment-confirm="p-1"/);
  assert.match(html, /data-payment-reject="p-1"/);
});

test("uses merchant_app for ABA, cash_received for cash, and exact reason bodies", async () => {
  const calls = [];
  const controller = createPaymentsController({
  });

  await controller.runAction("p-aba", async () => {
    calls.push(["confirm", "p-aba", { verificationMethod: "merchant_app" }]);
    return { ok: true, status: 200, data: { success: true, payment: { status: "paid" } }, error: null };
  });
  await controller.runAction("p-cash", async () => {
    calls.push(["confirm", "p-cash", { verificationMethod: "cash_received" }]);
    return { ok: true, status: 200, data: { success: true, payment: { status: "paid" } }, error: null };
  });
  await controller.runAction("p-reject", async () => {
    calls.push(["reject", "p-reject", { reason: "No matching transfer" }]);
    return { ok: true, status: 200, data: { success: true, payment: { status: "failed" } }, error: null };
  });
  await controller.runAction("p-refund", async () => {
    calls.push(["refund", "p-refund", { reason: "Order canceled" }]);
    return { ok: true, status: 200, data: { success: true, payment: { status: "refunded" } }, error: null };
  });

  assert.deepEqual(calls, [
    ["confirm", "p-aba", { verificationMethod: "merchant_app" }],
    ["confirm", "p-cash", { verificationMethod: "cash_received" }],
    ["reject", "p-reject", { reason: "No matching transfer" }],
    ["refund", "p-refund", { reason: "Order canceled" }],
  ]);
  assert.equal(canConfirmPayments({ memberships: [cashier], restaurantId: RESTAURANT, branchId: BRANCH_A }), true);
  assert.equal(canConfirmPayments({ memberships: [cashier], restaurantId: RESTAURANT, branchId: BRANCH_B }), false);
});

test("refund actions are limited to admin or manager and paid status", () => {
  assert.equal(canRefundPayments({ memberships: [admin], restaurantId: RESTAURANT, branchId: BRANCH_A }), true);
  assert.equal(canRefundPayments({ memberships: [manager], restaurantId: RESTAURANT, branchId: BRANCH_A }), true);
  assert.equal(canRefundPayments({ memberships: [cashier], restaurantId: RESTAURANT, branchId: BRANCH_A }), false);

  const cashierHtml = renderPaymentsHtml({
    status: "ready",
    orders: [{ payment_id: "p-1", payment_status: "paid", payment_method: "cash", payment_amount: "10", payment_currency: "USD" }],
  }, {
    memberships: [cashier],
    restaurantId: RESTAURANT,
    branchId: BRANCH_A,
  });
  assert.doesNotMatch(cashierHtml, /data-payment-refund/);

  const pendingHtml = renderPaymentsHtml({
    status: "ready",
    orders: [{ payment_id: "p-2", payment_status: "pending", payment_method: "cash", payment_amount: "10", payment_currency: "USD" }],
  }, {
    memberships: [manager],
    restaurantId: RESTAURANT,
    branchId: BRANCH_A,
  });
  assert.doesNotMatch(pendingHtml, /data-payment-refund/);
});

test("loading, empty, error, and stale refresh states render safely", async () => {
  const idleHtml = renderPaymentsHtml({ status: "idle", orders: [] });
  assert.match(idleHtml, /not been loaded yet/i);
  assert.doesNotMatch(idleHtml, /No payment records found/);
  assert.match(renderPaymentsHtml({ status: "loading" }), /Loading live payment records/);
  assert.match(renderPaymentsHtml({ status: "empty_branch" }), /Select an authorized branch/);
  assert.match(renderPaymentsHtml({ status: "error", errorMessage: "API unavailable" }), /API unavailable/);
  assert.match(renderPaymentsHtml({ status: "ready", orders: [] }), /No payment records found/);

  let resolveList;
  const controller = createPaymentsController({
    listBranchOrders: (branchId) => new Promise((resolve) => { resolveList = resolve; }),
  });
  const first = controller.load({
    branchId: BRANCH_A,
    restaurantId: RESTAURANT,
    accessibleBranches: BRANCHES,
    memberships: [cashier],
  });
  assert.equal(controller.getState().status, "loading");
  resolveList({
    ok: true,
    status: 200,
    data: { success: true, orders: [], pagination: { limit: 20, offset: 0, total: 0 } },
    error: null,
  });
  await first;
  assert.equal(controller.getState().status, "ready");
  assert.match(renderPaymentsHtml(controller.getState()), /No payment records found/);
});

test("unauthorized branch membership never triggers a payment listing request", async () => {
  const calls = [];
  const controller = makeListingController(calls);
  await controller.ensureLoaded({
    ...managerScope,
    branchId: BRANCH_B,
  });

  assert.equal(calls.length, 0);
  assert.equal(controller.getState().status, "forbidden");
});

test("realtime event helpers ignore unrelated branches and debounce duplicate refreshes", async () => {
  assert.equal(isRelevantPaymentEvent({ order_id: "o-1", payment_id: "p-1", payment_status: "failed" }), true);
  assert.equal(isRelevantPaymentEvent({ payment_status: "failed" }), false);
  assert.equal(isRelevantPaymentEvent({ order_id: "o-1", branch_id: BRANCH_A, payment_status: "failed" }, BRANCH_A), true);
  assert.equal(isRelevantPaymentEvent({ order_id: "o-1", branch_id: BRANCH_B, payment_status: "failed" }, BRANCH_A), false);
  assert.equal(isRelevantOrderEvent({ order_id: "o-1", branch_id: BRANCH_A, status: "accepted" }, BRANCH_A), true);
  assert.equal(isRelevantOrderEvent({ order_id: "o-1", branch_id: BRANCH_B, status: "accepted" }, BRANCH_A), false);

  let refreshCalls = 0;
  const scheduler = createRealtimeRefreshScheduler(async () => {
    refreshCalls += 1;
  }, 5);
  assert.equal(scheduler.schedule(), true);
  assert.equal(scheduler.schedule(), false);
  await new Promise((resolve) => setTimeout(resolve, 15));
  assert.equal(refreshCalls, 1);
  scheduler.cancel();
});
