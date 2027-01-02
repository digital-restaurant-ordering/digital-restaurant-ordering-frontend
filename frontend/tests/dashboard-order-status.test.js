import test from "node:test";
import assert from "node:assert/strict";
import {
  createOrderDetailsController,
  createOrderStatusController,
  createOrdersController,
  getAllowedOrderTransitions,
  getOrderTransitionFromClick,
  renderOrderDetailsHtml,
  renderOrdersHtml,
} from "../src/pages/admin/orders-controller.js";

const REST_A = "10000000-0000-4000-8000-000000000001";
const BRANCH_A1 = "20000000-0000-4000-8000-000000000001";
const BRANCH_A2 = "20000000-0000-4000-8000-000000000002";
const ORDER_1 = "e0000000-0000-4000-8000-000000000001";
const BRANCHES = [{ id: BRANCH_A1, restaurant_id: REST_A, name: "Boeung Keng Kang" }];
const ADMIN_MEMBERSHIP = [{ restaurant_id: REST_A, branch_id: null, role: "admin", status: "active" }];
const MANAGER_MEMBERSHIP = [{ restaurant_id: REST_A, branch_id: BRANCH_A1, role: "manager", status: "active" }];
const COOK_MEMBERSHIP = [{ restaurant_id: REST_A, branch_id: BRANCH_A1, role: "cook", status: "active" }];
const CUSTOMER_MEMBERSHIP = [{ restaurant_id: REST_A, branch_id: BRANCH_A1, role: "customer", status: "active" }];
const NULL_MANAGER = [{ restaurant_id: REST_A, branch_id: null, role: "manager", status: "active" }];

test("computes exact backend-allowed transitions by status and role", () => {
  assert.deepEqual(getAllowedOrderTransitions("placed", ADMIN_MEMBERSHIP, REST_A, BRANCH_A1), ["accepted", "canceled"]);
  assert.deepEqual(getAllowedOrderTransitions("accepted", MANAGER_MEMBERSHIP, REST_A, BRANCH_A1), ["preparing", "canceled"]);
  assert.deepEqual(getAllowedOrderTransitions("preparing", COOK_MEMBERSHIP, REST_A, BRANCH_A1), ["ready", "canceled"]);
  assert.deepEqual(getAllowedOrderTransitions("placed", COOK_MEMBERSHIP, REST_A, BRANCH_A1), ["canceled"]);
  assert.deepEqual(getAllowedOrderTransitions("ready", COOK_MEMBERSHIP, REST_A, BRANCH_A1), ["canceled"]);
  assert.deepEqual(getAllowedOrderTransitions("completed", ADMIN_MEMBERSHIP, REST_A, BRANCH_A1), []);
  assert.deepEqual(getAllowedOrderTransitions("canceled", ADMIN_MEMBERSHIP, REST_A, BRANCH_A1), []);
  assert.deepEqual(getAllowedOrderTransitions("refunded", ADMIN_MEMBERSHIP, REST_A, BRANCH_A1), []);
  assert.deepEqual(getAllowedOrderTransitions("placed", CUSTOMER_MEMBERSHIP, REST_A, BRANCH_A1), []);
  assert.deepEqual(getAllowedOrderTransitions("placed", NULL_MANAGER, REST_A, BRANCH_A1), []);
});

