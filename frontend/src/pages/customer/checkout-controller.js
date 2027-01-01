import { ABA_PAYMENT_STATUS, getPaymentStatusLabel } from "../../services/aba-payment.service.js";
import { formatCurrency } from "../../utils/format-currency.js";
import { statusLabel } from "../../utils/order-status.js";
import { escapeHtml } from "../../utils/validators.js";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const ORDER_TYPES = new Set(["pickup", "delivery", "dine_in"]);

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

export function createCheckoutController({ submitOrder, paymentService, onOrderCreated, onUnauthenticated, onStateChange } = {}) {
  let state = {
    status: "editing",
    submitting: false,
    order: null,
    paymentStatus: ABA_PAYMENT_STATUS.PENDING,
    errorMessage: "",
  };

  function setState(next) {
    state = { ...state, ...next };
    onStateChange?.(state);
    return state;
  }

  async function placeOrder(formInput) {
    if (state.submitting || state.status === "placed") return { ok: false, duplicate: true };
    const built = buildCreateOrderPayload(formInput);
    if (!built.ok) {
      setState({ errorMessage: built.message });
      return { ok: false, message: built.message };
    }

    setState({ submitting: true, errorMessage: "" });
    try {
      const result = await submitOrder(built.payload);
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

      setState({
        status: "placed",
        submitting: false,
        order,
        paymentStatus: order.payment_status || ABA_PAYMENT_STATUS.PENDING,
        errorMessage: "",
      });
      onOrderCreated?.(order);
      return { ok: true, order };
    } catch {
      const message = "Unable to confirm whether your order was received due to a network error. Your cart was preserved; check your orders before retrying.";
      setState({ submitting: false, errorMessage: message });
      return { ok: false, status: 0, message };
    }
  }

  function getPaymentCapabilities() {
    return paymentService?.getCapabilities?.() ?? {
      configured: false,
      provider: "ABA Bank Cambodia",
      supportedStatuses: Object.values(ABA_PAYMENT_STATUS),
      message: "Awaiting ABA Bank Cambodia merchant integration.",
    };
  }

  return {
    getState: () => state,
    getPaymentCapabilities,
    placeOrder,
  };
}

export function renderCheckoutHtml({ state, cart, restaurantName = "", orderType = "pickup", tableId = "", deliveryAddress = "", customerNote = "", paymentCapabilities = null, menuHref = "#" } = {}) {
  const caps = paymentCapabilities ?? {
    configured: false,
    provider: "ABA Bank Cambodia",
    message: "Awaiting ABA Bank Cambodia merchant integration.",
  };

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
    const paymentLabel = getPaymentStatusLabel(o.payment_status || state.paymentStatus);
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
          <div><dt>Payment status</dt><dd><span class="badge${(o.payment_status || state.paymentStatus) === ABA_PAYMENT_STATUS.PAID ? " badge--success" : ""}">${escapeHtml(paymentLabel)}</span></dd></div>
        </dl>
        <div class="checkout-payment-section">
          <div class="card checkout-payment-card">
            <div class="checkout-payment-head">
              <div class="checkout-payment-provider">
                <span class="material-icons" aria-hidden="true">account_balance</span>
                <strong>${escapeHtml(caps.provider)}</strong>
              </div>
              <span class="badge checkout-payment-badge">${caps.configured ? "Available" : "Unavailable"}</span>
            </div>
            <p class="text-muted text-sm checkout-payment-message">${escapeHtml(caps.message)}</p>
            <button type="button" class="btn btn-primary btn-block" id="aba-pay-btn" disabled aria-disabled="true">
              <span class="material-icons" aria-hidden="true">lock</span>Pay with ABA Bank (Awaiting Integration)
            </button>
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
              <strong>${escapeHtml(caps.provider)}</strong>
            </div>
            <span class="badge checkout-payment-badge">${caps.configured ? "Available" : "Unavailable"}</span>
          </div>
          <p class="text-muted text-sm checkout-payment-message">${escapeHtml(caps.message)}</p>
          <p class="text-muted text-sm checkout-payment-status-note">Payment status remains <strong>Pending confirmation</strong> until verified by the backend.</p>
          <button type="button" class="btn btn-outline btn-block" disabled aria-disabled="true">
            <span class="material-icons" aria-hidden="true">lock</span>Pay with ABA Bank (Disabled)
          </button>
        </div>
      </div>
    </aside>
  </div>`;
}
