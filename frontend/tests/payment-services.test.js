import test from "node:test";
import assert from "node:assert/strict";
import { createPaymentApi } from "../src/services/payment.service.js";
import {
  ABA_PAYMENT_STATUS,
  createAbaPaymentService,
} from "../src/services/aba-payment.service.js";

function makeResponse(body, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    data: body,
    error: status >= 200 && status < 300
      ? null
      : { message: body?.message || "Request failed", status, details: body },
  };
}

function makeClient(handler) {
  const calls = [];
  return {
    calls,
    get(path, options) {
      calls.push({ method: "GET", path, options });
      return handler({ method: "GET", path, options });
    },
    post(path, body, options) {
      calls.push({ method: "POST", path, body, options });
      return handler({ method: "POST", path, body, options });
    },
  };
}

test("public shared ABA QR retrieval does not authenticate", async () => {
  const payload = {
    success: true,
    aba_qr: {
      image_url: "/assets/shared-qr.png",
      account_name: "Platform Account",
    },
  };
  const client = makeClient(() => makeResponse(payload));
  const service = createAbaPaymentService({ client });

  const result = await service.getSharedAbaQr();

  assert.deepEqual(result, makeResponse(payload));
  assert.deepEqual(client.calls[0], {
    method: "GET",
    path: "/payments/aba-qr",
    options: { auth: false, signal: undefined },
  });
});

test("ABA and QR payment attempts use protected backend routes and exact bodies", async () => {
  const payment = {
    id: "p-1",
    order_id: "o-1",
    amount: "12.50",
    currency: "USD",
    payment_method: "aba_qr",
    status: "pending",
  };
  const client = makeClient(() => makeResponse({ success: true, payment }, 201));
  const service = createAbaPaymentService({ client });

  const aba = await service.initiatePayment({
    orderId: "o-1",
    paymentMethod: "aba_qr",
    transactionReference: "  CUSTOMER-REF  ",
  });
  const qr = await service.initiatePayment({
    orderId: "o-1",
    paymentMethod: "qr_payment",
  });

  assert.deepEqual(aba, makeResponse({ success: true, payment }, 201));
  assert.equal(client.calls[0].options.signal, undefined);
  assert.deepEqual(client.calls[0].body, {
    payment_method: "aba_qr",
    transaction_reference: "CUSTOMER-REF",
  });
  assert.deepEqual(client.calls[1].body, { payment_method: "qr_payment" });
});

test("cash payment attempts never send a transaction reference", async () => {
  const client = makeClient(() => makeResponse({
    success: true,
    payment: { id: "p-2", status: "pending", payment_method: "cash" },
  }, 201));
  const service = createAbaPaymentService({ client });

  await service.initiatePayment({
    orderId: "o-2",
    paymentMethod: "cash",
    transactionReference: "must-not-be-sent",
  });

  assert.deepEqual(client.calls[0].body, { payment_method: "cash" });
});

test("payment service creates payment attempts and passes backend data through", async () => {
  const responseData = {
    success: true,
    payment: {
      id: "p-1",
      order_id: "o-1",
      amount: "12.50",
      currency: "USD",
      payment_method: "aba_qr",
      status: "pending",
      transaction_reference: "REF-1",
      created_at: "2027-01-01T10:00:00Z",
    },
  };
  const client = makeClient(() => makeResponse(responseData, 201));
  const payments = createPaymentApi({ client });

  const result = await payments.recordPayment("o-1", {
    paymentMethod: "aba_qr",
    transactionReference: "REF-1",
    expectedUid: "firebase-user-a",
  });

  assert.deepEqual(result, makeResponse(responseData, 201));
  assert.equal(client.calls[0].path, "/payments/orders/o-1");
  assert.deepEqual(client.calls[0].body, {
    payment_method: "aba_qr",
    transaction_reference: "REF-1",
  });
  assert.equal(client.calls[0].options.expectedUid, "firebase-user-a");
});

