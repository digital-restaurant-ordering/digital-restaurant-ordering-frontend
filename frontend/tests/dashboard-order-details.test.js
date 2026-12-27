import test from "node:test";
import assert from "node:assert/strict";
import { createOrderDetailsController, renderOrderDetailsHtml } from "../src/pages/admin/orders-controller.js";

const REST_A = "10000000-0000-4000-8000-000000000001";
const BRANCH_A1 = "20000000-0000-4000-8000-000000000001";
const ORDER_1 = "e0000000-0000-4000-8000-000000000001";
const ORDER_2 = "e0000000-0000-4000-8000-000000000002";
const BRANCHES = [{ id: BRANCH_A1, restaurant_id: REST_A, name: "Boeung Keng Kang" }];
const LOADED_ORDERS = [{ id: ORDER_1 }, { id: ORDER_2 }];

test("loads full order details with multiple items, modifiers, notes, and instructions", async () => {
  const states = [];
  const controller = createOrderDetailsController({
    fetchOrderDetails: async (branchId, orderId, opts) => {
      assert.equal(branchId, BRANCH_A1);
      assert.equal(orderId, ORDER_1);
      assert.equal(opts.restaurantId, REST_A);
      return {
        ok: true,
        status: 200,
        data: {
          success: true,
          branch: BRANCHES[0],
          order: {
            id: ORDER_1,
            order_number: "GS-BKK1-0001",
            order_type: "dine_in",
            status: "preparing",
            currency: "USD",
            subtotal: "10.00",
            total: "10.00",
            customer_note: "Less spicy",
            created_at: "2026-12-24T01:00:00Z",
          },
          customer: { id: "u1", full_name: "Maly Sok" },
          items: [
            {
              item_name: "Fish Amok",
              unit_price: "4.00",
              quantity: 2,
              line_total: "9.00",
              preparation_status: "preparing",
              special_instructions: "No cilantro",
              modifiers: [
                { name: "Extra coconut cream", additional_price: "0.25" },
                { name: "Extra rice", additional_price: "0.25" },
              ],
            },
            {
              item_name: "Khmer Iced Coffee",
              unit_price: "1.00",
              quantity: 1,
              line_total: "1.00",
              preparation_status: "pending",
              special_instructions: null,
              modifiers: [],
            },
          ],
        },
      };
    },
    onStateChange: (s) => states.push(s),
  });

  const finalState = await controller.load({
    branchId: BRANCH_A1,
    orderId: ORDER_1,
    restaurantId: REST_A,
    accessibleBranches: BRANCHES,
    loadedOrders: LOADED_ORDERS,
  });

  assert.equal(states[0].status, "loading");
  assert.equal(finalState.status, "ready");
  const html = renderOrderDetailsHtml(finalState);
  assert.match(html, /#GS-BKK1-0001/);
  assert.match(html, /Maly Sok/);
  assert.match(html, /Less spicy/);
  assert.match(html, /Fish Amok/);
  assert.match(html, /Extra coconut cream/);
  assert.match(html, /Extra rice/);
  assert.match(html, /No cilantro/);
  assert.match(html, /Khmer Iced Coffee/);
  assert.doesNotMatch(html, /Note: null/);
});

test("omits customer note and special instructions when absent", async () => {
  const controller = createOrderDetailsController({
    fetchOrderDetails: async () => ({
      ok: true,
      status: 200,
      data: {
        success: true,
        order: { id: ORDER_1, order_number: "ORD-1", order_type: "pickup", status: "placed", currency: "USD", subtotal: "5.00", total: "5.00", customer_note: null },
        customer: { full_name: "Dara" },
        items: [{ item_name: "Tea", unit_price: "5.00", quantity: 1, line_total: "5.00", special_instructions: null, modifiers: [] }],
      },
    }),
  });
  const state = await controller.load({ branchId: BRANCH_A1, orderId: ORDER_1, accessibleBranches: BRANCHES, loadedOrders: LOADED_ORDERS });
  const html = renderOrderDetailsHtml(state);
  assert.doesNotMatch(html, /Customer note/);
  assert.doesNotMatch(html, /Note:/);
});

test("handles loading, 401, 403, 404, and network errors without mock fallback", async () => {
  assert.match(renderOrderDetailsHtml({ status: "loading", details: null }), /Loading order details/);

  let unauthCalls = 0;
  const c401 = createOrderDetailsController({
    fetchOrderDetails: async () => ({ ok: false, status: 401, error: { message: "Expired" } }),
    onUnauthenticated: () => { unauthCalls += 1; },
  });
  const s401 = await c401.load({ branchId: BRANCH_A1, orderId: ORDER_1, accessibleBranches: BRANCHES, loadedOrders: LOADED_ORDERS });
  assert.equal(s401.status, "unauthenticated");
  assert.equal(unauthCalls, 1);

  const c403 = createOrderDetailsController({
    fetchOrderDetails: async () => ({ ok: false, status: 403, error: { message: "Forbidden" } }),
  });
  const s403 = await c403.load({ branchId: BRANCH_A1, orderId: ORDER_1, accessibleBranches: BRANCHES, loadedOrders: LOADED_ORDERS });
  assert.equal(s403.status, "forbidden");
  assert.match(renderOrderDetailsHtml(s403), /Access denied/);

  const c404 = createOrderDetailsController({
    fetchOrderDetails: async () => assert.fail("unlisted order must not be fetched"),
  });
  const s404 = await c404.load({ branchId: BRANCH_A1, orderId: "e0000000-0000-4000-8000-000000000099", accessibleBranches: BRANCHES, loadedOrders: LOADED_ORDERS });
  assert.equal(s404.status, "not_found");
  assert.match(renderOrderDetailsHtml(s404), /Order not found/);

  const cErr = createOrderDetailsController({
    fetchOrderDetails: async () => ({ ok: false, status: 0, error: { message: "Network down" } }),
  });
  const sErr = await cErr.load({ branchId: BRANCH_A1, orderId: ORDER_1, accessibleBranches: BRANCHES, loadedOrders: LOADED_ORDERS });
  const errHtml = renderOrderDetailsHtml(sErr);
  assert.match(errHtml, /Unable to load order details/);
  assert.match(errHtml, /Network down/);
});

test("switching orders and closing modal cancels in-flight requests and clears details", async () => {
  const resolvers = new Map();
  const signals = [];
  const controller = createOrderDetailsController({
    fetchOrderDetails: (branchId, orderId, opts) => {
      signals.push(opts.signal);
      return new Promise((resolve) => { resolvers.set(orderId, resolve); });
    },
  });

  const p1 = controller.load({ branchId: BRANCH_A1, orderId: ORDER_1, accessibleBranches: BRANCHES, loadedOrders: LOADED_ORDERS });
  const p2 = controller.load({ branchId: BRANCH_A1, orderId: ORDER_2, accessibleBranches: BRANCHES, loadedOrders: LOADED_ORDERS });
  assert.equal(signals[0].aborted, true);
  assert.equal(controller.getState().orderId, ORDER_2);

  resolvers.get(ORDER_2)({
    ok: true,
    status: 200,
    data: { success: true, order: { id: ORDER_2, order_number: "ORD-2", currency: "USD", subtotal: "2.00", total: "2.00" }, customer: { full_name: "B" }, items: [] },
  });
  await p2;
  assert.equal(controller.getState().details.order.order_number, "ORD-2");

  resolvers.get(ORDER_1)({
    ok: true,
    status: 200,
    data: { success: true, order: { id: ORDER_1, order_number: "ORD-STALE", currency: "USD", subtotal: "1.00", total: "1.00" }, customer: { full_name: "A" }, items: [] },
  });
  await p1;
  assert.equal(controller.getState().details.order.order_number, "ORD-2");

  // Closing modal or switching branch clears details and aborts any new in-flight request
  const p3 = controller.load({ branchId: BRANCH_A1, orderId: ORDER_1, accessibleBranches: BRANCHES, loadedOrders: LOADED_ORDERS });
  controller.clear();
  assert.equal(signals[2].aborted, true);
  assert.equal(controller.getState().status, "idle");
  assert.equal(controller.getState().details, null);
  resolvers.get(ORDER_1)({ ok: false, status: 0, aborted: true });
  await p3;
  assert.equal(controller.getState().status, "idle");
});
