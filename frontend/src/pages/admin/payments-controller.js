import { formatCurrency as money } from "../../utils/format-currency.js";
import { escapeHtml as h } from "../../utils/validators.js";

export const PAYMENT_STATUS_LABELS = Object.freeze({
  pending: "Pending",
  paid: "Paid",
  failed: "Failed",
  refunded: "Refunded",
});

export const PAYMENT_METHOD_LABELS = Object.freeze({
  aba_qr: "ABA KHQR",
  qr_payment: "QR Payment",
  cash: "Cash",
});

export function getPaymentRoles({ memberships = [], restaurantId = "", branchId = "" } = {}) {
  const roles = new Set();
  if (!Array.isArray(memberships) || !branchId) return roles;
  for (const membership of memberships) {
    if (membership?.status !== "active") continue;
    if (restaurantId && membership.restaurant_id !== restaurantId) continue;
    const role = typeof membership.role === "string" ? membership.role.trim().toLowerCase() : "";
    if (role === "admin" && (membership.branch_id === null || membership.branch_id === branchId)) roles.add("admin");
    if (role === "manager" && membership.branch_id === branchId) roles.add("manager");
    if (role === "cashier" && membership.branch_id === branchId) roles.add("cashier");
  }
  return roles;
}

export function canConfirmPayments({ memberships = [], restaurantId = "", branchId = "" } = {}) {
  const roles = getPaymentRoles({ memberships, restaurantId, branchId });
  return roles.has("admin") || roles.has("manager") || roles.has("cashier");
}

export function canRefundPayments({ memberships = [], restaurantId = "", branchId = "" } = {}) {
  const roles = getPaymentRoles({ memberships, restaurantId, branchId });
  return roles.has("admin") || roles.has("manager");
}

export function isRelevantPaymentEvent(event, branchId = "") {
  return Boolean(event
    && typeof event === "object"
    && typeof event.order_id === "string"
    && event.order_id
    && (!branchId || typeof event.branch_id !== "string" || event.branch_id === branchId));
}

export function isRelevantOrderEvent(event, branchId) {
  return Boolean(event
    && typeof event === "object"
    && typeof event.order_id === "string"
    && event.order_id
    && typeof event.branch_id === "string"
    && event.branch_id === branchId);
}

export function createRealtimeRefreshScheduler(refresh, delay = 250) {
  let timer = null;
  return {
    schedule() {
      if (timer) return false;
      timer = setTimeout(async () => {
        timer = null;
        await refresh();
      }, delay);
      return true;
    },
    cancel() {
      if (timer) clearTimeout(timer);
      timer = null;
    },
  };
}

function table(heads, rows, emptyMessage = "Nothing to show.") {
  return `<div class="table-wrap"><table><thead><tr>${heads.map((head) => `<th>${h(head)}</th>`).join("")}</tr></thead><tbody>${rows.join("") || `<tr class="empty"><td colspan="${heads.length}">${h(emptyMessage)}</td></tr>`}</tbody></table></div>`;
}

