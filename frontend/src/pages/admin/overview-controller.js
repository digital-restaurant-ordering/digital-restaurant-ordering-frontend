
import { formatCurrency as money } from "../../utils/format-currency.js";
import { statusLabel } from "../../utils/order-status.js";
import { escapeHtml as h } from "../../utils/validators.js";

function table(heads, rows, emptyMessage = "Nothing to show.") {
  return `
    <div class="table-wrap">
      <table>
        <thead>
          <tr>${heads.map((x) => `<th>${h(x)}</th>`).join("")}</tr>
        </thead>
        <tbody>
          ${rows.join("") || `
            <tr class="empty">
              <td colspan="${heads.length}">${h(emptyMessage)}</td>
            </tr>
          `}
        </tbody>
      </table>
    </div>
  `;
}

function card(title, body, meta = "") {
  return `
    <section class="card pad">
      <div class="row">
        <h2>${h(title)}</h2>
        ${meta}
      </div>
      ${body}
    </section>
  `;
}

function badge(status) {
  const safeStatus = String(status || "").toLowerCase();

  return `
    <span class="badge badge--${h(safeStatus)}">
      ${h(statusLabel(safeStatus))}
    </span>
  `;
}

function number(value) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function formatNumber(value) {
  return new Intl.NumberFormat().format(number(value));
}

function getStatusCount(entries, statuses) {
  return entries
    .filter((entry) => statuses.includes(String(entry.status).toLowerCase()))
    .reduce((total, entry) => total + number(entry.count), 0);
}

function renderMetric(title, value, description, iconName) {
  return `
    <section class="card pad overview-metric">
      <div class="row">
        <span class="text-muted">${h(title)}</span>
        <span class="material-icons" aria-hidden="true">${h(iconName)}</span>
      </div>
      <strong>${h(String(value))}</strong>
      <small class="text-muted">${h(description)}</small>
    </section>
  `;
}

function renderStatusChart(entries) {
  if (!entries.length) {
    return `<p class="text-muted">No order status data available yet.</p>`;
  }

  const total = entries.reduce(
    (sum, entry) => sum + number(entry.count),
    0,
  );

  const max = Math.max(
    ...entries.map((entry) => number(entry.count)),
    1,
  );

  return `
    <div class="overview-status-chart">
      ${entries.map((entry) => {
    const count = number(entry.count);
    const percentage = total
      ? Math.round((count / total) * 100)
      : 0;

    return `
          <div class="overview-chart-item">
            <div class="row">
              <span>${h(statusLabel(entry.status))}</span>
              <strong>${formatNumber(count)}</strong>
            </div>

            <div
              class="overview-bar-track"
              role="progressbar"
              aria-label="${h(statusLabel(entry.status))}"
              aria-valuenow="${count}"
              aria-valuemin="0"
              aria-valuemax="${max}"
            >
              <div
                class="overview-bar"
                style="width:${Math.max(0, Math.min(100, (count / max) * 100))}%"
              ></div>
            </div>

            <small class="text-muted">${percentage}% of orders</small>
          </div>
        `;
  }).join("")}
    </div>
  `;
}

function renderSalesChart(entries) {
  if (!entries.length) {
    return `
      <div class="overview-chart-empty">
        <p class="text-muted">
          Daily sales data is not available from the current API response.
        </p>
      </div>
    `;
  }

  const max = Math.max(
    ...entries.map((entry) => number(entry.amount)),
    1,
  );

  return `
    <div class="overview-sales-chart">
      ${entries.map((entry) => {
    const amount = number(entry.amount);
    const height = Math.max(3, (amount / max) * 150);

    return `
          <div class="overview-sales-column">
            <strong>${h(money(amount, entry.currency || "USD"))}</strong>
            <div class="overview-sales-bar-wrap">
              <div
                class="overview-sales-bar"
                style="height:${height}px"
                title="${h(money(amount, entry.currency || "USD"))}"
              ></div>
            </div>
            <small>${h(entry.label || entry.date || "")}</small>
          </div>
        `;
  }).join("")}
    </div>
  `;
}

