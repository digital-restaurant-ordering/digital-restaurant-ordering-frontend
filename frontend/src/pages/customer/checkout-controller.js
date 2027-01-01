import { ABA_PAYMENT_STATUS, getPaymentStatusLabel } from "../../services/aba-payment.service.js";
import { formatCurrency } from "../../utils/format-currency.js";
import { statusLabel } from "../../utils/order-status.js";
import { escapeHtml } from "../../utils/validators.js";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const ORDER_TYPES = new Set(["pickup", "delivery", "dine_in"]);
const PAYMENT_RECOVERY_KEY = "delish.checkout.payment-recovery";

export function checkoutPaymentRecoveryKey(uid) {
  return typeof uid === "string" && uid
    ? `${PAYMENT_RECOVERY_KEY}:${encodeURIComponent(uid)}`
    : null;
}

export function paymentRecoveryBelongsTo(recovery, uid) {
  return Boolean(typeof uid === "string" && uid
    && recovery && typeof recovery === "object"
    && recovery.ownerUid === uid);
}

export function buildCreateOrderPayload({ branchId, orderType, tableId = "", deliveryAddress = "", customerNote = "", items = [] }) {
  if (!UUID.test(branchId ?? "")) {
    return { ok: false, message: "Select a valid restaurant branch before placing an order." };
  }
  if (!ORDER_TYPES.has(orderType)) {
    return { ok: false, message: "Order type must be pickup, delivery, or dine-in." };
  }
  if (!Array.isArray(items) || items.length === 0 || items.length > 50) {
    return { ok: false, message: "Your cart must contain between 1 and 50 items." };
  }

  const trimmedTable = String(tableId ?? "").trim();
  const trimmedAddress = String(deliveryAddress ?? "").trim();
  const trimmedNote = String(customerNote ?? "").trim();

  if (orderType === "dine_in" && !UUID.test(trimmedTable)) {
    return { ok: false, message: "A valid table ID (UUID) is required for dine-in orders." };
  }
  if (orderType === "delivery" && !trimmedAddress) {
    return { ok: false, message: "Delivery address is required for delivery orders." };
  }
  if (trimmedNote.length > 2000) {
    return { ok: false, message: "Customer note must be at most 2000 characters." };
  }

  const mappedItems = [];
  for (const item of items) {
    if (!UUID.test(item?.dishId ?? "")) {
      return { ok: false, message: "One or more cart items have an invalid menu item ID." };
    }
    const quantity = Number(item.quantity ?? 1);
    if (!Number.isSafeInteger(quantity) || quantity < 1 || quantity > 100) {
      return { ok: false, message: "Item quantities must be between 1 and 100." };
    }
    if (item.modifiers !== undefined && !Array.isArray(item.modifiers)) {
      return { ok: false, message: "Invalid modifiers format on a cart item." };
    }
    const modifierIds = [];
    if (Array.isArray(item.modifiers)) {
      for (const modifier of item.modifiers) {
        if (!UUID.test(modifier?.id ?? "")) {
          return { ok: false, message: "One or more selected modifiers have an invalid ID." };
        }
        modifierIds.push(modifier.id);
      }
      if (new Set(modifierIds).size !== modifierIds.length) {
        return { ok: false, message: "Duplicate modifiers are not allowed on the same item." };
      }
    }
    mappedItems.push({
      menu_item_id: item.dishId,
      quantity,
      ...(modifierIds.length ? { modifier_ids: modifierIds } : {}),
    });
  }

  return {
    ok: true,
    payload: {
      branch_id: branchId,
      order_type: orderType,
      table_id: orderType === "dine_in" ? trimmedTable : null,
      delivery_address: orderType === "delivery" ? trimmedAddress : null,
      customer_note: trimmedNote || null,
      items: mappedItems,
    },
  };
}

