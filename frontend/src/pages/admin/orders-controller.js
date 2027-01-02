import { formatCurrency as money } from "../../utils/format-currency.js";
import { statusLabel } from "../../utils/order-status.js";
import { escapeHtml as h } from "../../utils/validators.js";

function table(heads, rows, emptyMessage = "Nothing to show.") {
  return `<div class="table-wrap"><table><thead><tr>${heads.map((x) => `<th>${x}</th>`).join("")}</tr></thead><tbody>${rows.join("") || `<tr class="empty"><td colspan="${heads.length}">${h(emptyMessage)}</td></tr>`}</tbody></table></div>`;
}

function badge(status) {
  return `<span class="badge badge--${h(status)}">${h(statusLabel(status))}</span>`;
}

export const ORDER_TRANSITIONS = {
  placed: ["accepted", "canceled"],
  accepted: ["preparing", "canceled"],
  preparing: ["ready", "canceled"],
  ready: ["completed", "canceled"],
  completed: [],
  canceled: [],
  refunded: [],
};

export const STATUS_ALLOWED_ROLES = {
  accepted: new Set(["admin", "manager", "cashier", "server"]),
  preparing: new Set(["admin", "manager", "cook"]),
  ready: new Set(["admin", "manager", "cook"]),
  completed: new Set(["admin", "manager", "cashier", "server"]),
  canceled: new Set(["admin", "manager", "cashier", "server", "cook"]),
};

const ACTION_LABEL = {
  accepted: "Accept",
  preparing: "Start preparing",
  ready: "Mark ready",
  completed: "Complete",
  canceled: "Cancel",
};

export function getAllowedOrderTransitions(currentStatus, memberships = [], restaurantId = "", branchId = "") {
  const transitions = ORDER_TRANSITIONS[currentStatus] ?? [];
  if (!transitions.length || !Array.isArray(memberships) || !branchId) return [];

  const activeRoles = new Set();
  for (const m of memberships) {
    if (m?.status !== "active") continue;
    if (restaurantId && m.restaurant_id !== restaurantId) continue;
    const role = typeof m.role === "string" ? m.role.trim().toLowerCase() : "";
    if (role === "admin" && m.branch_id === null) {
      activeRoles.add(role);
    } else if (role !== "admin" && m.branch_id === branchId) {
      activeRoles.add(role);
    }
  }

  return transitions.filter((nextStatus) => {
    const allowed = STATUS_ALLOWED_ROLES[nextStatus];
    if (!allowed) return false;
    for (const role of activeRoles) {
      if (allowed.has(role)) return true;
    }
    return false;
  });
}

export function getOrderTransitionFromClick(event) {
  const button = event?.target?.closest?.("[data-order-transition]");
  if (!button) return null;
  return {
    orderId: button.dataset.orderTransition,
    nextStatus: button.dataset.nextStatus,
  };
}

