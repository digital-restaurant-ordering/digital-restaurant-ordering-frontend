
import test from "node:test";
import assert from "node:assert/strict";

import { checkoutButtonHtml } from "../src/pages/customer/cart.js";
import {
  buildCreateOrderPayload,
  createCheckoutController,
  renderCheckoutHtml,
} from "../src/pages/customer/checkout-controller.js";
import { createAbaPaymentService } from "../src/services/aba-payment.service.js";
import { stepperHtml } from "../src/components/customer/stepper.js";

const BRANCH_ID = "20000000-0000-4000-8000-000000000001";
const DISH_ID = "60000000-0000-4000-8000-000000000001";
const MOD_ID = "80000000-0000-4000-8000-000000000001";
const TABLE_ID = "90000000-0000-4000-8000-000000000001";

const validItems = [
  {
    dishId: DISH_ID,
    name: "Fish Amok",
    price: 4.0,
    currency: "USD",
    quantity: 1,
    modifiers: [],
  },
];

const validatedCart = {
  branchId: BRANCH_ID,
  branchName: "BKK1",
  validationStatus: "validated",
  unavailableItems: [],
  items: validItems,
};

test("checkout button stays disabled until branch and cart validation succeed", () => {
  const disabledHtml = checkoutButtonHtml();
  assert.match(disabledHtml, /id="checkout-btn"/);
  assert.match(disabledHtml, /disabled/);
  assert.match(disabledHtml, /confirm every item's price and availability/i);

  const enabledHtml = checkoutButtonHtml(true);
  assert.match(enabledHtml, /id="checkout-btn"/);
  assert.doesNotMatch(enabledHtml, /disabled/);
});

test("buildCreateOrderPayload validates pickup, delivery, and dine_in contracts", () => {
  const items = [
    {
      dishId: DISH_ID,
      name: "Fish Amok",
      price: 4.0,
      currency: "USD",
      quantity: 2,
      modifiers: [{ id: MOD_ID, name: "Extra coconut" }],
    },
  ];

  const pickup = buildCreateOrderPayload({
    branchId: BRANCH_ID,
    orderType: "pickup",
    customerNote: "Less spicy",
    items,
  });

  assert.equal(pickup.ok, true);
  assert.deepEqual(pickup.payload, {
    branch_id: BRANCH_ID,
    order_type: "pickup",
    table_id: null,
    delivery_address: null,
    customer_note: "Less spicy",
    items: [
      {
        menu_item_id: DISH_ID,
        quantity: 2,
        modifier_ids: [MOD_ID],
      },
    ],
  });

  const missingDelivery = buildCreateOrderPayload({
    branchId: BRANCH_ID,
    orderType: "delivery",
    deliveryAddress: "  ",
    items,
  });
  assert.equal(missingDelivery.ok, false);

  const validDelivery = buildCreateOrderPayload({
    branchId: BRANCH_ID,
    orderType: "delivery",
    deliveryAddress: "House 12",
    items,
  });
  assert.equal(validDelivery.ok, true);
  assert.equal(validDelivery.payload.delivery_address, "House 12");

  const missingTable = buildCreateOrderPayload({
    branchId: BRANCH_ID,
    orderType: "dine_in",
    tableId: "bad",
    items,
  });
  assert.equal(missingTable.ok, false);

  const validDineIn = buildCreateOrderPayload({
    branchId: BRANCH_ID,
    orderType: "dine_in",
    tableId: TABLE_ID,
    items,
  });
  assert.equal(validDineIn.ok, true);
  assert.equal(validDineIn.payload.table_id, TABLE_ID);
});

test("checkout controller submits an order, prevents duplicate submission, and renders backend totals", async () => {
  let resolveSubmit;
  let cleared = 0;

  const controller = createCheckoutController({
    submitOrder: () =>
      new Promise((resolve) => {
        resolveSubmit = resolve;
      }),
    paymentService: createAbaPaymentService(),
    onOrderCreated: () => {
      cleared += 1;
    },
  });

  const p1 = controller.placeOrder({
    branchId: BRANCH_ID,
    orderType: "pickup",
    items: validItems,
  });

  assert.equal(controller.getState().submitting, true);

  const duplicate = await controller.placeOrder({
    branchId: BRANCH_ID,
    orderType: "pickup",
    items: validItems,
  });
  assert.equal(duplicate.duplicate, true);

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
        items: [
          {
            item_name: "Fish Amok",
            unit_price: "4.00",
            quantity: 1,
            line_total: "4.00",
          },
        ],
      },
    },
  });

  const result = await p1;

  assert.equal(result.ok, true);
  assert.equal(cleared, 1);
  assert.equal(controller.getState().status, "placed");

  const html = renderCheckoutHtml({
    state: controller.getState(),
    cart: { branchId: BRANCH_ID, branchName: "BKK1", items: [] },
    restaurantName: "Golden Spoon",
    paymentCapabilities: controller.getPaymentCapabilities(),
  });

  assert.match(html, /Order #ORD-123 Placed/);
  assert.match(html, /Order Placed/);
  assert.match(html, /1×&nbsp;Fish Amok/);
  assert.match(html, /\$4\.40/);
  assert.match(html, /Summary &amp; Payment/);
  assert.match(html, /Pending confirmation/);
  assert.match(html, /ABA Bank Cambodia/);
  assert.match(html, /id="aba-pay-btn" disabled/);

  const editingHtml = renderCheckoutHtml({
    state: { status: "editing", submitting: false, order: null, errorMessage: "" },
    cart: validatedCart,
    restaurantName: "Golden Spoon",
    customerNote: null,
    paymentCapabilities: controller.getPaymentCapabilities(),
  });
  assert.match(editingHtml, /1×&nbsp;Fish Amok/);
  assert.match(editingHtml, /Pay with ABA Bank \(Disabled\)/);
  assert.doesNotMatch(editingHtml, />null<\/textarea>/);

  const paidHtml = renderCheckoutHtml({
    state: {
      ...controller.getState(),
      order: { ...controller.getState().order, status: "accepted", payment_status: "paid" },
    },
    cart: { branchId: BRANCH_ID, branchName: "BKK1", items: [] },
    restaurantName: "Golden Spoon",
    paymentCapabilities: controller.getPaymentCapabilities(),
  });
  assert.match(paidHtml, /Accepted/);
  assert.match(paidHtml, />Paid</);

  const step1 = stepperHtml(1);
  assert.match(step1, /is-current[^>]*>[\s\S]*Checkout & Payment/);
  const step2 = stepperHtml(2);
  assert.match(step2, /is-done[^>]*>[\s\S]*Checkout & Payment/);
  assert.match(step2, /is-current[^>]*>[\s\S]*Order Confirmation/);
});