export function createCheckoutController({
  submitOrder,
  recordPayment,
  paymentService,
  onPaymentSucceeded,
  onOrderCreated,
  onPaymentRecovery,
  onUnauthenticated,
  onStateChange,
  getCurrentUid,
} = {}) {
  let boundUid = null;
  let state = {
    status: "editing",
    submitting: false,
    order: null,
    createdOrderId: null,
    ownerUid: null,
    payment: null,
    paymentMethod: "aba_qr",
    transactionReference: "",
    abaQr: null,
    paymentStatus: ABA_PAYMENT_STATUS.PENDING,
    errorMessage: "",
  };

  function setState(next) {
    state = { ...state, ...next };
    onStateChange?.(state);
    return state;
  }

  function isBoundIdentityCurrent() {
    return typeof getCurrentUid !== "function"
      || (Boolean(boundUid) && getCurrentUid() === boundUid);
  }

  function bindIdentity(uid) {
    if (typeof uid !== "string" || !uid
      || (typeof getCurrentUid === "function" && getCurrentUid() !== uid)
      || (boundUid && boundUid !== uid)) {
      return false;
    }
    boundUid = uid;
    setState({ ownerUid: uid });
    return true;
  }

  async function refreshLatestOrder(fetchOrder) {
    if (!state.createdOrderId) return { ok: false, message: "No current order." };
    if (typeof fetchOrder !== "function") return { ok: false, message: "Order refresh is unavailable." };
    const result = await fetchOrder(state.createdOrderId);
    if (!result?.ok) {
      if (result?.status === 401) onUnauthenticated?.(result);
      return result;
    }
    if (result.data?.success !== true || !result.data?.order) {
      return { ok: false, status: result.status, error: { message: "The server returned an unexpected order response." } };
    }
    const order = result.data.order;
    const payment = order.payment ?? null;
    const hasPaymentRecord = Boolean(payment) || typeof order.payment_status === "string";
    const keepRecovery = !hasPaymentRecord && state.createdOrderId && state.status !== "placed";
    setState({
      status: keepRecovery ? "payment_failed" : "placed",
      submitting: false,
      order,
      createdOrderId: order.id || state.createdOrderId,
      payment,
      paymentStatus: typeof order.payment_status === "string"
        ? order.payment_status
        : (payment?.status ?? state.paymentStatus),
      errorMessage: keepRecovery
        ? (state.errorMessage || "The order has no recorded payment attempt. Retry payment for the existing order.")
        : "",
    });
    return { ok: true, order, payment };
  }

  function handleRealtimeEvent(event, fetchOrder) {
    if (!event || typeof event !== "object") return Promise.resolve({ ok: false, ignored: true });
    if (!state.createdOrderId) return Promise.resolve({ ok: false, ignored: true });
    if (event.order_id !== state.createdOrderId) {
      return Promise.resolve({ ok: false, ignored: true });
    }
    if (event.payment_id && state.payment?.id && event.payment_id !== state.payment.id) {
      return Promise.resolve({ ok: false, ignored: true });
    }
    return refreshLatestOrder(fetchOrder);
  }

  async function loadPaymentCapabilities() {
    const getSharedAbaQr = paymentService?.getSharedAbaQr;
    if (typeof getSharedAbaQr !== "function") {
      setState({ abaQr: null });
      return state;
    }
    const result = await getSharedAbaQr.call(paymentService);
    if (result?.ok && result.data?.success && result.data?.aba_qr) {
      setState({ abaQr: result.data.aba_qr });
    } else {
      setState({ abaQr: null });
    }
    return state;
  }

  function restorePaymentRecovery(recovery) {
    if (!isBoundIdentityCurrent() || !paymentRecoveryBelongsTo(recovery, boundUid)
      || typeof recovery.orderId !== "string") return false;
    if (!["aba_qr", "qr_payment", "cash"].includes(recovery.paymentMethod)) return false;
    setState({
      status: "payment_failed",
      submitting: false,
      order: recovery.order && typeof recovery.order === "object" ? recovery.order : null,
      createdOrderId: recovery.orderId,
      ownerUid: boundUid,
      payment: null,
      paymentMethod: recovery.paymentMethod,
      transactionReference: recovery.transactionReference || "",
      paymentStatus: ABA_PAYMENT_STATUS.PENDING,
      errorMessage: "The order was created, but payment setup did not complete. Retry payment for the existing order.",
    });
    return true;
  }

  async function retryPayment(formInput = {}) {
    if (state.submitting || state.status === "placed") {
      return { ok: false, duplicate: true };
    }
    if (!state.createdOrderId) {
      return { ok: false, message: "There is no existing order to retry." };
    }
    if (!isBoundIdentityCurrent()) {
      const message = "Your signed-in account changed. Sign in with the account that owns this order to retry payment.";
      setState({ status: "payment_failed", submitting: false, errorMessage: message });
      onPaymentRecovery?.(state);
      return { ok: false, status: 409, message };
    }

    setState({ submitting: true, errorMessage: "" });
    try {
      const paymentOptions = {
        paymentMethod: state.paymentMethod,
        transactionReference: state.paymentMethod === "cash"
          ? null
          : (formInput.transactionReference || state.transactionReference || null),
      };
      if (boundUid) paymentOptions.expectedUid = boundUid;
      const result = typeof recordPayment === "function"
        ? await recordPayment(state.createdOrderId, paymentOptions)
        : { ok: false, status: 0, error: { message: "The payment service is unavailable." } };

      if (!result?.ok) {
        if (result?.status === 401) onUnauthenticated?.(result);
        const message = result?.error?.message || "Unable to create the payment attempt. Your order remains unchanged.";
        setState({ status: "payment_failed", submitting: false, errorMessage: message });
        onPaymentRecovery?.(state);
        return { ok: false, status: result?.status ?? 0, message };
      }
      const payment = result.data?.payment;
      if (!result.data?.success || !payment) {
        const message = "The server returned an unexpected payment response. Your order remains unchanged.";
        setState({ status: "payment_failed", submitting: false, errorMessage: message });
        onPaymentRecovery?.(state);
        return { ok: false, message };
      }

      setState({
        status: "placed",
        submitting: false,
        payment,
        paymentStatus: payment.status,
        errorMessage: "",
      });
      onPaymentSucceeded?.(state.order, payment);
      onOrderCreated?.(state.order);
      return { ok: true, order: state.order, payment };
    } catch {
      const message = "Unable to confirm the payment attempt due to a network error. Your existing order is preserved.";
      setState({ status: "payment_failed", submitting: false, errorMessage: message });
      onPaymentRecovery?.(state);
      return { ok: false, status: 0, message };
    }
  }

  async function placeOrder(formInput) {
    if (state.submitting || state.status === "placed") return { ok: false, duplicate: true };
    if (state.createdOrderId) return retryPayment(formInput);
    if (!isBoundIdentityCurrent()) {
      const message = "Sign in before placing this order.";
      setState({ submitting: false, errorMessage: message });
      return { ok: false, status: 409, message };
    }
    const built = buildCreateOrderPayload(formInput);
    if (!built.ok) {
      setState({ errorMessage: built.message });
      return { ok: false, message: built.message };
    }
    const paymentMethod = formInput.paymentMethod === "cash" ? "cash" : "aba_qr";
    const transactionReference = typeof formInput.transactionReference === "string"
      ? formInput.transactionReference.trim()
      : "";
    setState({ paymentMethod, transactionReference, errorMessage: "" });
    setState({ submitting: true, errorMessage: "" });

    if (paymentMethod === "aba_qr") {
      const qrResult = typeof paymentService?.getSharedAbaQr === "function"
        ? await paymentService.getSharedAbaQr()
        : null;
      if (!qrResult?.ok || !qrResult.data?.success || !qrResult.data?.aba_qr) {
        const message = "ABA KHQR payment is unavailable because the shared platform QR is not configured. Choose Cash or try again later.";
        setState({ submitting: false, abaQr: null, errorMessage: message });
        return { ok: false, status: qrResult?.status ?? 409, message };
      }
      setState({ abaQr: qrResult.data.aba_qr });
    }

    try {
      const orderOptions = boundUid ? { expectedUid: boundUid } : {};
      const result = await submitOrder(built.payload, orderOptions);
      if (!result?.ok) {
        if (result?.status === 401) {
          setState({ submitting: false, errorMessage: result?.error?.message || "Please sign in to place your order." });
          onUnauthenticated?.(result);
          return { ok: false, status: 401, message: state.errorMessage };
        }
        const message = result?.status === 0
          ? "Unable to confirm whether your order was received due to a network error. Your cart was preserved; check your orders before retrying."
          : (result?.error?.message || "Unable to place order. Please review your details and try again.");
        setState({ submitting: false, errorMessage: message });
        return { ok: false, status: result?.status ?? 0, message };
      }

      const order = result.data?.order;
      if (!result.data?.success || !order) {
        const message = "The server returned an unexpected order response. Your cart was preserved.";
        setState({ submitting: false, errorMessage: message });
        return { ok: false, message };
      }

      const createdOrderId = order.id;
      if (!createdOrderId) {
        const message = "The server returned an order without an ID, so payment could not be created.";
        setState({ submitting: false, errorMessage: message });
        return { ok: false, message };
      }

      setState({
        status: "editing",
        submitting: false,
        order,
        createdOrderId,
        ownerUid: boundUid,
        paymentStatus: ABA_PAYMENT_STATUS.PENDING,
        errorMessage: "",
      });

      onPaymentRecovery?.(state);
      return retryPayment({
        transactionReference,
      });
    } catch {
      const message = "Unable to confirm whether your order was received due to a network error. Your cart was preserved; check your orders before retrying.";
      setState({ submitting: false, errorMessage: message });
      return { ok: false, status: 0, message };
    }
  }

  function getPaymentCapabilities() {
    return state.abaQr ? {
      configured: true,
      provider: "ABA Bank Cambodia",
      supportedStatuses: Object.values(ABA_PAYMENT_STATUS),
      abaQr: state.abaQr,
      message: "Manual ABA KHQR payment is available.",
    } : paymentService?.getCapabilities?.() ?? {
      configured: false,
      provider: "ABA Bank Cambodia",
      supportedStatuses: Object.values(ABA_PAYMENT_STATUS),
      message: "Retrieve the shared platform ABA QR before placing an ABA payment.",
    };
  }

  return {
    getState: () => state,
    bindIdentity,
    getPaymentCapabilities,
    loadPaymentCapabilities,
    restorePaymentRecovery,
    retryPayment,
    refreshLatestOrder,
    handleRealtimeEvent,
    placeOrder,
  };
}

