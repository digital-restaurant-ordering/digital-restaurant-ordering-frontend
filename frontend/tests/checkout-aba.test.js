import test from "node:test";
import assert from "node:assert/strict";
import { checkoutButtonHtml } from "../src/pages/customer/cart.js";
import { buildCreateOrderPayload, createCheckoutController, renderCheckoutHtml } from "../src/pages/customer/checkout-controller.js";
import { ABA_PAYMENT_STATUS, createAbaPaymentService, getPaymentStatusLabel } from "../src/services/aba-payment.service.js";

const BRANCH_ID = "20000000-0000-4000-8000-000000000001";
const DISH_ID = "60000000-0000-4000-8000-000000000001";
const MOD_ID = "80000000-0000-4000-8000-000000000001";
const TABLE_ID = "90000000-0000-4000-8000-000000000001";

test("Proceed to Checkout button is enabled now that checkout route exists", () => {
  const html = checkoutButtonHtml();
  assert.match(html, /id="checkout-btn"/);
  assert.doesNotMatch(html, /disabled/);
});

test("buildCreateOrderPayload validates pickup, delivery, and dine_in contracts", () => {
  const items = [{ dishId: DISH_ID, name: "Fish Amok", price: 4.0, currency: "USD", quantity: 2, modifiers: [{ id: MOD_ID, name: "Extra coconut" }] }];

  const pickup = buildCreateOrderPayload({ branchId: BRANCH_ID, orderType: "pickup", customerNote: "Less spicy", items });
  assert.equal(pickup.ok, true);
  assert.deepEqual(pickup.payload, {
    branch_id: BRANCH_ID,
    order_type: "pickup",
    table_id: null,
    delivery_address: null,
    customer_note: "Less spicy",
    items: [{ menu_item_id: DISH_ID, quantity: 2, modifier_ids: [MOD_ID] }],
  });

  const missingDelivery = buildCreateOrderPayload({ branchId: BRANCH_ID, orderType: "delivery", deliveryAddress: "  ", items });
  assert.equal(missingDelivery.ok, false);

  const validDelivery = buildCreateOrderPayload({ branchId: BRANCH_ID, orderType: "delivery", deliveryAddress: "House 12", items });
  assert.equal(validDelivery.ok, true);
  assert.equal(validDelivery.payload.delivery_address, "House 12");

  const missingTable = buildCreateOrderPayload({ branchId: BRANCH_ID, orderType: "dine_in", tableId: "bad", items });
  assert.equal(missingTable.ok, false);

  const validDineIn = buildCreateOrderPayload({ branchId: BRANCH_ID, orderType: "dine_in", tableId: TABLE_ID, items });
  assert.equal(validDineIn.ok, true);
  assert.equal(validDineIn.payload.table_id, TABLE_ID);
});