test("rendered Accept and Cancel buttons delegate to status updates with their order and transition", async () => {
  const html = renderOrdersHtml({
    status: "ready",
    branchId: BRANCH_A1,
    limit: 20,
    offset: 0,
    total: 1,
    orders: [{ id: ORDER_1, branch_id: BRANCH_A1, order_number: "ORD-1", status: "placed" }],
  }, { memberships: ADMIN_MEMBERSHIP, restaurantId: REST_A });
  assert.match(html, new RegExp(`data-order-transition="${ORDER_1}" data-next-status="accepted"`));
  assert.match(html, new RegExp(`data-order-transition="${ORDER_1}" data-next-status="canceled"`));

  const calls = [];
  let order = { id: ORDER_1, branch_id: BRANCH_A1, status: "placed" };
  const statusController = createOrderStatusController({
    updateStatus: async (orderId, body) => {
      calls.push({ orderId, body });
      order = { ...order, status: body.status };
      return { ok: true, status: 200, data: { success: true, order } };
    },
  });
  for (const nextStatus of ["accepted", "canceled"]) {
    const event = { target: { closest: (selector) => {
      assert.equal(selector, "[data-order-transition]");
      return { dataset: { orderTransition: ORDER_1, nextStatus } };
    } } };
    const transition = getOrderTransitionFromClick(event);
    assert.deepEqual(transition, { orderId: ORDER_1, nextStatus });
    const result = await statusController.transition({
      ...transition,
      branchId: BRANCH_A1,
      restaurantId: REST_A,
      accessibleBranches: BRANCHES,
      loadedOrders: [order],
      memberships: ADMIN_MEMBERSHIP,
    });
    assert.equal(result.ok, true);
  }
  assert.deepEqual(calls, [
    { orderId: ORDER_1, body: { status: "accepted", note: null } },
    { orderId: ORDER_1, body: { status: "canceled", note: null } },
  ]);
});

test("updates order list and open detail modal only after backend success", async () => {
  const ordersCtrl = createOrdersController({
    fetchOrders: async () => ({
      ok: true,
      status: 200,
      data: {
        success: true,
        orders: [{ id: ORDER_1, branch_id: BRANCH_A1, order_number: "ORD-1", order_type: "pickup", status: "placed", currency: "USD", total: "5.00", customer_name: "Maly", created_at: "2026-12-24T01:00:00Z" }],
        pagination: { limit: 20, offset: 0, total: 1 },
      },
    }),
  });
  await ordersCtrl.load({ branchId: BRANCH_A1, restaurantId: REST_A, accessibleBranches: BRANCHES });

  const detailsCtrl = createOrderDetailsController({
    fetchOrderDetails: async () => ({
      ok: true,
      status: 200,
      data: {
        success: true,
        order: { id: ORDER_1, branch_id: BRANCH_A1, order_number: "ORD-1", order_type: "pickup", status: "placed", currency: "USD", subtotal: "5.00", total: "5.00" },
        customer: { full_name: "Maly" },
        items: [],
      },
    }),
  });
  await detailsCtrl.load({ branchId: BRANCH_A1, orderId: ORDER_1, restaurantId: REST_A, accessibleBranches: BRANCHES, loadedOrders: ordersCtrl.getState().orders });

  let resolvePatch;
  const statusCtrl = createOrderStatusController({
    updateStatus: () => new Promise((resolve) => { resolvePatch = resolve; }),
    onSuccess: (updated) => {
      ordersCtrl.applyOrderUpdate(updated);
      detailsCtrl.applyOrderUpdate(updated);
    },
  });

  const pending = statusCtrl.transition({
    orderId: ORDER_1,
    nextStatus: "accepted",
    branchId: BRANCH_A1,
    restaurantId: REST_A,
    accessibleBranches: BRANCHES,
    loadedOrders: ordersCtrl.getState().orders,
    memberships: MANAGER_MEMBERSHIP,
  });

  // Before backend resolves: status is unchanged and duplicate submission is blocked
  assert.equal(statusCtrl.isPending(ORDER_1), true);
  assert.equal(ordersCtrl.getState().orders[0].status, "placed");
  const dup = await statusCtrl.transition({
    orderId: ORDER_1,
    nextStatus: "accepted",
    branchId: BRANCH_A1,
    restaurantId: REST_A,
    accessibleBranches: BRANCHES,
    loadedOrders: ordersCtrl.getState().orders,
    memberships: MANAGER_MEMBERSHIP,
  });
  assert.equal(dup.duplicate, true);

  resolvePatch({
    ok: true,
    status: 200,
    data: { success: true, order: { id: ORDER_1, branch_id: BRANCH_A1, order_number: "ORD-1", status: "accepted", updated_at: "2026-12-24T01:05:00Z" } },
  });
  const res = await pending;
  assert.equal(res.ok, true);
  assert.equal(statusCtrl.isPending(ORDER_1), false);
  assert.equal(ordersCtrl.getState().orders[0].status, "accepted");
  assert.equal(detailsCtrl.getState().details.order.status, "accepted");
});

