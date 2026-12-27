import { formatCurrency as money } from "../../utils/format-currency.js";
import { statusLabel } from "../../utils/order-status.js";
import { escapeHtml as h } from "../../utils/validators.js";

function table(heads, rows, emptyMessage = "Nothing to show.") {
  return `<div class="table-wrap"><table><thead><tr>${heads.map((x) => `<th>${x}</th>`).join("")}</tr></thead><tbody>${rows.join("") || `<tr class="empty"><td colspan="${heads.length}">${h(emptyMessage)}</td></tr>`}</tbody></table></div>`;
}

function card(title, body, meta = "") {
  return `<section class="card pad"><div class="row"><h2>${title}</h2>${meta}</div>${body}</section>`;
}

function badge(status) {
  return `<span class="badge badge--${h(status)}">${h(statusLabel(status))}</span>`;
}

export function createOverviewController({ fetchSummary, onStateChange, onUnauthenticated } = {}) {
  let requestSequence = 0;
  let activeController = null;
  let state = {
    status: "idle",
    branchId: "",
    summary: null,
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
      summary: null,
      errorMessage: "",
    });
  }

  async function load({ branchId, restaurantId = "", accessibleBranches = [] } = {}) {
    activeController?.abort();
    activeController = null;
    const seq = ++requestSequence;

    if (!branchId) {
      setState({
        status: "empty_branch",
        branchId: "",
        summary: null,
        errorMessage: "",
      });
      return state;
    }

    if (!accessibleBranches.some((branch) => branch.id === branchId)) {
      setState({
        status: "forbidden",
        branchId,
        summary: null,
        errorMessage: "You are not authorized to access this branch.",
      });
      return state;
    }

    const controller = typeof AbortController === "function" ? new AbortController() : null;
    activeController = controller;

    setState({
      status: "loading",
      branchId,
      summary: null,
      errorMessage: "",
    });

    let result;
    try {
      result = await fetchSummary(branchId, {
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
        summary: null,
        errorMessage: "Unable to load branch dashboard summary.",
      });
      return state;
    }

    if (seq !== requestSequence || result?.aborted || controller?.signal?.aborted) return state;

    if (!result?.ok) {
      if (result?.status === 401) {
        setState({
          status: "unauthenticated",
          branchId,
          summary: null,
          errorMessage: result?.error?.message || "Your session has expired. Please sign in again.",
        });
        onUnauthenticated?.(result);
        return state;
      }
      if (result?.status === 403) {
        setState({
          status: "forbidden",
          branchId,
          summary: null,
          errorMessage: result?.error?.message || "You do not have permission to view this branch.",
        });
        return state;
      }
      setState({
        status: "error",
        branchId,
        summary: null,
        errorMessage: result?.error?.message || "Unable to load branch dashboard summary.",
      });
      return state;
    }

    const summary = result.data?.summary;
    if (!result.data?.success || !summary || typeof summary.total_orders !== "number") {
      setState({
        status: "error",
        branchId,
        summary: null,
        errorMessage: "The server returned an invalid dashboard summary response.",
      });
      return state;
    }

    setState({
      status: "ready",
      branchId,
      summary,
      errorMessage: "",
    });
    return state;
  }

  return { getState, clear, load };
}

export function renderOverviewHtml(state, { branchName = "" } = {}) {
  if (!state || state.status === "idle" || state.status === "loading") {
    return '<p class="text-muted">Loading branch overview…</p>';
  }
  if (state.status === "empty_branch") {
    return '<section class="card pad"><h2>No active branch selected</h2><p class="text-muted">Select or activate a branch to view dashboard metrics.</p></section>';
  }
  if (state.status === "unauthenticated") {
    return `<section class="card pad"><h2>Session expired</h2><p class="text-muted">${h(state.errorMessage)}</p></section>`;
  }
  if (state.status === "forbidden") {
    return `<section class="card pad"><h2>Access denied</h2><p class="text-muted">${h(state.errorMessage)}</p></section>`;
  }
  if (state.status === "error") {
    return `<section class="card pad"><h2>Unable to load dashboard overview</h2><p class="text-muted">${h(state.errorMessage)}</p></section>`;
  }

  const summary = state.summary;
  const periodScope = summary.period?.scope === "all_time" ? "All-time" : String(summary.period?.scope ?? "All-time");
  const salesEntries = Array.isArray(summary.sales_by_currency) ? summary.sales_by_currency : [];
  const statusEntries = Array.isArray(summary.orders_by_status) ? summary.orders_by_status : [];
  const recentOrders = Array.isArray(summary.recent_orders) ? summary.recent_orders : [];

  const statCards = [
    `<div class="card pad"><div class="row"><span class="text-muted">Total Orders</span></div><strong>${h(String(summary.total_orders))}</strong><small class="text-muted">${h(periodScope)}${branchName ? ` · ${h(branchName)}` : ""}</small></div>`,
    ...(salesEntries.length
      ? salesEntries.map((entry) => {
          const currency = String(entry.currency || "USD").trim();
          const amount = money(Number(entry.gross_paid_revenue || 0), currency);
          return `<div class="card pad"><div class="row"><span class="text-muted">Gross Paid (${h(currency)})</span></div><strong>${h(amount)}</strong><small class="text-muted">${h(String(entry.paid_payment_count ?? 0))} paid payments · ${h(periodScope)}</small></div>`;
        })
      : [`<div class="card pad"><div class="row"><span class="text-muted">Gross Paid Revenue</span></div><strong>$0.00</strong><small class="text-muted">No paid payments · ${h(periodScope)}</small></div>`]),
  ];

  const maxStatusCount = Math.max(...statusEntries.map((entry) => Number(entry.count || 0)), 1);
  const statusBody = statusEntries.length
    ? statusEntries.map((entry) => {
        const count = Number(entry.count || 0);
        return `<div class="row"><span>${h(statusLabel(entry.status))}</span><span>${h(String(count))} orders</span></div><progress class="${h(entry.status)}" max="${maxStatusCount}" value="${count}"></progress>`;
      }).join("")
    : '<p class="text-muted">No orders recorded for this branch yet.</p>';

  const recentRows = recentOrders.map((order) => {
    const currency = String(order.currency || "USD").trim();
    const total = money(Number(order.total || 0), currency);
    const created = order.created_at ? new Date(order.created_at).toLocaleString() : "";
    return `<tr><td>#${h(order.order_number || order.id)}</td><td>${h(order.customer_name || "Customer")}</td><td>${h(order.order_type || "")}</td><td>${h(total)}</td><td>${badge(order.status)}</td><td>${h(created)}</td></tr>`;
  });

  return `<p class="text-muted">Reporting period: <strong>${h(periodScope)}</strong> (gross paid payments grouped by currency; net of partial refunds is not computed).</p>`
    + `<div class="stats">${statCards.join("")}</div>`
    + `<div class="split">${card("Order Status Summary", statusBody, `<span class="text-muted">${h(periodScope)}</span>`)}${card("Recent Orders", table(["Order", "Customer", "Type", "Total", "Status", "Created"], recentRows, "No recent orders for this branch."), '<span class="text-muted">Latest 5</span>')}</div>`;
}

export function getDataBadgeText(routeName, viewState) {
  if (routeName !== "overview" && routeName !== "orders") return "Demo data";
  switch (viewState?.status) {
    case "ready":
      return "Live data";
    case "loading":
    case "idle":
      return "Loading";
    case "empty_branch":
      return "No branch";
    case "forbidden":
      return "Access denied";
    case "unauthenticated":
      return "Session expired";
    case "error":
    default:
      return "Unavailable";
  }
}