test("checkout controller preserves cart on authentication and API failures", async () => {
  let unauthenticatedCount = 0;
  let cleared = 0;

  const controller = createCheckoutController({
    submitOrder: async () => ({
      ok: false,
      status: 401,
      error: { message: "Sign in required" },
    }),
    onOrderCreated: () => {
      cleared += 1;
    },
    onUnauthenticated: () => {
      unauthenticatedCount += 1;
    },
  });

  const result = await controller.placeOrder({
    branchId: BRANCH_ID,
    orderType: "pickup",
    items: validItems,
  });

  assert.equal(result.ok, false);
  assert.equal(unauthenticatedCount, 1);
  assert.equal(cleared, 0);
  assert.equal(controller.getState().submitting, false);
});

test("rejects invalid and duplicate modifier IDs", () => {
  const invalidModifier = buildCreateOrderPayload({
    branchId: BRANCH_ID,
    orderType: "pickup",
    items: [
      {
        dishId: DISH_ID,
        quantity: 1,
        modifiers: [{ id: "not-a-uuid", name: "Bad" }],
      },
    ],
  });

  assert.equal(invalidModifier.ok, false);
  assert.match(invalidModifier.message, /invalid ID/i);

  const duplicateModifier = buildCreateOrderPayload({
    branchId: BRANCH_ID,
    orderType: "pickup",
    items: [
      {
        dishId: DISH_ID,
        quantity: 1,
        modifiers: [{ id: MOD_ID }, { id: MOD_ID }],
      },
    ],
  });

  assert.equal(duplicateModifier.ok, false);
  assert.match(duplicateModifier.message, /Duplicate modifiers/i);
});

test("does not retry uncertain network failures and blocks duplicate orders after placement", async () => {
  let submitCalls = 0;
  let cleared = 0;

  const networkController = createCheckoutController({
    submitOrder: async () => {
      submitCalls += 1;
      return {
        ok: false,
        status: 0,
        error: { message: "Network timeout" },
      };
    },
    onOrderCreated: () => {
      cleared += 1;
    },
  });

  const networkResult = await networkController.placeOrder({
    branchId: BRANCH_ID,
    orderType: "pickup",
    items: validItems,
  });

  assert.equal(networkResult.ok, false);
  assert.equal(networkResult.status, 0);
  assert.equal(submitCalls, 1);
  assert.equal(cleared, 0);

  assert.match(
    networkController.getState().errorMessage,
    /cart was preserved/i
  );

  const preCheckoutHtml = renderCheckoutHtml({
    state: networkController.getState(),
    cart: validatedCart,
    restaurantName: "Golden Spoon",
  });

  assert.match(preCheckoutHtml, /Estimated subtotal/);
  assert.match(preCheckoutHtml, /calculated by the backend/i);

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
          items: [
            {
              item_name: "Fish Amok",
              unit_price: "5.00",
              quantity: 1,
              line_total: "5.00",
            },
          ],
        },
      },
    }),
    onOrderCreated: () => {
      cleared += 1;
    },
  });

  await placedController.placeOrder({
    branchId: BRANCH_ID,
    orderType: "pickup",
    items: validItems,
  });

  const duplicate = await placedController.placeOrder({
    branchId: BRANCH_ID,
    orderType: "pickup",
    items: validItems,
  });

  assert.equal(duplicate.duplicate, true);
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