export function createOrdersController({ fetchOrders, onStateChange, onUnauthenticated } = {}) {
  let requestSequence = 0;
  let activeController = null;
  let state = {
    status: "idle",
    branchId: "",
    statusFilter: "",
    limit: 20,
    offset: 0,
    total: 0,
    orders: [],
    errorMessage: "",
  };

  function setState(nextState) {
    state = nextState;
    onStateChange?.(state);
  }

  function getState() {
    return state;
  }

  function clear() {
    activeController?.abort();
    activeController = null;
    requestSequence += 1;
    setState({
      status: "idle",
      branchId: "",
      statusFilter: "",
      limit: 20,
      offset: 0,
      total: 0,
      orders: [],
      errorMessage: "",
    });
  }

  async function load({ branchId, restaurantId = "", accessibleBranches = [], status = "", limit = 20, offset = 0 } = {}) {
    activeController?.abort();
    activeController = null;
    const seq = ++requestSequence;

    if (!branchId) {
      setState({
        status: "empty_branch",
        branchId: "",
        statusFilter: status,
        limit,
        offset: 0,
        total: 0,
        orders: [],
        errorMessage: "",
      });
      return state;
    }

    if (!accessibleBranches.some((branch) => branch.id === branchId)) {
      setState({
        status: "forbidden",
        branchId,
        statusFilter: status,
        limit,
        offset: 0,
        total: 0,
        orders: [],
        errorMessage: "You are not authorized to access this branch.",
      });
      return state;
    }

    const controller = typeof AbortController === "function" ? new AbortController() : null;
    activeController = controller;

    setState({
      status: "loading",
      branchId,
      statusFilter: status,
      limit,
      offset,
      total: 0,
      orders: [],
      errorMessage: "",
    });

    let result;
    try {
      result = await fetchOrders(branchId, {
        restaurantId: restaurantId || undefined,
        status: status || undefined,
        limit,
        offset,
        signal: controller?.signal,
      });
    } catch (error) {
      if (seq !== requestSequence || error?.name === "AbortError" || controller?.signal?.aborted) {
        return state;
      }
      setState({
        status: "error",
        branchId,
        statusFilter: status,
        limit,
        offset,
        total: 0,
        orders: [],
        errorMessage: "Unable to load branch orders.",
      });
      return state;
    }

    if (seq !== requestSequence || result?.aborted || controller?.signal?.aborted) return state;

    if (!result?.ok) {
      if (result?.status === 401) {
        setState({
          status: "unauthenticated",
          branchId,
          statusFilter: status,
          limit,
          offset: 0,
          total: 0,
          orders: [],
          errorMessage: result?.error?.message || "Your session has expired. Please sign in again.",
        });
        onUnauthenticated?.(result);
        return state;
      }
      if (result?.status === 403) {
        setState({
          status: "forbidden",
          branchId,
          statusFilter: status,
          limit,
          offset: 0,
          total: 0,
          orders: [],
          errorMessage: result?.error?.message || "You do not have permission to view orders for this branch.",
        });
        return state;
      }
      setState({
        status: "error",
        branchId,
        statusFilter: status,
        limit,
        offset,
        total: 0,
        orders: [],
        errorMessage: result?.error?.message || "Unable to load branch orders.",
      });
      return state;
    }

    const orders = result.data?.orders;
    const pagination = result.data?.pagination;
    if (!result.data?.success || !Array.isArray(orders) || !pagination || typeof pagination.total !== "number") {
      setState({
        status: "error",
        branchId,
        statusFilter: status,
        limit,
        offset,
        total: 0,
        orders: [],
        errorMessage: "The server returned an invalid orders response.",
      });
      return state;
    }

    setState({
      status: "ready",
      branchId,
      statusFilter: status,
      limit: pagination.limit,
      offset: pagination.offset,
      total: pagination.total,
      orders,
      errorMessage: "",
    });
    return state;
  }

  function applyOrderUpdate(updatedOrder) {
    if (!updatedOrder?.id) return;
    const nextOrders = state.orders.map((order) => (
      order.id === updatedOrder.id
        ? { ...order, status: updatedOrder.status, updated_at: updatedOrder.updated_at ?? order.updated_at }
        : order
    ));
    setState({ ...state, orders: nextOrders });
  }

  return { getState, clear, load, applyOrderUpdate };
}

