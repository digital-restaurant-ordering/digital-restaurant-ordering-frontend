import test from "node:test";
import assert from "node:assert/strict";
import { createOrdersController, renderOrdersHtml } from "../src/pages/admin/orders-controller.js";
import { getDataBadgeText } from "../src/pages/admin/overview-controller.js";

const REST_A = "10000000-0000-4000-8000-000000000001";
const BRANCH_A1 = "20000000-0000-4000-8000-000000000001";
const BRANCH_A2 = "20000000-0000-4000-8000-000000000002";
const BRANCHES = [
  { id: BRANCH_A1, restaurant_id: REST_A, name: "Boeung Keng Kang" },
  { id: BRANCH_A2, restaurant_id: REST_A, name: "Toul Kork" },
];

test("loads branch orders with pagination and renders all required fields", async () => {
  const states = [];
  const controller = createOrdersController({
    fetchOrders: async (branchId, opts) => {
      assert.equal(branchId, BRANCH_A1);
      assert.equal(opts.restaurantId, REST_A);
      assert.equal(opts.limit, 20);
      assert.equal(opts.offset, 0);
      return {
        ok: true,
        status: 200,
        data: {
          success: true,
          branch: BRANCHES[0],
          orders: [
            {
              id: "o1",
              order_number: "GS-BKK1-0001",
              order_type: "dine_in",
              status: "completed",
              currency: "USD",
              total: "12.50",
              customer_name: "Maly Sok",
              created_at: "2026-12-24T01:00:00Z",
            },
          ],
          pagination: { limit: 20, offset: 0, total: 25 },
        },
      };
    },
    onStateChange: (s) => states.push(s),
  });

  const finalState = await controller.load({ branchId: BRANCH_A1, restaurantId: REST_A, accessibleBranches: BRANCHES });
  assert.equal(states[0].status, "loading");
  assert.deepEqual(states[0].orders, []);
  assert.equal(finalState.status, "ready");
  assert.equal(getDataBadgeText("orders", finalState), "Live data");

  const html = renderOrdersHtml(finalState, { branchName: "Boeung Keng Kang" });
  assert.match(html, /#GS-BKK1-0001/);
  assert.match(html, /Maly Sok/);
  assert.match(html, /dine_in/);
  assert.match(html, /\$12\.50/);
  assert.match(html, /Completed/);
  assert.match(html, /Showing 1–1 of 25/);
  assert.match(html, /data-orders-page="prev" disabled/);
  assert.doesNotMatch(html, /data-orders-page="next" disabled/);
});

test("supports status filtering and pagination offset", async () => {
  const calls = [];
  const controller = createOrdersController({
    fetchOrders: async (branchId, opts) => {
      calls.push({ branchId, status: opts.status, limit: opts.limit, offset: opts.offset });
      return {
        ok: true,
        status: 200,
        data: {
          success: true,
          orders: [],
          pagination: { limit: opts.limit, offset: opts.offset, total: 0 },
        },
      };
    },
  });

  await controller.load({ branchId: BRANCH_A1, restaurantId: REST_A, accessibleBranches: BRANCHES, status: "placed", limit: 10, offset: 20 });
  assert.deepEqual(calls[0], { branchId: BRANCH_A1, status: "placed", limit: 10, offset: 20 });
});

test("branch switching clears previous orders and prevents stale responses", async () => {
  const resolvers = new Map();
  const controller = createOrdersController({
    fetchOrders: (branchId) => new Promise((resolve) => { resolvers.set(branchId, resolve); }),
  });

  const p1 = controller.load({ branchId: BRANCH_A1, restaurantId: REST_A, accessibleBranches: BRANCHES });
  const p2 = controller.load({ branchId: BRANCH_A2, restaurantId: REST_A, accessibleBranches: BRANCHES });
  assert.equal(controller.getState().status, "loading");
  assert.equal(controller.getState().branchId, BRANCH_A2);
  assert.deepEqual(controller.getState().orders, []);

  resolvers.get(BRANCH_A2)({
    ok: true,
    status: 200,
    data: {
      success: true,
      orders: [{ id: "o2", order_number: "ORD-A2", order_type: "pickup", status: "placed", currency: "KHR", total: "15000", customer_name: "Dara", created_at: "2026-12-24T02:00:00Z" }],
      pagination: { limit: 20, offset: 0, total: 1 },
    },
  });
  await p2;
  assert.equal(controller.getState().orders[0].order_number, "ORD-A2");

  resolvers.get(BRANCH_A1)({
    ok: true,
    status: 200,
    data: {
      success: true,
      orders: [{ id: "o1", order_number: "ORD-STALE", order_type: "pickup", status: "placed", currency: "USD", total: "5.00", customer_name: "Stale", created_at: "2026-12-24T01:00:00Z" }],
      pagination: { limit: 20, offset: 0, total: 1 },
    },
  });
  await p1;
  assert.equal(controller.getState().branchId, BRANCH_A2);
  assert.equal(controller.getState().orders[0].order_number, "ORD-A2");
});

test("renders loading, empty orders, 401, 403, and error states without mock fallback", async () => {
  assert.match(renderOrdersHtml({ status: "loading", orders: [] }), /Loading branch orders/);

  const emptyController = createOrdersController({
    fetchOrders: async () => ({ ok: true, status: 200, data: { success: true, orders: [], pagination: { limit: 20, offset: 0, total: 0 } } }),
  });
  const emptyState = await emptyController.load({ branchId: BRANCH_A1, restaurantId: REST_A, accessibleBranches: BRANCHES });
  assert.match(renderOrdersHtml(emptyState), /No orders found for this branch/);

  let unauthCount = 0;
  const unauthController = createOrdersController({
    fetchOrders: async () => ({ ok: false, status: 401, error: { message: "Expired" } }),
    onUnauthenticated: () => { unauthCount += 1; },
  });
  const unauthState = await unauthController.load({ branchId: BRANCH_A1, restaurantId: REST_A, accessibleBranches: BRANCHES });
  assert.equal(unauthState.status, "unauthenticated");
  assert.equal(unauthCount, 1);

  const forbiddenController = createOrdersController({
    fetchOrders: async () => assert.fail("unauthorized branch must not be requested"),
  });
  const forbiddenState = await forbiddenController.load({ branchId: "20000000-0000-4000-8000-000000000099", restaurantId: REST_A, accessibleBranches: BRANCHES });
  assert.equal(forbiddenState.status, "forbidden");
  assert.match(renderOrdersHtml(forbiddenState), /Access denied/);

  const errController = createOrdersController({
    fetchOrders: async () => ({ ok: false, status: 500, error: { message: "Server error" } }),
  });
  const errState = await errController.load({ branchId: BRANCH_A1, restaurantId: REST_A, accessibleBranches: BRANCHES });
  const errHtml = renderOrdersHtml(errState);
  assert.match(errHtml, /Unable to load orders/);
  assert.match(errHtml, /Server error/);
  assert.doesNotMatch(errHtml, /Osteria Bella|ORD-/);
});