export function createPaymentsController({
  listBranchOrders,
  listPendingOrders,
  confirmPayment,
  rejectPayment,
  refundPayment,
  onStateChange,
  onUnauthenticated,
} = {}) {
  let requestSequence = 0;
  let activeController = null;
  let actionPaymentId = "";
  let lastLoadKey = null;
  let state = {
    status: "idle",
    branchId: "",
    statusFilter: "",
    limit: 20,
    offset: 0,
    total: 0,
    orders: [],
    errorMessage: "",
    actionPaymentId: "",
    actionError: "",
  };

  function setState(next) {
    state = { ...state, ...next };
    onStateChange?.(state);
  }

  function loadKey({ branchId = "", restaurantId = "", status = "", limit = 20, offset = 0 } = {}) {
    return JSON.stringify([branchId, restaurantId, status, limit, offset]);
  }

  function ensureLoaded(options = {}) {
    const key = loadKey(options);
    if (key === lastLoadKey && state.status !== "idle") {
      return Promise.resolve(state);
    }
    return load(options);
  }

  async function load({
    branchId,
    restaurantId = "",
    accessibleBranches = [],
    memberships = [],
    status = "",
    limit = 20,
    offset = 0,
  } = {}) {
    activeController?.abort();
    activeController = null;
    const seq = ++requestSequence;
    lastLoadKey = loadKey({ branchId, restaurantId, status, limit, offset });

    if (!branchId) {
      setState({
        status: "empty_branch", branchId: "", statusFilter: status,
        limit, offset: 0, total: 0, orders: [], errorMessage: "",
        actionPaymentId: "", actionError: "",
      });
      return state;
    }

    if (!accessibleBranches.some((branch) => branch.id === branchId)) {
      setState({
        status: "forbidden", branchId, statusFilter: status,
        limit, offset: 0, total: 0, orders: [], errorMessage: "You are not authorized to access this branch.",
        actionPaymentId: "", actionError: "",
      });
      return state;
    }

    const roles = getPaymentRoles({ memberships, restaurantId, branchId });
    if (!roles.size) {
      setState({
        status: "forbidden", branchId, statusFilter: status,
        limit, offset: 0, total: 0, orders: [],
        errorMessage: "You do not have payment access for this branch.",
        actionPaymentId: "", actionError: "",
      });
      return state;
    }

    const controller = typeof AbortController === "function" ? new AbortController() : null;
    activeController = controller;
    setState({
      status: "loading", branchId, statusFilter: status,
      limit, offset, total: 0, orders: [], errorMessage: "",
      actionPaymentId: "", actionError: "",
    });

    let result;
    try {
      const fetchList = status === "pending" ? listPendingOrders : listBranchOrders;
      result = await fetchList(branchId, { limit, offset, signal: controller?.signal });
    } catch (error) {
      if (seq !== requestSequence || error?.name === "AbortError" || controller?.signal?.aborted) return state;
      setState({
        status: "error", branchId, statusFilter: status,
        limit, offset, total: 0, orders: [],
        errorMessage: "Unable to load branch payments.",
        actionPaymentId: "", actionError: "",
      });
      return state;
    }

    if (seq !== requestSequence || result?.aborted || controller?.signal?.aborted) return state;
    if (!result?.ok) {
      if (result?.status === 401) onUnauthenticated?.(result);
      setState({
        status: result?.status === 403 ? "forbidden" : result?.status === 401 ? "unauthenticated" : "error",
        branchId, statusFilter: status, limit, offset, total: 0, orders: [],
        errorMessage: result?.error?.message || "Unable to load branch payments.",
        actionPaymentId: "", actionError: "",
      });
      return state;
    }
    if (result.data?.success !== true || !Array.isArray(result.data.orders)) {
      setState({
        status: "error", branchId, statusFilter: status,
        limit, offset, total: 0, orders: [],
        errorMessage: "The server returned an unexpected payment response.",
        actionPaymentId: "", actionError: "",
      });
      return state;
    }

    let orders = result.data.orders;
    if (status && status !== "pending") {
      orders = orders.filter((order) => order.payment_status === status);
    }

    setState({
      status: "ready", branchId, statusFilter: status,
      limit, offset,
      total: Number.isInteger(result.data.pagination?.total)
        ? result.data.pagination.total
        : orders.length,
      orders,
      errorMessage: "",
      actionPaymentId: "",
      actionError: "",
    });
    return state;
  }

  async function runAction(paymentId, operation) {
    if (!paymentId || actionPaymentId) return { ok: false, duplicate: true };
    actionPaymentId = paymentId;
    setState({ actionPaymentId, actionError: "" });
    const result = await operation();
    actionPaymentId = "";
    if (!result?.ok) {
      setState({
        actionPaymentId: "",
        actionError: result?.error?.message || "The payment action failed.",
      });
      return result;
    }
    setState({ actionPaymentId: "", actionError: "" });
    return result;
  }

  function clear() {
    activeController?.abort();
    activeController = null;
    requestSequence += 1;
    lastLoadKey = null;
    actionPaymentId = "";
    setState({
      status: "idle", branchId: "", statusFilter: "",
      limit: 20, offset: 0, total: 0, orders: [],
      errorMessage: "", actionPaymentId: "", actionError: "",
    });
  }

  return {
    getState: () => state,
    load,
    ensureLoaded,
    clear,
    runAction,
  };
}