export function renderOrdersHtml(state, { branchName = "", memberships = [], restaurantId = "", pendingOrderIds = new Set() } = {}) {
  if (!state || state.status === "idle" || state.status === "loading") {
    return '<p class="text-muted">Loading branch orders…</p>';
  }
  if (state.status === "empty_branch") {
    return '<section class="card pad"><h2>No active branch selected</h2><p class="text-muted">Select or activate a branch to view orders.</p></section>';
  }
  if (state.status === "unauthenticated") {
    return `<section class="card pad"><h2>Session expired</h2><p class="text-muted">${h(state.errorMessage)}</p></section>`;
  }
  if (state.status === "forbidden") {
    return `<section class="card pad"><h2>Access denied</h2><p class="text-muted">${h(state.errorMessage)}</p></section>`;
  }
  if (state.status === "error") {
    return `<section class="card pad"><h2>Unable to load orders</h2><p class="text-muted">${h(state.errorMessage)}</p></section>`;
  }

  const orders = Array.isArray(state.orders) ? state.orders : [];
  const rows = orders.map((order) => {
    const currency = String(order.currency || "USD").trim();
    const total = money(Number(order.total || 0), currency);
    const created = order.created_at ? new Date(order.created_at).toLocaleString() : "";
    const isPending = pendingOrderIds?.has(order.id);
    const transitions = getAllowedOrderTransitions(order.status, memberships, restaurantId, state.branchId);
    const actionButtons = transitions.map((nextStatus) => (
      `<button type="button" class="btn btn-outline btn-sm" data-order-transition="${h(order.id)}" data-next-status="${h(nextStatus)}" ${isPending ? "disabled" : ""}>${h(isPending ? "Updating…" : (ACTION_LABEL[nextStatus] ?? statusLabel(nextStatus)))}</button>`
    )).join("");
    return `<tr><td>#${h(order.order_number || order.id)}</td><td>${h(order.customer_name || "Customer")}</td><td>${h(order.order_type || "")}</td><td>${h(total)}</td><td>${badge(order.status)}</td><td>${h(created)}</td><td><div class="admin-action-row"><button type="button" class="btn btn-outline btn-sm" data-branch-order-view="${h(order.id)}">Details</button>${actionButtons}</div></td></tr>`;
  });

  const start = state.total === 0 ? 0 : state.offset + 1;
  const end = Math.min(state.offset + orders.length, state.total);
  const hasPrev = state.offset > 0;
  const hasNext = state.offset + state.limit < state.total;

  return `<section class="card pad"><div class="row"><h2>Orders${branchName ? ` · ${h(branchName)}` : ""}</h2><span class="text-muted">Showing ${start}–${end} of ${state.total}</span></div>`
    + table(["Order", "Customer", "Type", "Total", "Status", "Created", "Action"], rows, "No orders found for this branch.")
    + `<div class="row" style="margin-top:1rem;"><button type="button" class="btn btn-outline btn-sm" data-orders-page="prev" ${hasPrev ? "" : "disabled"}>Previous</button><button type="button" class="btn btn-outline btn-sm" data-orders-page="next" ${hasNext ? "" : "disabled"}>Next</button></div></section>`;
}

export function createOrderDetailsController({ fetchOrderDetails, onStateChange, onUnauthenticated } = {}) {
  let requestSequence = 0;
  let activeController = null;
  let state = {
    status: "idle",
    branchId: "",
    orderId: "",
    details: null,
    errorMessage: "",
  };

  function setState(nextState) {
    state = nextState;
    onStateChange?.(state);
  }

  function getState() {
    return state;
  }

  function clear() {
    activeController?.abort();
    activeController = null;
    requestSequence += 1;
    setState({
      status: "idle",
      branchId: "",
      orderId: "",
      details: null,
      errorMessage: "",
    });
  }

  async function load({ branchId, orderId, restaurantId = "", accessibleBranches = [], loadedOrders = [] } = {}) {
    activeController?.abort();
    activeController = null;
    const seq = ++requestSequence;

    if (!branchId || !accessibleBranches.some((branch) => branch.id === branchId)) {
      setState({
        status: "forbidden",
        branchId: branchId || "",
        orderId: orderId || "",
        details: null,
        errorMessage: "You are not authorized to access this branch.",
      });
      return state;
    }

    if (!orderId || !loadedOrders.some((order) => order.id === orderId)) {
      setState({
        status: "not_found",
        branchId,
        orderId: orderId || "",
        details: null,
        errorMessage: "Order not found in the selected branch.",
      });
      return state;
    }

    const controller = typeof AbortController === "function" ? new AbortController() : null;
    activeController = controller;

    setState({
      status: "loading",
      branchId,
      orderId,
      details: null,
      errorMessage: "",
    });

    let result;
    try {
      result = await fetchOrderDetails(branchId, orderId, {
        restaurantId: restaurantId || undefined,
        signal: controller?.signal,
      });
    } catch (error) {
      if (seq !== requestSequence || error?.name === "AbortError" || controller?.signal?.aborted) {
        return state;
      }
      setState({
        status: "error",
        branchId,
        orderId,
        details: null,
        errorMessage: "Unable to load order details.",
      });
      return state;
    }

    if (seq !== requestSequence || result?.aborted || controller?.signal?.aborted) return state;

    if (!result?.ok) {
      if (result?.status === 401) {
        setState({
          status: "unauthenticated",
          branchId,
          orderId,
          details: null,
          errorMessage: result?.error?.message || "Your session has expired. Please sign in again.",
        });
        onUnauthenticated?.(result);
        return state;
      }
      if (result?.status === 403) {
        setState({
          status: "forbidden",
          branchId,
          orderId,
          details: null,
          errorMessage: result?.error?.message || "You do not have permission to view this order.",
        });
        return state;
      }
      if (result?.status === 404) {
        setState({
          status: "not_found",
          branchId,
          orderId,
          details: null,
          errorMessage: result?.error?.message || "Order not found.",
        });
        return state;
      }
      setState({
        status: "error",
        branchId,
        orderId,
        details: null,
        errorMessage: result?.error?.message || "Unable to load order details.",
      });
      return state;
    }

    if (!result.data?.success || !result.data?.order) {
      setState({
        status: "error",
        branchId,
        orderId,
        details: null,
        errorMessage: "The server returned an invalid order detail response.",
      });
      return state;
    }

    setState({
      status: "ready",
      branchId,
      orderId,
      details: {
        branch: result.data.branch ?? null,
        order: result.data.order,
        customer: result.data.customer ?? null,
        items: Array.isArray(result.data.items) ? result.data.items : [],
      },
      errorMessage: "",
    });
    return state;
  }

  function applyOrderUpdate(updatedOrder) {
    if (!updatedOrder?.id || state.status !== "ready" || state.details?.order?.id !== updatedOrder.id) return;
    setState({
      ...state,
      details: {
        ...state.details,
        order: {
          ...state.details.order,
          status: updatedOrder.status,
          updated_at: updatedOrder.updated_at ?? state.details.order.updated_at,
        },
      },
    });
  }

  return { getState, clear, load, applyOrderUpdate };
}

