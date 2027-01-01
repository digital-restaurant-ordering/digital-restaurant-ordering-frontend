
import test from "node:test";
import assert from "node:assert/strict";

import { checkoutButtonHtml } from "../src/pages/customer/cart.js";
import {
  buildCreateOrderPayload,
  checkoutPaymentRecoveryKey,
  createCheckoutController,
  paymentRecoveryBelongsTo,
  renderCheckoutHtml,
} from "../src/pages/customer/checkout-controller.js";
import { createAbaPaymentService } from "../src/services/aba-payment.service.js";
import { createApiClient } from "../src/services/api-client.js";
import { createPaymentApi } from "../src/services/payment.service.js";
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

const sharedQr = {
  image_url: "/assets/shared-qr.png",
  account_name: "Platform Account",
};

function abaPaymentStub({ qr = sharedQr, paymentStatus = "pending" } = {}) {
  return {
    getSharedAbaQr: async () => qr
      ? { ok: true, status: 200, data: { success: true, aba_qr: qr }, error: null }
      : { ok: true, status: 200, data: { success: true, aba_qr: null }, error: null },
  };
}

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
    recordPayment: async (orderId, options) => ({
      ok: true,
      status: 201,
      data: {
        success: true,
        payment: {
          id: "payment-1",
          order_id: orderId,
          amount: "4.40",
          currency: "USD",
          payment_method: options.paymentMethod,
          status: "pending",
          transaction_reference: options.transactionReference || null,
        },
      },
      error: null,
    }),
    paymentService: abaPaymentStub(),
    onPaymentSucceeded: () => {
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
    paymentMethod: "aba_qr",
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
  assert.match(html, /Shared ABA KHQR|shared platform QR/i);

  const editingHtml = renderCheckoutHtml({
    state: { status: "editing", submitting: false, order: null, errorMessage: "" },
    cart: validatedCart,
    restaurantName: "Golden Spoon",
    customerNote: null,
    paymentCapabilities: controller.getPaymentCapabilities(),
  });
  assert.match(editingHtml, /1×&nbsp;Fish Amok/);
  assert.match(editingHtml, /ABA KHQR/);
  assert.match(editingHtml, /Cash/);
  assert.doesNotMatch(editingHtml, />null<\/textarea>/);

  const paidHtml = renderCheckoutHtml({
    state: {
      ...controller.getState(),
      order: { ...controller.getState().order, status: "accepted" },
      payment: { status: "paid" },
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
    paymentMethod: "cash",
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
    paymentMethod: "cash",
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
    recordPayment: async (orderId, options) => ({
      ok: true,
      status: 201,
      data: {
        success: true,
        payment: {
          id: "payment-999",
          order_id: orderId,
          status: "pending",
          payment_method: options.paymentMethod,
          amount: "5.00",
          currency: "USD",
        },
      },
      error: null,
    }),
    paymentService: abaPaymentStub(),
    onPaymentSucceeded: () => {
      cleared += 1;
    },
  });

  await placedController.placeOrder({
    branchId: BRANCH_ID,
    orderType: "pickup",
    paymentMethod: "cash",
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

test("ABA QR is retrieved before order creation and missing QR prevents order creation", async () => {
  let qrCalls = 0;
  let orderCalls = 0;
  const controller = createCheckoutController({
    paymentService: {
      getSharedAbaQr: async () => {
        qrCalls += 1;
        return {
          ok: true,
          status: 200,
          data: { success: true, aba_qr: null },
          error: null,
        };
      },
    },
    submitOrder: async () => {
      orderCalls += 1;
      return { ok: true, status: 201, data: { success: true, order: { id: "unexpected" } } };
    },
  });

  const result = await controller.placeOrder({
    branchId: BRANCH_ID,
    orderType: "pickup",
    paymentMethod: "aba_qr",
    items: validItems,
  });

  assert.equal(result.ok, false);
  assert.equal(qrCalls, 1);
  assert.equal(orderCalls, 0);
  assert.match(controller.getState().errorMessage, /Choose Cash/i);
});

test("cash checkout creates the order and pending payment without a transaction reference", async () => {
  const calls = [];
  let cleared = 0;
  const controller = createCheckoutController({
    submitOrder: async (payload) => {
      calls.push({ operation: "order", payload });
      return {
        ok: true,
        status: 201,
        data: {
          success: true,
          order: {
            id: "e0000000-0000-4000-8000-000000000010",
            order_number: "ORD-CASH",
            order_type: "pickup",
            status: "placed",
            currency: "USD",
            subtotal: "4.00",
            tax_amount: "0.40",
            service_charge: "0.00",
            discount_amount: "0.00",
            total: "4.40",
            items: [],
          },
        },
      };
    },
    recordPayment: async (orderId, options) => {
      calls.push({ operation: "payment", orderId, options });
      return {
        ok: true,
        status: 201,
        data: {
          success: true,
          payment: {
            id: "p-cash",
            order_id: orderId,
            amount: "4.40",
            currency: "USD",
            payment_method: "cash",
            status: "pending",
            transaction_reference: null,
          },
        },
        error: null,
      };
    },
    paymentService: abaPaymentStub(),
    onPaymentSucceeded: () => { cleared += 1; },
  });

  const result = await controller.placeOrder({
    branchId: BRANCH_ID,
    orderType: "pickup",
    paymentMethod: "cash",
    transactionReference: "must-not-be-sent",
    items: validItems,
  });

  assert.equal(result.ok, true);
  assert.equal(calls[1].operation, "payment");
  assert.equal(calls[1].orderId, "e0000000-0000-4000-8000-000000000010");
  assert.deepEqual(calls[1].options, { paymentMethod: "cash", transactionReference: null });
  assert.equal(controller.getState().payment.status, "pending");
  assert.equal(cleared, 1);
});

test("payment creation failure preserves the order and retry uses the same order ID", async () => {
  let orderCalls = 0;
  let paymentCalls = 0;
  let cleared = 0;
  let attempts = 0;
  const controller = createCheckoutController({
    submitOrder: async () => {
      orderCalls += 1;
      return {
        ok: true,
        status: 201,
        data: {
          success: true,
          order: {
            id: "e0000000-0000-4000-8000-000000000020",
            order_number: "ORD-RECOVERY",
            status: "placed",
            currency: "USD",
            total: "4.40",
            items: [],
          },
        },
      };
    },
    recordPayment: async (orderId, options) => {
      paymentCalls += 1;
      attempts += 1;
      if (attempts === 1) {
        return { ok: false, status: 409, data: null, error: { message: "Payment setup conflict", status: 409, details: null } };
      }
      return {
        ok: true,
        status: 201,
        data: {
          success: true,
          payment: {
            id: "p-retry",
            order_id: orderId,
            status: "pending",
            payment_method: "cash",
            amount: "4.40",
            currency: "USD",
          },
        },
        error: null,
      };
    },
    paymentService: abaPaymentStub(),
    onPaymentSucceeded: () => { cleared += 1; },
  });

  const first = await controller.placeOrder({
    branchId: BRANCH_ID,
    orderType: "pickup",
    paymentMethod: "cash",
    items: validItems,
  });
  assert.equal(first.ok, false);
  assert.equal(orderCalls, 1);
  assert.equal(paymentCalls, 1);
  assert.equal(controller.getState().createdOrderId, "e0000000-0000-4000-8000-000000000020");
  assert.equal(cleared, 0);

  const retry = await controller.retryPayment({ transactionReference: "" });
  assert.equal(retry.ok, true);
  assert.equal(orderCalls, 1);
  assert.equal(paymentCalls, 2);
  assert.equal(cleared, 1);
  assert.equal(controller.getState().status, "placed");
});

test("existing pending payment attempt is accepted and customer reference does not mark it paid", async () => {
  const controller = createCheckoutController({
    submitOrder: async () => ({
      ok: true,
      status: 201,
      data: {
        success: true,
        order: {
          id: "e0000000-0000-4000-8000-000000000030",
          order_number: "ORD-PENDING",
          status: "placed",
          currency: "USD",
          total: "4.40",
          items: [],
        },
      },
    }),
    recordPayment: async (orderId, options) => ({
      ok: true,
      status: 201,
      data: {
        success: true,
        payment: {
          id: "p-existing",
          order_id: orderId,
          amount: "4.40",
          currency: "USD",
          payment_method: "aba_qr",
          status: "pending",
          transaction_reference: options.transactionReference,
        },
      },
      error: null,
    }),
    paymentService: abaPaymentStub(),
  });

  const result = await controller.placeOrder({
    branchId: BRANCH_ID,
    orderType: "pickup",
    paymentMethod: "aba_qr",
    transactionReference: "customer-screen-ref",
    items: validItems,
  });

  assert.equal(result.ok, true);
  assert.equal(result.payment.status, "pending");
  assert.equal(result.payment.transaction_reference, "customer-screen-ref");
  assert.notEqual(result.payment.status, "paid");
});

test("checkout realtime events refetch backend order and ignore unrelated events", async () => {
  let fetchCalls = 0;
  const controller = createCheckoutController({
    submitOrder: async () => ({
      ok: true,
      status: 201,
      data: {
        success: true,
        order: { id: "e0000000-0000-4000-8000-000000000040", status: "placed", currency: "USD", total: "4.40", items: [] },
      },
    }),
    recordPayment: async (orderId) => ({
      ok: true,
      status: 201,
      data: {
        success: true,
        payment: { id: "p-40", order_id: orderId, status: "pending", payment_method: "cash", amount: "4.40", currency: "USD" },
      },
      error: null,
    }),
    paymentService: abaPaymentStub(),
  });

  await controller.placeOrder({
    branchId: BRANCH_ID,
    orderType: "pickup",
    paymentMethod: "cash",
    items: validItems,
  });

  const unrelated = await controller.handleRealtimeEvent(
    { order_id: "e0000000-0000-4000-8000-000000000099", status: "accepted" },
    async () => { fetchCalls += 1; return { ok: true, data: { success: true, order: {} } }; },
  );
  assert.equal(unrelated.ignored, true);
  assert.equal(fetchCalls, 0);

  const relevant = await controller.handleRealtimeEvent(
    { order_id: "e0000000-0000-4000-8000-000000000040", status: "accepted" },
    async (orderId) => {
      fetchCalls += 1;
      return {
        ok: true,
        status: 200,
        data: {
          success: true,
          order: {
            id: orderId,
            status: "accepted",
            currency: "USD",
            subtotal: "4.00",
            tax_amount: "0.40",
            total: "4.40",
            items: [],
            payment_status: "paid",
            payment: { id: "p-40", status: "paid", payment_method: "cash", amount: "4.40", currency: "USD" },
          },
        },
        error: null,
      };
    },
  );

  assert.equal(relevant.ok, true);
  assert.equal(fetchCalls, 1);
  assert.equal(controller.getState().order.status, "accepted");
  assert.equal(controller.getState().payment.status, "paid");
  assert.equal(controller.getState().paymentStatus, "paid");
});

test("account switch after order creation prevents payment under the new account", async () => {
  let currentUid = "account-a";
  let paymentCalls = 0;
  const orderOptions = [];
  const recoveryStates = [];
  const controller = createCheckoutController({
    getCurrentUid: () => currentUid,
    submitOrder: async (_payload, options) => {
      orderOptions.push(options);
      currentUid = "account-b";
      return {
        ok: true,
        status: 201,
        data: { success: true, order: { id: "order-a", status: "placed", items: [] } },
      };
    },
    recordPayment: async () => {
      paymentCalls += 1;
      return { ok: true, status: 201, data: { success: true, payment: { status: "pending" } } };
    },
    paymentService: abaPaymentStub(),
    onPaymentRecovery: (state) => recoveryStates.push(state),
  });

  assert.equal(controller.bindIdentity("account-a"), true);
  const result = await controller.placeOrder({
    branchId: BRANCH_ID,
    orderType: "pickup",
    paymentMethod: "cash",
    items: validItems,
  });

  assert.equal(result.ok, false);
  assert.equal(result.status, 409);
  assert.deepEqual(orderOptions, [{ expectedUid: "account-a" }]);
  assert.equal(paymentCalls, 0);
  assert.equal(controller.getState().ownerUid, "account-a");
  assert.equal(recoveryStates[0].ownerUid, "account-a");
});

test("recovery is account-scoped, rejects legacy and mismatched records, and allows its owner to retry", async (t) => {
  const recoveryA = {
    ownerUid: "account-a",
    orderId: "order-a",
    paymentMethod: "cash",
  };
  assert.notEqual(checkoutPaymentRecoveryKey("account-a"), checkoutPaymentRecoveryKey("account-b"));
  assert.equal(paymentRecoveryBelongsTo(recoveryA, "account-a"), true);
  assert.equal(paymentRecoveryBelongsTo(recoveryA, "account-b"), false);
  assert.equal(paymentRecoveryBelongsTo({ orderId: "old-order", paymentMethod: "cash" }, "account-a"), false);

  await t.test("another account cannot restore or retry the record", async () => {
    let paymentCalls = 0;
    const controller = createCheckoutController({
      getCurrentUid: () => "account-b",
      recordPayment: async () => { paymentCalls += 1; },
    });
    assert.equal(controller.bindIdentity("account-b"), true);
    assert.equal(controller.restorePaymentRecovery(recoveryA), false);
    assert.equal(controller.restorePaymentRecovery({
      orderId: "legacy-order",
      paymentMethod: "cash",
    }), false);
    await controller.retryPayment();
    assert.equal(paymentCalls, 0);
  });

  await t.test("the owner can restore and retry their own record", async () => {
    const paymentOptions = [];
    const controller = createCheckoutController({
      getCurrentUid: () => "account-a",
      recordPayment: async (orderId, options) => {
        paymentOptions.push({ orderId, options });
        return {
          ok: true,
          status: 201,
          data: { success: true, payment: { id: "payment-a", order_id: orderId, status: "pending" } },
        };
      },
    });
    assert.equal(controller.bindIdentity("account-a"), true);
    assert.equal(controller.restorePaymentRecovery(recoveryA), true);
    const refreshed = await controller.refreshLatestOrder(async (orderId) => ({
      ok: true,
      status: 200,
      data: {
        success: true,
        order: { id: orderId, status: "placed", payment: null, payment_status: null, items: [] },
      },
    }));
    assert.equal(refreshed.ok, true);
    assert.equal(controller.getState().status, "payment_failed");
    const result = await controller.retryPayment();
    assert.equal(result.ok, true);
    assert.deepEqual(paymentOptions, [{
      orderId: "order-a",
      options: { paymentMethod: "cash", transactionReference: null, expectedUid: "account-a" },
    }]);
  });
});

test("same authenticated account completes order and payment with one bound UID", async () => {
  const currentUid = "account-a";
  const requests = [];
  const controller = createCheckoutController({
    getCurrentUid: () => currentUid,
    submitOrder: async (_payload, options) => {
      requests.push({ operation: "order", options });
      return {
        ok: true,
        status: 201,
        data: { success: true, order: { id: "order-same-user", status: "placed", items: [] } },
      };
    },
    recordPayment: async (orderId, options) => {
      requests.push({ operation: "payment", orderId, options });
      return {
        ok: true,
        status: 201,
        data: { success: true, payment: { id: "payment-same-user", order_id: orderId, status: "pending" } },
      };
    },
    paymentService: abaPaymentStub(),
  });

  assert.equal(controller.bindIdentity(currentUid), true);
  const result = await controller.placeOrder({
    branchId: BRANCH_ID,
    orderType: "pickup",
    paymentMethod: "cash",
    items: validItems,
  });

  assert.equal(result.ok, true);
  assert.deepEqual(requests, [
    { operation: "order", options: { expectedUid: "account-a" } },
    {
      operation: "payment",
      orderId: "order-same-user",
      options: { paymentMethod: "cash", transactionReference: null, expectedUid: "account-a" },
    },
  ]);
});

test("unchanged identity completes sync, order, and payment requests", async () => {
  const currentUid = "account-a";
  const paths = [];
  const api = createApiClient({
    baseUrl: "https://api.test",
    getToken: async (expectedUid) => {
      if (expectedUid !== undefined) assert.equal(expectedUid, currentUid);
      return "test-token";
    },
    getCurrentUid: () => currentUid,
    fetchImpl: async (url) => {
      const path = new URL(url).pathname;
      paths.push(path);
      const data = path === "/orders"
        ? { success: true, order: { id: "order-after-sync", status: "placed", items: [] } }
        : path.startsWith("/payments/orders/")
          ? { success: true, payment: { id: "payment-after-sync", status: "pending" } }
          : { success: true };
      return { ok: true, status: 201, text: async () => JSON.stringify(data) };
    },
  });
  const sync = await api.post("/users/sync", {});
  const payments = createPaymentApi({ client: api });
  const controller = createCheckoutController({
    getCurrentUid: () => currentUid,
    submitOrder: (payload, options) => api.post("/orders", payload, options),
    recordPayment: (orderId, options) => payments.recordPayment(orderId, {
      ...options,
      paymentMethod: "cash",
    }),
    paymentService: abaPaymentStub(),
  });
  assert.equal(sync.ok, true);
  assert.equal(controller.bindIdentity(currentUid), true);

  const result = await controller.placeOrder({
    branchId: BRANCH_ID,
    orderType: "pickup",
    paymentMethod: "cash",
    items: validItems,
  });

  assert.equal(result.ok, true);
  assert.deepEqual(paths, ["/users/sync", "/orders", "/payments/orders/order-after-sync"]);
});