test("branch and pending payment listings support pagination", async () => {
  const allData = { success: true, branch: { id: "b-1" }, orders: [], pagination: { limit: 5, offset: 10, total: 0 } };
  const pendingData = { success: true, branch: { id: "b-1" }, orders: [], pagination: { limit: 2, offset: 0, total: 0 } };
  const client = makeClient(({ path }) => makeResponse(path.includes("pending-orders") ? pendingData : allData));
  const payments = createPaymentApi({ client });

  assert.deepEqual(await payments.listBranchOrders("b-1", { limit: 5, offset: 10 }), makeResponse(allData));
  assert.deepEqual(await payments.listPendingOrders("b-1", { limit: 2, offset: 0 }), makeResponse(pendingData));
  assert.equal(client.calls[0].path, "/payments/branch/b-1/orders?limit=5&offset=10");
  assert.equal(client.calls[1].path, "/payments/branch/b-1/pending-orders?limit=2&offset=0");
});

test("confirmation uses merchant_app or cash_received exactly", async () => {
  const client = makeClient(({ body }) => makeResponse({
    success: true,
    payment: { id: "p-1", status: "paid" },
    order: { id: "o-1", status: "accepted" },
    already_confirmed: false,
  }));
  const payments = createPaymentApi({ client });

  await payments.confirmPayment("p-1", {
    verificationMethod: "merchant_app",
    note: "Verified in ABA Mobile",
    transactionReference: "ABA-123",
  });
  await payments.confirmPayment("p-2", {
    verificationMethod: "cash_received",
    note: "Cash counted",
  });

  assert.deepEqual(client.calls[0].body, {
    verification_method: "merchant_app",
    note: "Verified in ABA Mobile",
    transaction_reference: "ABA-123",
  });
  assert.deepEqual(client.calls[1].body, {
    verification_method: "cash_received",
    note: "Cash counted",
  });
});

test("rejection and refund use the exact reason field", async () => {
  const client = makeClient(({ path }) => makeResponse({
    success: true,
    payment: { id: path.includes("/reject") ? "p-reject" : "p-refund", status: path.includes("/reject") ? "failed" : "refunded" },
  }));
  const payments = createPaymentApi({ client });

  await payments.rejectPayment("p-reject", { reason: "No matching transfer" });
  await payments.refundPayment("p-refund", { reason: "Order canceled" });

  assert.equal(client.calls[0].path, "/payments/p-reject/reject");
  assert.deepEqual(client.calls[0].body, { reason: "No matching transfer" });
  assert.equal(client.calls[1].path, "/payments/p-refund/refund");
  assert.deepEqual(client.calls[1].body, { reason: "Order canceled" });
});

test("authentication, authorization, validation, and conflict errors pass through", async () => {
  const cases = [
    [401, "Authentication required"],
    [403, "Active Admin, assigned Manager, or branch Cashier access is required"],
    [400, "A valid order id is required"],
    [409, "Payment can only be recorded while an order is awaiting payment"],
  ];
  for (const [status, message] of cases) {
    const client = makeClient(() => makeResponse({ success: false, message }, status));
    const payments = createPaymentApi({ client });
    const result = await payments.recordPayment("o-1", { paymentMethod: "cash" });
    assert.equal(result.ok, false);
    assert.equal(result.status, status);
    assert.equal(result.error.details.message, message);
  }
});

test("unsupported runtime payment methods are rejected and supported statuses exclude expired and partial refunds", async () => {
  const client = makeClient(() => makeResponse({}));
  const aba = createAbaPaymentService({ client });
  const result = await aba.initiatePayment({
    orderId: "o-1",
    paymentMethod: "digital_wallet",
  });

  assert.equal(result.ok, false);
  assert.equal(result.status, 400);
  assert.equal("EXPIRED" in ABA_PAYMENT_STATUS, false);
  assert.equal("PARTIALLY_REFUNDED" in ABA_PAYMENT_STATUS, false);
});