export function renderCheckoutHtml({ state, cart, restaurantName = "", orderType = "pickup", tableId = "", deliveryAddress = "", customerNote = "", paymentCapabilities = null, menuHref = "#" } = {}) {
  const caps = paymentCapabilities ?? {
    configured: false,
    provider: "ABA Bank Cambodia",
    message: "Awaiting ABA Bank Cambodia merchant integration.",
  };

  if (state?.status === "payment_failed" && state.order) {
    const o = state.order;
    const currency = typeof o.currency === "string" && o.currency.trim() ? o.currency.trim().toUpperCase() : null;
    const orderAmount = (value) => value !== null && value !== undefined && value !== "" && Number.isFinite(Number(value))
      ? (currency ? formatCurrency(Number(value), currency) : `${String(value)} (currency not provided)`)
      : null;
    return `<div class="cart-layout">
      <section class="card cart-list" aria-labelledby="payment-recovery-title">
        <div class="cart-list-head">
          <h2 id="payment-recovery-title">Order #${escapeHtml(o.order_number || o.id)} Created</h2>
          <span class="badge">Payment setup incomplete</span>
        </div>
        <p class="form-alert" role="alert">${escapeHtml(state.errorMessage || "Retry payment setup for the existing order.")}</p>
      </section>
      <aside class="card summary" aria-labelledby="payment-recovery-summary">
        <h2 id="payment-recovery-summary">Payment recovery</h2>
        <dl class="summary-rows">
          <div class="summary-row--total"><dt><strong>Final total</strong></dt><dd><strong>${orderAmount(o.total) || "Not provided"}</strong></dd></div>
          <div><dt>Payment status</dt><dd>Pending setup</dd></div>
        </dl>
        <button type="button" class="btn btn-primary btn-block" id="retry-payment-btn" ${state.submitting ? "disabled" : ""}>
          ${state.submitting ? "Retrying Payment…" : "Retry Payment for Existing Order"}
        </button>
        <p class="text-muted text-sm checkout-summary-note">Retrying creates no new order. The existing order and your cart are preserved.</p>
        <a class="btn btn-outline btn-block checkout-summary-action" href="${escapeHtml(menuHref)}">Browse Menu</a>
      </aside>
    </div>`;
  }

  if (state?.status === "placed" && state.order) {
    const o = state.order;
    const currency = typeof o.currency === "string" && o.currency.trim() ? o.currency.trim().toUpperCase() : null;
    const orderAmount = (value) => value !== null && value !== undefined && value !== "" && Number.isFinite(Number(value))
      ? (currency ? formatCurrency(Number(value), currency) : `${String(value)} (currency not provided)`)
      : null;
    const amountRows = [
      ["Subtotal", orderAmount(o.subtotal)],
      ["Tax", orderAmount(o.tax_amount)],
      ["Service charge", orderAmount(o.service_charge)],
      ["Discount", orderAmount(o.discount_amount)],
      ["Final total", orderAmount(o.total)],
    ].filter(([, value]) => value !== null);
    const paymentStatus = state.payment?.status || state.paymentStatus;
    const paymentLabel = getPaymentStatusLabel(paymentStatus);
    const orderStatusText = o.status ? statusLabel(o.status) : "Unknown";

    return `<div class="cart-layout">
      <section class="card cart-list" aria-labelledby="order-confirmed-title">
        <div class="cart-list-head">
          <h2 id="order-confirmed-title">Order #${escapeHtml(o.order_number || o.id)} Placed</h2>
          <span class="badge">${escapeHtml(orderStatusText)}</span>
        </div>
        <div class="checkout-order-meta">
          <p class="text-muted">Restaurant: <strong>${escapeHtml(restaurantName || "Selected restaurant")}</strong> · Branch: <strong>${escapeHtml(cart?.branchName || o.branch_id)}</strong></p>
          <p class="text-muted text-sm">Order type: ${escapeHtml(o.order_type)}</p>
        </div>
        <ul>${(o.items ?? []).map((item) => {
          const modifiers = Array.isArray(item.modifiers) && item.modifiers.length
            ? `<p class="text-muted text-sm">${item.modifiers.map((m) => escapeHtml(m.name)).join(", ")}</p>`
            : "";
          return `<li class="cart-item">
            <div class="cart-info">
              <h3>${escapeHtml(String(item.quantity))}×&nbsp;${escapeHtml(item.item_name)}</h3>
              ${modifiers}
              <p class="text-muted text-sm">${orderAmount(item.unit_price) ? `${orderAmount(item.unit_price)} each` : "Unit price not provided"}</p>
            </div>
            <strong class="cart-line-total">${orderAmount(item.line_total) || "Line total not provided"}</strong>
          </li>`;
        }).join("")}</ul>
      </section>
      <aside class="card summary" aria-labelledby="payment-title">
        <h2 id="payment-title">Summary &amp; Payment</h2>
        <dl class="summary-rows">
          ${amountRows.map(([label, value]) => label === "Final total"
            ? `<div class="summary-row--total"><dt><strong>Final total</strong></dt><dd><strong>${value}</strong></dd></div>`
            : `<div><dt>${label}</dt><dd>${value}</dd></div>`).join("")}
          <div><dt>Order status</dt><dd><span class="badge">${escapeHtml(orderStatusText)}</span></dd></div>
          <div><dt>Payment status</dt><dd><span class="badge${paymentStatus === ABA_PAYMENT_STATUS.PAID ? " badge--success" : ""}">${escapeHtml(paymentLabel)}</span></dd></div>
        </dl>
        <div class="checkout-payment-section">
          <div class="card checkout-payment-card">
            <div class="checkout-payment-head">
              <div class="checkout-payment-provider">
                <span class="material-icons" aria-hidden="true">account_balance</span>
                <strong>${state.paymentMethod === "cash" ? "Cash at restaurant" : escapeHtml(caps.provider)}</strong>
              </div>
              <span class="badge checkout-payment-badge">Pending confirmation</span>
            </div>
            ${state.paymentMethod === "cash"
              ? `<p class="text-muted text-sm checkout-payment-message">Pay the cashier. This payment will remain pending until cash is verified by restaurant staff.</p>`
              : state.abaQr
                ? `<img class="checkout-aba-qr" src="${escapeHtml(state.abaQr.image_url)}" alt="Shared ABA KHQR for ${escapeHtml(state.abaQr.account_name)}" />
                   <p class="text-muted text-sm checkout-payment-message">Account: <strong>${escapeHtml(state.abaQr.account_name)}</strong></p>
                   <p class="text-muted text-sm checkout-payment-status-note">Scan this shared platform QR, then wait for cashier verification. Customer references do not confirm payment.</p>`
                : `<p class="text-muted text-sm checkout-payment-message">The shared ABA KHQR is unavailable.</p>`}
          </div>
        </div>
        <a class="btn btn-outline btn-block checkout-summary-action" href="${escapeHtml(menuHref)}">Browse Menu</a>
      </aside>
    </div>`;
  }

  const items = cart?.items ?? [];
  if (!items.length || !cart?.branchId || cart?.validationStatus !== "validated" || cart?.unavailableItems?.length) {
    return `<div class="card state-box">
      <span class="material-icons" aria-hidden="true">shopping_cart</span>
      <h3>Your cart needs attention</h3>
      <p>Return to your cart, select a branch, and confirm that every item is available before checking out.</p>
      <a class="btn btn-primary" href="${escapeHtml(menuHref)}">Browse Menu</a>
    </div>`;
  }

  const currency = items[0].currency;
  const subtotal = items.reduce((sum, item) => sum + Number(item.price || 0) * Number(item.quantity || 1), 0);
  const branchLabel = cart.branchName || `Branch ${String(cart.branchId).slice(0, 8)}`;

  return `<div class="cart-layout">
    <section class="card cart-list" aria-labelledby="checkout-form-title">
      <div class="cart-list-head">
        <h2 id="checkout-form-title">Order Details</h2>
      </div>
      <form id="checkout-form" novalidate>
        <p class="text-muted text-sm checkout-form-meta">
          Restaurant: <strong>${escapeHtml(restaurantName || "Selected restaurant")}</strong> · Branch: <strong>${escapeHtml(branchLabel)}</strong>
        </p>
        ${state?.errorMessage ? `<p class="form-alert" role="alert">${escapeHtml(state.errorMessage)}</p>` : ""}
        <label class="field">Order Type
          <select class="input" id="order-type" name="order_type">
            <option value="pickup" ${orderType === "pickup" ? "selected" : ""}>Pickup</option>
            <option value="delivery" ${orderType === "delivery" ? "selected" : ""}>Delivery</option>
            <option value="dine_in" ${orderType === "dine_in" ? "selected" : ""}>Dine-in</option>
          </select>
        </label>
        <div id="delivery-fields" ${orderType === "delivery" ? "" : "hidden"}>
          <label class="field">Delivery Address
            <input class="input" id="delivery-address" name="delivery_address" type="text" value="${escapeHtml(deliveryAddress)}" placeholder="House, street, city" />
          </label>
        </div>
        <div id="dine-in-fields" ${orderType === "dine_in" ? "" : "hidden"}>
          <label class="field">Table ID (UUID from table QR)
            <input class="input" id="table-id" name="table_id" type="text" value="${escapeHtml(tableId)}" placeholder="e.g. 90000000-0000-4000-8000-000000000001" />
          </label>
        </div>
        <label class="field">Customer Note (optional)
          <textarea class="input" id="customer-note" name="customer_note" rows="2" maxlength="2000" placeholder="Allergies, cutlery, or pickup instructions">${escapeHtml(customerNote ?? "")}</textarea>
        </label>
        <fieldset class="checkout-payment-methods">
          <legend>Payment method</legend>
          <label class="checkout-payment-option">
            <input type="radio" name="payment_method" id="payment-method-aba" value="aba_qr" ${(state.paymentMethod || "aba_qr") === "aba_qr" ? "checked" : ""} />
            <span>
              <strong>ABA KHQR</strong>
              <small>Use the shared platform QR. Staff will verify the transfer.</small>
            </span>
          </label>
          <label class="checkout-payment-option">
            <input type="radio" name="payment_method" id="payment-method-cash" value="cash" ${state.paymentMethod === "cash" ? "checked" : ""} />
            <span>
              <strong>Cash</strong>
              <small>Pay the cashier. Staff must confirm receipt.</small>
            </span>
          </label>
        </fieldset>
        <div id="transaction-reference-fields" ${state.paymentMethod === "cash" ? "hidden" : ""}>
          <label class="field">Transaction reference (optional)
            <input class="input" id="transaction-reference" name="transaction_reference" type="text" maxlength="150" value="${escapeHtml(state.transactionReference || "")}" placeholder="Reference from your transfer, if available" />
            <small class="text-muted">This reference is informational only and does not prove payment.</small>
          </label>
        </div>
        <h3 class="checkout-items-heading">Items</h3>
        <ul>${items.map((item) => {
          const modifiers = Array.isArray(item.modifiers) && item.modifiers.length
            ? `<p class="text-muted text-sm">${item.modifiers.map((m) => escapeHtml(m.name)).join(", ")}</p>`
            : "";
          return `<li class="cart-item">
            <div class="cart-info">
              <h3>${escapeHtml(String(item.quantity || 1))}×&nbsp;${escapeHtml(item.name)}</h3>
              ${modifiers}
              <p class="text-muted text-sm">${formatCurrency(Number(item.price || 0), item.currency || currency)} each</p>
            </div>
            <strong class="cart-line-total">${formatCurrency(Number(item.price || 0) * Number(item.quantity || 1), item.currency || currency)}</strong>
          </li>`;
        }).join("")}</ul>
      </form>
    </section>
    <aside class="card summary" aria-labelledby="checkout-summary-title">
      <div class="checkout-summary-head">
        <h2 id="checkout-summary-title">Order Summary</h2>
        <span class="badge checkout-estimate-badge">Estimate</span>
      </div>
      <dl class="summary-rows">
        <div><dt>Estimated subtotal</dt><dd class="summary-amount--estimate">${formatCurrency(subtotal, currency)}</dd></div>
        <div><dt>Tax &amp; service fees</dt><dd class="text-muted">Calculated by backend</dd></div>
        <div><dt>Discounts</dt><dd class="text-muted">Calculated by backend</dd></div>
        <div class="summary-row--total"><dt><strong>Final total</strong></dt><dd class="text-muted">Confirmed by backend</dd></div>
      </dl>
      <p class="text-muted text-sm checkout-summary-note">Displayed subtotal is an estimate based on current branch menu prices. Final prices, taxes, fees, discounts, and total are calculated by the backend when you place your order.</p>
      <button class="btn btn-primary btn-block" type="submit" form="checkout-form" id="place-order-btn" ${state?.submitting ? "disabled" : ""}>
        ${state?.submitting ? "Placing Order…" : "Place Order"}
      </button>
      <div class="checkout-payment-section">
        <div class="card checkout-payment-card">
          <div class="checkout-payment-head">
            <div class="checkout-payment-provider">
              <span class="material-icons" aria-hidden="true">account_balance</span>
              <strong>${state.paymentMethod === "cash" ? "Cash at restaurant" : escapeHtml(caps.provider)}</strong>
            </div>
            <span class="badge checkout-payment-badge">${caps.configured ? "Available" : "Unavailable"}</span>
          </div>
          <p class="text-muted text-sm checkout-payment-message">${state.paymentMethod === "cash"
            ? "Your payment will remain pending until the cashier confirms cash receipt."
            : escapeHtml(caps.message)}</p>
          <p class="text-muted text-sm checkout-payment-status-note">Payment status remains <strong>Pending confirmation</strong> until verified by the backend.</p>
        </div>
      </div>
    </aside>
  </div>`;
}