export function createOrderStatusController({ updateStatus, onPendingChange, onSuccess, onError, onUnauthenticated } = {}) {
  const pendingOrderIds = new Set();

  function isPending(orderId) {
    return pendingOrderIds.has(orderId);
  }

  function getPendingIds() {
    return new Set(pendingOrderIds);
  }

  async function transition({ orderId, nextStatus, branchId, restaurantId = "", accessibleBranches = [], loadedOrders = [], memberships = [], note = null } = {}) {
    if (!orderId || pendingOrderIds.has(orderId)) {
      return { ok: false, duplicate: true };
    }
    if (!branchId || !accessibleBranches.some((branch) => branch.id === branchId)) {
      const error = { ok: false, status: 403, message: "You are not authorized to update orders for this branch." };
      onError?.(error);
      return error;
    }

    const order = loadedOrders.find((item) => item.id === orderId);
    if (!order || (order.branch_id && order.branch_id !== branchId)) {
      const error = { ok: false, status: 404, message: "Order not found in the selected branch." };
      onError?.(error);
      return error;
    }

    const allowed = getAllowedOrderTransitions(order.status, memberships, restaurantId, branchId);
    if (!allowed.includes(nextStatus)) {
      const error = { ok: false, status: 409, message: `Order cannot move from ${order.status} to ${nextStatus}.` };
      onError?.(error);
      return error;
    }

    pendingOrderIds.add(orderId);
    onPendingChange?.(getPendingIds());

    try {
      const result = await updateStatus(orderId, { status: nextStatus, note });
      if (!result?.ok) {
        if (result?.status === 401) {
          onUnauthenticated?.(result);
        } else {
          onError?.({ ok: false, status: result?.status ?? 0, message: result?.error?.message || "Unable to update order status." });
        }
        return { ok: false, status: result?.status ?? 0, message: result?.error?.message || "Unable to update order status." };
      }

      const updatedOrder = result.data?.order;
      if (!result.data?.success || !updatedOrder) {
        const error = { ok: false, status: 500, message: "The server returned an invalid status update response." };
        onError?.(error);
        return error;
      }

      onSuccess?.(updatedOrder);
      return { ok: true, order: updatedOrder };
    } catch {
      const error = { ok: false, status: 0, message: "Unable to update order status." };
      onError?.(error);
      return error;
    } finally {
      pendingOrderIds.delete(orderId);
      onPendingChange?.(getPendingIds());
    }
  }

  return { isPending, getPendingIds, transition };
}