export function createOverviewController({
  fetchSummary,
  fetchRestaurantSummary,
  onStateChange,
  onUnauthenticated,
} = {}) {
  let requestSequence = 0;
  let activeController = null;

  let state = {
    status: "idle",
    scope: "branch",
    branchId: "",
    restaurantId: "",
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
      scope: "branch",
      branchId: "",
      restaurantId: "",
      summary: null,
      errorMessage: "",
    });
  }

  async function load({
    scope = "branch",
    branchId = "",
    restaurantId = "",
    accessibleBranches = [],
    isRestaurantAdmin = false,
  } = {}) {
    activeController?.abort();
    activeController = null;

    const seq = ++requestSequence;
    const isRestaurantScope = scope === "restaurant";

    const baseState = {
      scope: isRestaurantScope ? "restaurant" : "branch",
      branchId: isRestaurantScope ? "" : branchId,
      restaurantId,
      summary: null,
      errorMessage: "",
    };

    if (isRestaurantScope) {
      if (!restaurantId) {
        setState({
          ...baseState,
          status: "error",
          errorMessage: "A restaurant must be selected.",
        });
        return state;
      }

      if (!isRestaurantAdmin) {
        setState({
          ...baseState,
          status: "forbidden",
          errorMessage: "Only a restaurant-wide Admin can view all-branch metrics.",
        });
        return state;
      }

      if (typeof fetchRestaurantSummary !== "function") {
        setState({
          ...baseState,
          status: "error",
          errorMessage: "Restaurant dashboard service is unavailable.",
        });
        return state;
      }
    } else {
      if (!branchId) {
        setState({
          ...baseState,
          status: "empty_branch",
        });
        return state;
      }

      if (!accessibleBranches.some((branch) => branch.id === branchId)) {
        setState({
          ...baseState,
          status: "forbidden",
          errorMessage: "You are not authorized to access this branch.",
        });
        return state;
      }

      if (typeof fetchSummary !== "function") {
        setState({
          ...baseState,
          status: "error",
          errorMessage: "Branch dashboard service is unavailable.",
        });
        return state;
      }
    }

    const controller =
      typeof AbortController === "function"
        ? new AbortController()
        : null;

    activeController = controller;

    setState({
      ...baseState,
      status: "loading",
    });

    let result;

    try {
      result = isRestaurantScope
        ? await fetchRestaurantSummary(restaurantId, {
          signal: controller?.signal,
        })
        : await fetchSummary(branchId, {
          restaurantId: restaurantId || undefined,
          signal: controller?.signal,
        });
    } catch (error) {
      if (
        seq !== requestSequence ||
        error?.name === "AbortError" ||
        controller?.signal?.aborted
      ) {
        return state;
      }

      setState({
        ...baseState,
        status: "error",
        errorMessage: isRestaurantScope
          ? "Unable to load restaurant dashboard summary."
          : "Unable to load branch dashboard summary.",
      });

      return state;
    }

    if (
      seq !== requestSequence ||
      result?.aborted ||
      controller?.signal?.aborted
    ) {
      return state;
    }

    if (!result?.ok) {
      if (result?.status === 401) {
        setState({
          ...baseState,
          status: "unauthenticated",
          errorMessage:
            result?.error?.message ||
            "Your session has expired. Please sign in again.",
        });

        onUnauthenticated?.(result);
        return state;
      }

      if (result?.status === 403) {
        setState({
          ...baseState,
          status: "forbidden",
          errorMessage:
            result?.error?.message ||
            "You do not have permission to view this dashboard.",
        });

        return state;
      }

      setState({
        ...baseState,
        status: "error",
        errorMessage:
          result?.error?.message ||
          (isRestaurantScope
            ? "Unable to load restaurant dashboard summary."
            : "Unable to load branch dashboard summary."),
      });

      return state;
    }

    const summary = result.data?.summary;

    if (
      !result.data?.success ||
      !summary ||
      typeof summary.total_orders !== "number"
    ) {
      setState({
        ...baseState,
        status: "error",
        errorMessage: "The server returned an invalid dashboard summary response.",
      });

      return state;
    }

    setState({
      ...baseState,
      status: "ready",
      summary,
      errorMessage: "",
    });

    return state;
  }

  return { getState, clear, load };
}