test("checkout controller submits POST /orders, prevents duplicates, and renders awaiting ABA state", async () => {
  let resolveSubmit;
  let cleared = 0;
  const controller = createCheckoutController({
    submitOrder: () => new Promise((resolve) => { resolveSubmit = resolve; }),
    paymentService: createAbaPaymentService(),
    onOrderCreated: () => { cleared += 1; },
  });

  const items = [{ dishId: DISH_ID, name: "Fish Amok", price: 4.0, currency: "USD", quantity: 1, modifiers: [] }];
  const p1 = controller.placeOrder({ branchId: BRANCH_ID, orderType: "pickup", items });
  assert.equal(controller.getState().submitting, true);

  const dup = await controller.placeOrder({ branchId: BRANCH_ID, orderType: "pickup", items });
  assert.equal(dup.duplicate, true);

  resolveSubmit({
    ok: true,
    status: 201,
    data: {
      success: true,
      order: {
        id: "e0000000-0000-4000-8000-000000000001",
        branch_id: BRANCH_ID,
        order_number: "ORD-123",
        order_type: "pickup",
        status: "placed",
        currency: "USD",
        subtotal: "4.00",
        tax_amount: "0.40",
        service_charge: "0.00",
        discount_amount: "0.00",
        total: "4.40",
        items: [{ item_name: "Fish Amok", unit_price: "4.00", quantity: 1, line_total: "4.00" }],
      },
    },
  });
  const res = await p1;
  assert.equal(res.ok, true);
  assert.equal(cleared, 1);

  const html = renderCheckoutHtml({
    state: controller.getState(),
    cart: { branchId: BRANCH_ID, branchName: "BKK1", items: [] },
    restaurantName: "Golden Spoon",
    paymentCapabilities: controller.getPaymentCapabilities(),
  });
  assert.match(html, /Order #ORD-123 Placed/);
  assert.match(html, /\$4\.40/);
  assert.match(html, /Pending confirmation/);
  assert.match(html, /ABA Bank Cambodia/);
  assert.match(html, /id="aba-pay-btn" disabled/);
});

test("checkout controller preserves cart on 401 and API failures", async () => {
  let unauthCount = 0;
  let cleared = 0;
  const controller = createCheckoutController({
    submitOrder: async () => ({ ok: false, status: 401, error: { message: "Sign in required" } }),
    onOrderCreated: () => { cleared += 1; },
    onUnauthenticated: () => { unauthCount += 1; },
  });
  const items = [{ dishId: DISH_ID, name: "Fish Amok", price: 4.0, currency: "USD", quantity: 1 }];
  const res = await controller.placeOrder({ branchId: BRANCH_ID, orderType: "pickup", items });
  assert.equal(res.ok, false);
  assert.equal(unauthCount, 1);
  assert.equal(cleared, 0);
});

test("ABA payment service stays disabled and supports pending, paid, failed, and expired statuses", async () => {
  const aba = createAbaPaymentService();
  const caps = aba.getCapabilities();
  assert.equal(caps.configured, false);
  assert.equal(caps.provider, "ABA Bank Cambodia");
  assert.deepEqual(caps.supportedStatuses, ["pending", "paid", "failed", "expired"]);

  assert.equal(getPaymentStatusLabel(ABA_PAYMENT_STATUS.PENDING), "Pending confirmation");
  assert.equal(getPaymentStatusLabel(ABA_PAYMENT_STATUS.PAID), "Paid");
  assert.equal(getPaymentStatusLabel(ABA_PAYMENT_STATUS.FAILED), "Payment failed");
  assert.equal(getPaymentStatusLabel(ABA_PAYMENT_STATUS.EXPIRED), "Payment expired");

  const initRes = await aba.initiatePayment({ orderId: "o1" });
  assert.equal(initRes.ok, false);
  assert.equal(initRes.status, 501);
  assert.equal(initRes.paymentStatus, "pending");
});

test("rejects invalid and duplicate modifier IDs instead of silently filtering them out", () => {
  const invalidMod = buildCreateOrderPayload({
    branchId: BRANCH_ID,
    orderType: "pickup",
    items: [{ dishId: DISH_ID, quantity: 1, modifiers: [{ id: "not-a-uuid", name: "Bad" }] }],
  });
  assert.equal(invalidMod.ok, false);
  assert.match(invalidMod.message, /invalid ID/i);

  const dupMod = buildCreateOrderPayload({
    branchId: BRANCH_ID,
    orderType: "pickup",
    items: [{ dishId: DISH_ID, quantity: 1, modifiers: [{ id: MOD_ID }, { id: MOD_ID }] }],
  });
  assert.equal(dupMod.ok, false);
  assert.match(dupMod.message, /Duplicate modifiers/i);
});

test("does not retry after uncertain network failure, preserves cart, and blocks post-placement duplicate submit", async () => {
  let submitCalls = 0;
  let cleared = 0;
  const networkController = createCheckoutController({
    submitOrder: async () => {
      submitCalls += 1;
      return { ok: false, status: 0, error: { message: "Network timeout" } };
    },
    onOrderCreated: () => { cleared += 1; },
  });

  const items = [{ dishId: DISH_ID, name: "Fish Amok", price: 4.0, currency: "USD", quantity: 1 }];
  const netRes = await networkController.placeOrder({ branchId: BRANCH_ID, orderType: "pickup", items });
  assert.equal(netRes.ok, false);
  assert.equal(netRes.status, 0);
  assert.equal(submitCalls, 1);
  assert.equal(cleared, 0);
  assert.match(networkController.getState().errorMessage, /cart was preserved/i);

  // Pre-submit HTML clearly treats subtotal as an estimate
  const preHtml = renderCheckoutHtml({
    state: networkController.getState(),
    cart: { branchId: BRANCH_ID, branchName: "BKK1", items },
    restaurantName: "Golden Spoon",
  });
  assert.match(preHtml, /Estimated subtotal/);
  assert.match(preHtml, /calculated by the backend/i);

  // Backend-authoritative totals override client estimate, and post-placement re-submit is blocked
  const placedController = createCheckoutController({
    submitOrder: async () => ({
      ok: true,
      status: 201,
      data: {
        success: true,
        order: {
          id: "o1",
          order_number: "ORD-999",
          order_type: "pickup",
          status: "placed",
          currency: "USD",
          subtotal: "5.00",
          tax_amount: "0.50",
          service_charge: "0.25",
          discount_amount: "0.75",
          total: "5.00",
          items: [{ item_name: "Fish Amok", unit_price: "5.00", quantity: 1, line_total: "5.00" }],
        },
      },
    }),
    onOrderCreated: () => { cleared += 1; },
  });
  await placedController.placeOrder({ branchId: BRANCH_ID, orderType: "pickup", items });
  const postDup = await placedController.placeOrder({ branchId: BRANCH_ID, orderType: "pickup", items });
  assert.equal(postDup.duplicate, true);
  assert.equal(cleared, 1);
  const placedHtml = renderCheckoutHtml({
    state: placedController.getState(),
    cart: { branchId: BRANCH_ID, branchName: "BKK1", items: [] },
    restaurantName: "Golden Spoon",
  });
  assert.match(placedHtml, /\$0\.50/);
  assert.match(placedHtml, /\$0\.25/);
  assert.match(placedHtml, /\$0\.75/);
  assert.match(placedHtml, /\$5\.00/);
});