test("rejects invalid transitions, unauthorized roles, wrong branch, and handles 401/403/409/network errors without mutating status", async () => {
  const loadedOrders = [{ id: ORDER_1, branch_id: BRANCH_A1, status: "placed" }];
  const errors = [];
  let unauthCalls = 0;

  const guardCtrl = createOrderStatusController({
    updateStatus: async () => assert.fail("invalid client-side guard cases must not call API"),
    onError: (e) => errors.push(e),
  });

  // Invalid transition (skipping accepted -> ready)
  const invalidRes = await guardCtrl.transition({
    orderId: ORDER_1, nextStatus: "ready", branchId: BRANCH_A1, restaurantId: REST_A,
    accessibleBranches: BRANCHES, loadedOrders, memberships: ADMIN_MEMBERSHIP,
  });
  assert.equal(invalidRes.status, 409);

  // Unauthorized role (customer)
  const custRes = await guardCtrl.transition({
    orderId: ORDER_1, nextStatus: "accepted", branchId: BRANCH_A1, restaurantId: REST_A,
    accessibleBranches: BRANCHES, loadedOrders, memberships: CUSTOMER_MEMBERSHIP,
  });
  assert.equal(custRes.status, 409);

  // Wrong branch
  const wrongBranchRes = await guardCtrl.transition({
    orderId: ORDER_1, nextStatus: "accepted", branchId: BRANCH_A2, restaurantId: REST_A,
    accessibleBranches: BRANCHES, loadedOrders, memberships: ADMIN_MEMBERSHIP,
  });
  assert.equal(wrongBranchRes.status, 403);

  // Backend 401, 403, 409, network failure
  for (const status of [401, 403, 409, 0]) {
    const apiCtrl = createOrderStatusController({
      updateStatus: async () => ({ ok: false, status, error: { message: `Err ${status}` } }),
      onUnauthenticated: () => { unauthCalls += 1; },
      onError: (e) => errors.push(e),
    });
    const out = await apiCtrl.transition({
      orderId: ORDER_1, nextStatus: "accepted", branchId: BRANCH_A1, restaurantId: REST_A,
      accessibleBranches: BRANCHES, loadedOrders, memberships: ADMIN_MEMBERSHIP,
    });
    assert.equal(out.ok, false);
    assert.equal(loadedOrders[0].status, "placed");
  }
  assert.equal(unauthCalls, 1);
  assert.equal(errors.length >= 3, true);
});

test("safely escapes customer-provided text in orders table and details modal", () => {
  const xss = '<script>alert("xss")</script>';
  const ordersHtml = renderOrdersHtml({
    status: "ready",
    branchId: BRANCH_A1,
    limit: 20,
    offset: 0,
    total: 1,
    orders: [{ id: ORDER_1, order_number: "ORD-1", order_type: "pickup", status: "placed", currency: "USD", total: "5.00", customer_name: xss, created_at: "2026-12-24T01:00:00Z" }],
  }, { memberships: ADMIN_MEMBERSHIP, restaurantId: REST_A });
  assert.doesNotMatch(ordersHtml, /<script>/);
  assert.match(ordersHtml, /&lt;script&gt;/);

  const detailsHtml = renderOrderDetailsHtml({
    status: "ready",
    branchId: BRANCH_A1,
    details: {
      order: { id: ORDER_1, order_number: "ORD-1", order_type: "pickup", status: "placed", currency: "USD", subtotal: "5.00", total: "5.00", customer_note: xss },
      customer: { full_name: xss },
      items: [{ item_name: xss, unit_price: "5.00", quantity: 1, line_total: "5.00", special_instructions: xss, modifiers: [{ name: xss, additional_price: "0.00" }] }],
    },
  }, { memberships: ADMIN_MEMBERSHIP, restaurantId: REST_A });
  assert.doesNotMatch(detailsHtml, /<script>/);
  assert.match(detailsHtml, /&lt;script&gt;/);
});