export function renderOverviewHtml(
  state,
  { branchName = "", restaurantName = "" } = {},
) {
  if (!state || state.status === "idle" || state.status === "loading") {
    return `
      <p class="text-muted">
        Loading ${state?.scope === "restaurant" ? "restaurant" : "branch"} overview…
      </p>
    `;
  }

  const isRestaurantScope = state.scope === "restaurant";
  const subjectName = isRestaurantScope ? restaurantName : branchName;

  if (state.status === "empty_branch") {
    return `
      <section class="card pad">
        <h2>No active branch selected</h2>
        <p class="text-muted">Select an assigned branch to view dashboard metrics.</p>
      </section>
    `;
  }

  if (state.status === "unauthenticated") {
    return `
      <section class="card pad">
        <h2>Session expired</h2>
        <p class="text-muted">${h(state.errorMessage)}</p>
      </section>
    `;
  }

  if (state.status === "forbidden") {
    return `
      <section class="card pad">
        <h2>Access denied</h2>
        <p class="text-muted">${h(state.errorMessage)}</p>
      </section>
    `;
  }

  if (state.status === "error") {
    return `
      <section class="card pad">
        <h2>Unable to load dashboard overview</h2>
        <p class="text-muted">${h(state.errorMessage)}</p>
      </section>
    `;
  }

  const summary = state.summary;

  const periodScope =
    summary.period?.scope === "all_time"
      ? "All-time"
      : String(summary.period?.scope ?? "All-time");

  const salesEntries = Array.isArray(summary.sales_by_currency)
    ? summary.sales_by_currency
    : [];

  const statusEntries = Array.isArray(summary.orders_by_status)
    ? summary.orders_by_status
    : [];

  const recentOrders = Array.isArray(summary.recent_orders)
    ? summary.recent_orders
    : [];

  // Supports daily_sales or sales_by_day if the backend provides it.
  const dailySales = Array.isArray(summary.daily_sales)
    ? summary.daily_sales
    : Array.isArray(summary.sales_by_day)
      ? summary.sales_by_day
      : [];

  const chartEntries = dailySales.map((entry) => ({
    date: entry.date || entry.day || "",
    label: entry.label || entry.day_label || entry.date || "",
    amount: number(entry.amount ?? entry.total ?? entry.revenue),
    currency: entry.currency || "USD",
  }));

  const scopeDescription = isRestaurantScope
    ? "All active branches"
    : branchName || "Selected branch";

  const completedOrders = getStatusCount(
    statusEntries,
    ["completed"],
  );

  const pendingOrders = getStatusCount(
    statusEntries,
    ["placed", "accepted", "preparing", "ready"],
  );

  const canceledOrders = getStatusCount(
    statusEntries,
    ["canceled", "cancelled"],
  );

  const metricCards = [
    renderMetric(
      "Total Orders",
      formatNumber(summary.total_orders),
      `${periodScope} · ${scopeDescription}`,
      "receipt_long",
    ),

    renderMetric(
      "Completed Orders",
      formatNumber(completedOrders),
      "Successfully completed",
      "check_circle",
    ),

    renderMetric(
      "Pending Orders",
      formatNumber(pendingOrders),
      "Awaiting completion",
      "pending_actions",
    ),

    renderMetric(
      "Canceled Orders",
      formatNumber(canceledOrders),
      "Canceled or cancelled",
      "cancel",
    ),
  ];

  const revenueCards = salesEntries.length
    ? salesEntries.map((entry) => {
      const currency = String(entry.currency || "USD").trim();
      const amount = money(
        number(entry.gross_paid_revenue),
        currency,
      );

      return renderMetric(
        `Gross Paid (${currency})`,
        amount,
        `${formatNumber(entry.paid_payment_count)} paid payments`,
        "payments",
      );
    })
    : [
      renderMetric(
        "Gross Paid Revenue",
        money(0, "USD"),
        "No paid payments recorded",
        "payments",
      ),
    ];

  const recentRows = recentOrders.map((order) => {
    const currency = String(order.currency || "USD").trim();
    const total = money(number(order.total), currency);

    const created = order.created_at
      ? new Date(order.created_at).toLocaleString()
      : "";

    const branchCell = isRestaurantScope
      ? `<td>${h(order.branch_name || "Branch")}</td>`
      : "";

    return `
      <tr>
        <td>#${h(order.order_number || order.id)}</td>
        ${branchCell}
        <td>${h(order.customer_name || "Customer")}</td>
        <td>${h(order.order_type || "")}</td>
        <td>${h(total)}</td>
        <td>${badge(order.status)}</td>
        <td>${h(created)}</td>
      </tr>
    `;
  });

  const recentHeaders = isRestaurantScope
    ? ["Order", "Branch", "Customer", "Type", "Total", "Status", "Created"]
    : ["Order", "Customer", "Type", "Total", "Status", "Created"];

  const emptyOrdersMessage = isRestaurantScope
    ? "No recent orders across active branches."
    : "No recent orders for this branch; No orders recorded for this branch yet.";

  return `
    <div class="overview-heading">
      <p class="text-muted">
        ${h(subjectName || (isRestaurantScope ? "Restaurant overview" : "Branch overview"))}
        · ${h(periodScope)} · ${h(scopeDescription)}
      </p>
    </div>

    <div class="stats overview-metrics">
      ${metricCards.join("")}
    </div>

    <div class="stats overview-revenue">
      ${revenueCards.join("")}
    </div>

    <div class="split overview-charts">
      ${card(
    "Orders by Status",
    renderStatusChart(statusEntries),
    `<span class="text-muted">${formatNumber(summary.total_orders)} total</span>`,
  )}

      ${card(
    "Daily Sales",
    renderSalesChart(chartEntries),
    `<span class="text-muted">${chartEntries.length} data points</span>`,
  )}
    </div>

    ${card(
    "Recent Orders",
    table(
      recentHeaders,
      recentRows,
      emptyOrdersMessage,
    ),
    '<span class="text-muted">Latest 5</span>',
  )}

    <p class="text-muted">
      Revenue represents gross paid payments grouped by currency.
      Net revenue after refunds and fees is not calculated.
    </p>
  `;
}

export function getDataBadgeText(routeName, viewState) {
  if (routeName !== "overview" && routeName !== "orders" && routeName !== "payments") {
    return "Demo data";
  }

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