export function renderPaymentsHtml(state, {
  branchName = "",
  memberships = [],
  restaurantId = "",
  branchId = "",
  query = "",
  onPage,
} = {}) {
  if (state.status === "idle") {
    return `<section class="card table-card"><div class="table-card-head"><h2>Payment records</h2></div><p class="text-muted">Payment records have not been loaded yet.</p></section>`;
  }
  if (state.status === "loading") {
    return `<section class="card table-card"><div class="table-card-head"><h2>Payment records</h2></div><p class="text-muted">Loading live payment records…</p></section>`;
  }
  if (state.status === "empty_branch") {
    return `<section class="card table-card"><div class="table-card-head"><h2>Payment records</h2></div><p class="text-muted">Select an authorized branch to view payments.</p></section>`;
  }
  if (state.status === "forbidden" || state.status === "unauthenticated" || state.status === "error") {
    return `<section class="card table-card"><div class="table-card-head"><h2>Payment records</h2></div><p class="form-alert" role="alert">${h(state.errorMessage || "Unable to load branch payments.")}</p></section>`;
  }

  const canConfirm = canConfirmPayments({ memberships, restaurantId, branchId });
  const canRefund = canRefundPayments({ memberships, restaurantId, branchId });
  const rows = state.orders.filter((order) => {
    if (!query) return true;
    return JSON.stringify(order).toLowerCase().includes(query.toLowerCase());
  }).map((order) => {
    const paymentStatus = typeof order.payment_status === "string" ? order.payment_status : "";
    const paymentMethod = typeof order.payment_method === "string" ? order.payment_method : "";
    const amount = order.payment_amount;
    const currency = typeof order.payment_currency === "string" ? order.payment_currency : order.currency;
    const amountText = amount !== null && amount !== undefined && amount !== ""
      && Number.isFinite(Number(amount)) && currency
      ? money(Number(amount), currency)
      : "Not provided";
    const statusLabel = PAYMENT_STATUS_LABELS[paymentStatus] || (paymentStatus ? h(paymentStatus) : "Not provided");
    const methodLabel = PAYMENT_METHOD_LABELS[paymentMethod] || (paymentMethod ? h(paymentMethod) : "Not provided");
    const actions = [];
    const paymentId = order.payment_id;
    if (canConfirm && paymentStatus === "pending" && paymentId) {
      actions.push(`<button type="button" class="btn btn-outline btn-sm" data-payment-confirm="${h(paymentId)}" data-payment-method="${h(paymentMethod)}" ${state.actionPaymentId ? "disabled" : ""}>Confirm</button>`);
      actions.push(`<button type="button" class="btn btn-outline btn-sm" data-payment-reject="${h(paymentId)}" ${state.actionPaymentId ? "disabled" : ""}>Reject</button>`);
    }
    if (canRefund && paymentStatus === "paid" && paymentId) {
      actions.push(`<button type="button" class="btn btn-outline btn-sm" data-payment-refund="${h(paymentId)}" ${state.actionPaymentId ? "disabled" : ""}>Refund</button>`);
    }

    return `<tr>
      <td><span class="order-id">#${h(order.order_number || order.id || "Not provided")}</span><small class="text-muted">Payment: ${h(paymentId || "Not provided")}</small></td>
      <td>${h(order.customer_name || "Not provided")}</td>
      <td><span class="payment-method">${h(methodLabel)}</span></td>
      <td>${h(amountText)}</td>
      <td><span class="badge badge--${h(paymentStatus)}">${h(statusLabel)}</span></td>
      <td><span class="text-muted">${h(order.transaction_reference || "—")}</span><small class="text-muted">${h(order.payment_created_at || "Not provided")}</small></td>
      <td><div class="admin-action-row">${actions.join("") || '<span class="text-muted">—</span>'}</div></td>
    </tr>`;
  });

  const pagination = state.total
    ? `<div class="row admin-pagination">
        <button type="button" class="btn btn-outline btn-sm" data-payment-page="prev" ${state.offset === 0 ? "disabled" : ""}>Previous</button>
        <span class="text-muted">${state.offset + 1}–${Math.min(state.offset + state.limit, state.total)} of ${state.total}</span>
        <button type="button" class="btn btn-outline btn-sm" data-payment-page="next" ${state.offset + state.limit >= state.total ? "disabled" : ""}>Next</button>
      </div>`
    : "";

  return `<section class="card table-card payments-card">
    <div class="table-card-head"><div><h2>Payment records</h2><p class="text-muted text-sm">${h(branchName)} · ${rows.length} displayed transaction${rows.length === 1 ? "" : "s"}</p></div></div>
    ${state.actionError ? `<p class="form-alert" role="alert">${h(state.actionError)}</p>` : ""}
    ${table(["Order / Payment", "Customer", "Method", "Amount", "Status", "Reference / Created", "Actions"], rows, "No payment records found.")}
    ${pagination}
  </section>`;
}