export function renderOrderDetailsHtml(state, { memberships = [], restaurantId = "", pendingOrderIds = new Set(), statusError = "" } = {}) {
  const closeBtn = '<button type="button" class="btn btn-outline" data-close>Close</button>';
  if (!state || state.status === "idle" || state.status === "loading") {
    return `<h2>Order details</h2><p class="text-muted">Loading order details…</p>${closeBtn}`;
  }
  if (state.status === "unauthenticated") {
    return `<h2>Session expired</h2><p class="text-muted">${h(state.errorMessage)}</p>${closeBtn}`;
  }
  if (state.status === "forbidden") {
    return `<h2>Access denied</h2><p class="text-muted">${h(state.errorMessage)}</p>${closeBtn}`;
  }
  if (state.status === "not_found") {
    return `<h2>Order not found</h2><p class="text-muted">${h(state.errorMessage)}</p>${closeBtn}`;
  }
  if (state.status === "error") {
    return `<h2>Unable to load order details</h2><p class="text-muted">${h(state.errorMessage)}</p>${closeBtn}`;
  }

  const { order, customer, items } = state.details;
  const currency = String(order.currency || "USD").trim();
  const created = order.created_at ? new Date(order.created_at).toLocaleString() : "";

  const itemsHtml = items.length
    ? `<ul>${items.map((item) => {
        const unitPrice = money(Number(item.unit_price || 0), currency);
        const lineTotal = money(Number(item.line_total || 0), currency);
        const prep = item.preparation_status ? ` · ${h(item.preparation_status)}` : "";
        const modifiers = Array.isArray(item.modifiers) && item.modifiers.length
          ? `<ul>${item.modifiers.map((mod) => `<li>+ ${h(mod.name)} (${h(money(Number(mod.additional_price || 0), currency))})</li>`).join("")}</ul>`
          : "";
        const instructions = item.special_instructions
          ? `<p class="text-muted"><small>Note: ${h(item.special_instructions)}</small></p>`
          : "";
        return `<li><div><b>${h(String(item.quantity))}× ${h(item.item_name)}</b> (${h(unitPrice)} each) — <b>${h(lineTotal)}</b><span class="text-muted">${prep}</span></div>${modifiers}${instructions}</li>`;
      }).join("")}</ul>`
    : '<p class="text-muted">No items found for this order.</p>';

  const actionButtons = getAllowedOrderTransitions(order.status, memberships, restaurantId, state.branchId)
    .map((nextStatus) => {
      const isPending = pendingOrderIds?.has(order.id);
      return `<button type="button" class="btn btn-outline btn-sm" data-order-transition="${h(order.id)}" data-next-status="${h(nextStatus)}" ${isPending ? "disabled" : ""}>${h(isPending ? "Updating…" : (ACTION_LABEL[nextStatus] ?? statusLabel(nextStatus)))}</button>`;
    }).join("");

  return `<h2>#${h(order.order_number || order.id)}</h2>
    <div class="menu-view-details">
      <p><span class="text-muted">Customer</span><b>${h(customer?.full_name || "Customer")}</b></p>
      <p><span class="text-muted">Type</span><b>${h(order.order_type || "")}</b></p>
      <p><span class="text-muted">Status</span><b>${h(statusLabel(order.status))}</b></p>
      <p><span class="text-muted">Subtotal</span><b>${h(money(Number(order.subtotal || 0), currency))}</b></p>
      <p><span class="text-muted">Total</span><b>${h(money(Number(order.total || 0), currency))}</b></p>
      ${created ? `<p><span class="text-muted">Created</span><b>${h(created)}</b></p>` : ""}
      ${order.customer_note ? `<p><span class="text-muted">Customer note</span><b>${h(order.customer_note)}</b></p>` : ""}
    </div>
    ${statusError ? `<p class="menu-image-error" role="alert">${h(statusError)}</p>` : ""}
    ${actionButtons ? `<div class="row" style="margin-bottom:1rem;">${actionButtons}</div>` : ""}
    <h3>Items</h3>
    ${itemsHtml}
    ${closeBtn}`;
}
