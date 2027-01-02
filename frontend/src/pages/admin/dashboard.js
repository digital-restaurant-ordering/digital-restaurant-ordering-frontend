
import { renderSidebar, NAV, icon, pageHref } from "../../components/admin/sidebar.js";
import { showToast } from "../../components/common/toast.js";
import {
  orderService,
  getBranchDashboardSummary,
  getRestaurantDashboardSummary,
  getBranchOrderDetails,
  getBranchOrders,
  updateOrderStatus,
  orderTotal,
  NEXT_STATUS,
} from "../../services/order.service.js";
import {
  createOverviewController,
  getDataBadgeText,
  renderOverviewHtml,
} from "./overview-controller.js";
import { bindAdminNavigation, getAdminPageTitle } from "./admin-router.js";
import {
  createOrderDetailsController,
  createOrderStatusController,
  createOrdersController,
  getOrderTransitionFromClick,
  renderOrderDetailsHtml,
  renderOrdersHtml,
} from "./orders-controller.js";
import { paymentService } from "../../services/payment.service.js";
import { addStaff, deactivateStaff, listStaff, updateStaff } from "../../services/staff.service.js";
import {
  createPaymentsController,
  renderPaymentsHtml,
  canConfirmPayments,
  canRefundPayments,
  PAYMENT_STATUS_LABELS,
} from "./payments-controller.js";
import {
  listCategories,
  createCategory,
} from "../../services/category.service.js";
import { listMenu } from "../../services/menu.service.js";
import { adminService } from "../../services/admin-collections.js";
import { statusLabel } from "../../utils/order-status.js";
import { formatCurrency as money } from "../../utils/format-currency.js";
import { escapeHtml as h } from "../../utils/validators.js";
import { SECTIONS } from "./sections.js";
import { ROUTES } from "../../config/app-config.js";
import {
  isFirebaseConfigured,
  getIdToken,
  waitForAuthReady,
} from "../../services/auth.service.js";
import { userService } from "../../services/user.service.js";
import { authState, isCurrentFirebaseUser } from "../../state/auth.state.js";
import {
  getDashboardRestaurants,
  hasDashboardMembership,
  hasRestaurantWideAdminMembership,
  hasUnscopedManagerMembership,
  getInitialDashboardRestaurantId,
  readDashboardBranches,
  readIdentityContext,
} from "../../state/identity-context.js";
import {
  clearDashboardScope,
  getMembershipAuthorizedBranches,
  readDashboardScope,
  saveDashboardScope,
  subscribeToDashboardIdentity,
} from "../../state/dashboard-scope.js";
import { renderRestaurantsHtml } from "./restaurants-view.js";
import {
  renderBranchesHtml,
  renderBranchFormHtml,
  renderDeactivateBranchHtml,
  validateBranchForm,
} from "./branches-view.js";
import {
  renderTablesHtml,
  renderTableFormHtml,
  renderDeactivateTableHtml,
  validateTableForm,
} from "./tables-view.js";
import { createMenuManagementController } from "./menu-management-controller.js";
import {
  renderMenuManagementHtml,
  renderMenuItemFormHtml,
  validateMenuItemForm,
} from "./menu-management-view.js";
import {
  renderStaffManagementHtml,
  renderStaffFormHtml,
  renderStaffDeactivationHtml,
  validateStaffForm,
} from "./staff-management-view.js";
import {
  connectSocket,
  disconnectSocket,
  joinBranchRoom,
  leaveBranchRoom,
  onSocket,
} from "../../services/socket.service.js";

const $ = (id) => document.getElementById(id);
const view = $("view");
const dialog = $("dialog");

const STATUSES = [
  "placed",
  "accepted",
  "preparing",
  "ready",
  "completed",
  "canceled",
  "refunded",
];

const sum = (orders) => orders.reduce((s, o) => s + orderTotal(o), 0);
const day = (t) => new Date(t).toLocaleDateString("en-CA");

const card = (title, body, link = "") =>
  `<section class="card pad"><div class="row"><h2>${title}</h2>${link}</div>${body}</section>`;

const table = (heads, rows) =>
  `<div class="table-wrap"><table><thead><tr>${heads.map((x) => `<th>${x}</th>`).join("")}</tr></thead><tbody>${rows.join("") || `<tr class="empty"><td colspan="${heads.length}">Nothing to show.</td></tr>`}</tbody></table></div>`;

const badge = (s) =>
  `<span class="badge badge--${String(s).toLowerCase()}">${h(statusLabel(s))}</span>`;

const thumb = (item) =>
  item?.image
    ? `<img class="thumb" src="${h(item.image)}" alt="">`
    : `<span class="thumb">${icon("restaurant")}</span>`;

const orderRows = (list, manage) =>
  list.map((o) => `<tr>
    <td>#${h(o.id)}</td>
    <td>${h(o.customer)}</td>
    <td>${h(o.type)}</td>
    <td>${money(orderTotal(o))}</td>
    <td>${badge(o.status)}</td>
    <td>
      <div class="admin-action-row">
        <button type="button" class="admin-action" data-view="${h(o.id)}"
          aria-label="View order #${h(o.id)}" title="View" data-tooltip="View">
          ${icon("visibility")}
        </button>
        ${manage && NEXT_STATUS[o.status]
      ? `<button type="button" class="btn btn-outline btn-sm" data-next="${h(o.id)}">
              Mark ${statusLabel(NEXT_STATUS[o.status]).toLowerCase()}
            </button>`
      : ""}
      </div>
    </td>
  </tr>`);

const HEADS = ["Order", "Customer", "Type", "Total", "Status", "Action"];

const stats = (list) =>
  `<div class="stats">${list.map(([label, value, i]) => `
    <div class="card pad">
      <div class="row"><span class="text-muted">${label}</span>${icon(i)}</div>
      <strong>${value}</strong>
    </div>
  `).join("")}</div>`;

const sold = (orders) => {
  const t = {};

  orders.forEach((o) =>
    o.items.forEach((i) => {
      t[i.name] ??= { qty: 0, price: i.price, value: 0 };
      t[i.name].qty += i.qty;
      t[i.name].value += i.qty * i.price;
    }),
  );

  return Object.entries(t).sort((a, b) => b[1].qty - a[1].qty);
};

function chart(orders) {
  const days = [6, 5, 4, 3, 2, 1, 0].map(
    (n) => Date.now() - n * 864e5,
  );

  const values = days.map((d) =>
    sum(orders.filter((o) => day(o.createdAt) === day(d))),
  );

  return `<div class="chart">${days.map((d, i) => `
    <div>
      <small>$${Math.round(values[i])}</small>
      <i style="height:${(values[i] / Math.max(...values, 1)) * 130}px"></i>
      <span>${new Date(d).toLocaleDateString("en", { weekday: "short" })}</span>
    </div>
  `).join("")}</div>`;
}

let orders = [];
let rows = [];
let query = "";
let filter = "";
let from = day(Date.now() - 6 * 864e5);
let to = day(Date.now());
let lastRoute;

let dashboardRestaurants = [];
let accessibleBranches = [];
let branchManagementState = {
  status: "loading",
  errorMessage: "",
  emptyMessage: "",
};
let tableManagementStatus = "unavailable";
let tableRecords = [];
let staffManagementStatus = "unavailable";
let staffRecords = [];
let staffLoadError = "";
let staffLoadSequence = 0;
let staffDialogTrigger = null;
let staffDialogMembershipId = "";
let dashboardMemberships = [];

let selectedRestaurantId = "";
let selectedBranchId = "";
let dashboardUid = "";
let scopeRequestSequence = 0;
let dashboardAuthUnsubscribe = null;

// Admin overview can show all branches or one selected branch.
// Managers are always restricted to their assigned branches.
let overviewScope = "restaurant";

let statusSocketUnsubscribe = null;
let paymentSocketUnsubscribe = null;
let reconnectSocketUnsubscribe = null;
let paymentRealtimeTimer = null;
let lastRealtimeStatus = "";
let paymentFallbackInterval = null;

const route = () => document.body.dataset.view;

const overviewController = createOverviewController({
  fetchSummary: getBranchDashboardSummary,
  fetchRestaurantSummary: getRestaurantDashboardSummary,

  onStateChange: () => {
    updateDataBadge();

    if (route() !== "overview") return;

    const body = $("body");
    if (!body) return;

    const branchName =
      accessibleBranches.find((b) => b.id === selectedBranchId)?.name ?? "";

    const restaurantName =
      dashboardRestaurants.find((r) => r.id === selectedRestaurantId)?.name ?? "";

    body.innerHTML = renderOverviewHtml(
      overviewController.getState(),
      { branchName, restaurantName },
    );
  },

  onUnauthenticated: () => redirectToLogin(),
});

function renderMenuManagementBody() {
  if (route() !== "menu") return;
  const branch = accessibleBranches.find((entry) => entry.id === selectedBranchId);
  const restaurant = dashboardRestaurants.find((entry) => entry.id === selectedRestaurantId);
  const body = $("body");
  if (!body) return;

  body.innerHTML = renderMenuManagementHtml({
    state: menuManagementController.getState(),
    restaurantName: restaurant?.name || "",
    branchName: branch?.name || "",
    canManageMenu: hasRestaurantWideAdminMembership(dashboardMemberships, selectedRestaurantId),
    query,
  });
}

const menuManagementController = createMenuManagementController({
  fetchCategories: listCategories,
  fetchMenu: listMenu,
  onStateChange: renderMenuManagementBody,
});

let modalStatusError = "";

async function renderCategoriesView() {

  if (!selectedRestaurantId) {
    return card(
      "Categories",
      '<p class="text-muted">No restaurant selected.</p>',
    );
  }

  const result = await listCategories(selectedRestaurantId, {
    branchId: selectedBranchId,
  });

  if (!result.ok) {
    return card(
      "Categories",
      '<p class="note">Could not load categories from the backend.</p>',
    );
  }

  const categories = result.data;

  const categoryRows = categories.map((category) => `
    <tr>
      <td>${h(category.name)}</td>
      <td>${h(category.description || "—")}</td>
    </tr>
  `);

  return card(
    "Restaurant categories",
    table(["Name", "Description"], categoryRows),
  );
}

function renderOrdersView() {
  if (route() !== "orders") return;

  const body = $("body");

  if (body) {
    const branchName =
      accessibleBranches.find((b) => b.id === selectedBranchId)?.name ?? "";

    body.innerHTML = renderOrdersHtml(ordersController.getState(), {
      branchName,
      memberships: dashboardMemberships,
      restaurantId: selectedRestaurantId,
      pendingOrderIds: orderStatusController.getPendingIds(),
    });
  }
}

function renderOrderDetailsDialog() {
  if (dialog.open && route() === "orders") {
    dialog.innerHTML = renderOrderDetailsHtml(orderDetailsController.getState(), {
      memberships: dashboardMemberships,
      restaurantId: selectedRestaurantId,
      pendingOrderIds: orderStatusController.getPendingIds(),
      statusError: modalStatusError,
    });
  }
}

function renderPaymentsView() {
  if (route() !== "payments") return;
  const body = $("body");
  if (!body) return;
  body.innerHTML = renderPaymentsHtml(paymentsController.getState(), {
    branchName: accessibleBranches.find((branch) => branch.id === selectedBranchId)?.name ?? "",
    memberships: dashboardMemberships,
    restaurantId: selectedRestaurantId,
    branchId: selectedBranchId,
    query,
  });
}

function getPaymentsLoadOptions({ offset = paymentsController.getState().offset } = {}) {
  return {
    branchId: selectedBranchId,
    restaurantId: selectedRestaurantId,
    accessibleBranches,
    memberships: dashboardMemberships,
    status: filter,
    limit: paymentsController.getState().limit,
    offset,
  };
}

function ensurePaymentsLoaded(options) {
  return paymentsController.ensureLoaded(getPaymentsLoadOptions(options));
}

const ordersController = createOrdersController({
  fetchOrders: getBranchOrders,

  onStateChange: () => {
    updateDataBadge();
    renderOrdersView();
  },

  onUnauthenticated: () => redirectToLogin(),
});

const orderDetailsController = createOrderDetailsController({
  fetchOrderDetails: getBranchOrderDetails,
  onStateChange: () => renderOrderDetailsDialog(),
  onUnauthenticated: () => redirectToLogin(),
});

const orderStatusController = createOrderStatusController({
  updateStatus: updateOrderStatus,

  onPendingChange: () => {
    renderOrdersView();
    renderOrderDetailsDialog();
  },

  onSuccess: (updatedOrder) => {
    modalStatusError = "";
    ordersController.applyOrderUpdate(updatedOrder);
    orderDetailsController.applyOrderUpdate(updatedOrder);

    showToast(
      `Order #${updatedOrder.order_number || updatedOrder.id} is now ${statusLabel(updatedOrder.status).toLowerCase()}.`,
      "success",
    );
  },

  onError: (error) => {
    modalStatusError = error.message;
    renderOrderDetailsDialog();
    showToast(error.message, "error");
  },

  onUnauthenticated: () => redirectToLogin(),
});

const paymentsController = createPaymentsController({
  listBranchOrders: (branchId, options) =>
    paymentService.listBranchOrders(branchId, options),
  listPendingOrders: (branchId, options) =>
    paymentService.listPendingOrders(branchId, options),
  confirmPayment: (paymentId, options) =>
    paymentService.confirmPayment(paymentId, options),
  rejectPayment: (paymentId, options) =>
    paymentService.rejectPayment(paymentId, options),
  refundPayment: (paymentId, options) =>
    paymentService.refundPayment(paymentId, options),
  onStateChange: () => {
    updateDataBadge();
    if (route() === "payments") renderPaymentsView();
  },
  onUnauthenticated: () => redirectToLogin(),
});

function handleRealtimeStatus(event) {
  if (
    !event ||
    event.branch_id !== selectedBranchId ||
    !accessibleBranches.some((branch) => branch.id === event.branch_id)
  ) {
    return;
  }

  const key = `${event.order_id}:${event.status}:${event.updated_at ?? ""}`;
  if (key === lastRealtimeStatus) return;

  lastRealtimeStatus = key;

  const updatedOrder = {
    id: event.order_id,
    branch_id: event.branch_id,
    order_number: event.order_number,
    status: event.status,
    updated_at: event.updated_at,
  };

  ordersController.applyOrderUpdate(updatedOrder);
  orderDetailsController.applyOrderUpdate(updatedOrder);
  if (route() === "payments") {
    schedulePaymentRealtimeRefresh();
  }
}

function schedulePaymentRealtimeRefresh() {
  if (!selectedBranchId || !accessibleBranches.some((branch) => branch.id === selectedBranchId)) return;
  if (paymentRealtimeTimer) return;
  paymentRealtimeTimer = window.setTimeout(async () => {
    paymentRealtimeTimer = null;
    if (route() !== "payments") return;
    await paymentsController.load({
      branchId: selectedBranchId,
      restaurantId: selectedRestaurantId,
      accessibleBranches,
      memberships: dashboardMemberships,
      status: filter,
      limit: paymentsController.getState().limit,
      offset: paymentsController.getState().offset,
    });
  }, 250);
}

function handleRealtimePayment(event) {
  if (!event || typeof event !== "object") return;
  if (!event.order_id || typeof event.order_id !== "string") return;
  if (event.branch_id && event.branch_id !== selectedBranchId) return;
  if (!selectedBranchId || !accessibleBranches.some((branch) => branch.id === selectedBranchId)) return;
  schedulePaymentRealtimeRefresh();
}

async function selectRealtimeBranch(branchId, restaurantId) {
  if (!branchId || !accessibleBranches.some((branch) => branch.id === branchId)) {
    return;
  }

  await connectSocket(getIdToken);
  await joinBranchRoom(branchId, restaurantId);
}

statusSocketUnsubscribe = onSocket(
  "order:status_updated",
  handleRealtimeStatus,
);
paymentSocketUnsubscribe = onSocket(
  "payment:status_updated",
  handleRealtimePayment,
);
reconnectSocketUnsubscribe = onSocket("connect", () => {
  if (route() === "payments") schedulePaymentRealtimeRefresh();
});

if (!paymentFallbackInterval) {
  paymentFallbackInterval = window.setInterval(() => {
    if (route() !== "payments" || document.visibilityState === "hidden") return;
    if (!selectedBranchId || !accessibleBranches.some((branch) => branch.id === selectedBranchId)) return;
    schedulePaymentRealtimeRefresh();
  }, 30000);
}

window.addEventListener(
  "pagehide",
  () => {
    statusSocketUnsubscribe?.();
    paymentSocketUnsubscribe?.();
    reconnectSocketUnsubscribe?.();
    if (paymentRealtimeTimer) window.clearTimeout(paymentRealtimeTimer);
    if (paymentFallbackInterval) window.clearInterval(paymentFallbackInterval);
    disconnectSocket();
  },
  { once: true },
);

function updateDataBadge() {
  const badgeEl = document.querySelector(".topbar .badge");

  if (!badgeEl) return;

  const currentRoute = route();

  if (currentRoute === "restaurants") {
    badgeEl.textContent = "Live access";
    return;
  }

  if (currentRoute === "tables") {
    badgeEl.textContent = "Table API unavailable";
    return;
  }

  if (currentRoute === "menu") {
    badgeEl.textContent = "Menu API";
    return;
  }

  if (currentRoute === "staff") {
    badgeEl.textContent = staffManagementStatus === "error" ? "Staff API error" : "Staff API";
    return;
  }

  const activeState =
    currentRoute === "orders"
      ? ordersController.getState()
      : currentRoute === "payments"
        ? paymentsController.getState()
        : overviewController.getState();

  badgeEl.textContent = getDataBadgeText(currentRoute, activeState);
}

const matches = (x) =>
  JSON.stringify({ ...x, image: "" }).toLowerCase().includes(query.toLowerCase());

function renderRestaurantsView() {
  return renderRestaurantsHtml(dashboardRestaurants.filter(matches));
}

function renderTablesView() {
  const branch = accessibleBranches.find((entry) => entry.id === selectedBranchId);
  return renderTablesHtml({
    status: branch ? tableManagementStatus : "no-branch",
    branchName: branch?.name || "",
    branchId: branch?.id || "",
    tables: tableRecords.filter(matches),
    canManageTables: hasRestaurantWideAdminMembership(dashboardMemberships, selectedRestaurantId),
  });
}

function renderStaffManagementBody() {
  if (route() !== "staff") return;
  const branch = accessibleBranches.find((entry) => entry.id === selectedBranchId);
  const restaurant = dashboardRestaurants.find((entry) => entry.id === selectedRestaurantId);
  const body = $("body");
  if (!body) return;

  body.innerHTML = renderStaffManagementHtml({
    status: staffManagementStatus,
    staffMembers: staffRecords.filter(matches),
    errorMessage: staffLoadError,
    restaurantId: selectedRestaurantId,
    restaurantName: restaurant?.name || "",
    branchId: branch?.id || "",
    branchName: branch?.name || "",
    branches: accessibleBranches,
    canManageStaff: staffManagerScope().canManage,
    query,
  });
}

function staffManagerScope() {
  const memberships = dashboardMemberships.filter((entry) => entry.status === "active" && entry.restaurant_id === selectedRestaurantId);
  const isAdmin = memberships.some((entry) => String(entry.role).toLowerCase() === "admin" && entry.branch_id === null);
  const managerBranchIds = [...new Set(memberships.filter((entry) => String(entry.role).toLowerCase() === "manager" && entry.branch_id).map((entry) => String(entry.branch_id)))];
  return { canManage: isAdmin || managerBranchIds.length > 0, isAdmin, branches: isAdmin ? accessibleBranches : accessibleBranches.filter((entry) => managerBranchIds.includes(String(entry.id))) };
}

function staffErrorMessage(result, action = "load") {
  const status = result?.status ?? 0;
  const message = result?.error?.message || "The request could not be completed.";
  const hint = status === 400 ? "Check the entered staff details and try again."
    : status === 403 ? "You may not have permission, or the person’s Firebase email may be unverified or different from their account email."
      : status === 404 ? (action === "add" ? "No account was found with this email. They must register first." : "This membership no longer exists. Reload the staff list.")
        : status === 409 ? "This may be a duplicate membership, or the last active restaurant-wide Admin cannot be removed or changed."
          : status === 0 ? "Check your network connection, then retry."
            : "Please try again.";
  return `${message} ${hint}`;
}

async function loadStaff() {
  const sequence = ++staffLoadSequence;
  staffManagementStatus = "loading";
  renderStaffManagementBody();
  try {
    const result = await listStaff(selectedRestaurantId);
    if (sequence !== staffLoadSequence || route() !== "staff") return;
    if (result.status === 401) { location.replace(ROUTES.login); return; }
    if (!result.ok || result.data?.success !== true || !Array.isArray(result.data.staff)) {
      staffManagementStatus = "error";
      staffRecords = [];
      staffLoadError = staffErrorMessage(result);
    } else {
      staffRecords = result.data.staff;
      staffManagementStatus = staffRecords.length ? "ready" : "empty";
      staffLoadError = "";
    }
  } catch (error) {
    if (sequence !== staffLoadSequence) return;
    staffManagementStatus = "error";
    staffRecords = [];
    staffLoadError = `${error?.message || "Staff could not be loaded."} Check your connection, then retry.`;
  } finally {
    if (sequence === staffLoadSequence && route() === "staff") renderStaffManagementBody();
  }
}

function loadMenuManagement() {
  return menuManagementController.load({
    restaurantId: selectedRestaurantId,
    branchId: selectedBranchId,
    accessibleBranches,
  });
}

const VIEWS = {

  categories() {
    return renderCategoriesView();
  },

  branches() {
    return renderBranchesView();
  },

  restaurants() {
    return renderRestaurantsView();
  },

  tables() {
    return renderTablesView();
  },

  overview() {
    const branchName =
      accessibleBranches.find((b) => b.id === selectedBranchId)?.name ?? "";

    const restaurantName =
      dashboardRestaurants.find((r) => r.id === selectedRestaurantId)?.name ?? "";

    return renderOverviewHtml(
      overviewController.getState(),
      { branchName, restaurantName },
    );
  },

  orders() {
    const branchName =
      accessibleBranches.find((b) => b.id === selectedBranchId)?.name ?? "";

    return renderOrdersHtml(ordersController.getState(), { branchName });
  },

  payments() {
    void ensurePaymentsLoaded();
    return renderPaymentsHtml(paymentsController.getState(), {
      branchName: accessibleBranches.find((branch) => branch.id === selectedBranchId)?.name ?? "",
      memberships: dashboardMemberships,
      restaurantId: selectedRestaurantId,
      branchId: selectedBranchId,
      query,
    });
  },

  reports() {
    const list = orders.filter(
      (o) => day(o.createdAt) >= from && day(o.createdAt) <= to,
    );

    return `
      <div class="filters">
        <label>From <input class="input" type="date" data-date="from" value="${from}"></label>
        <label>To <input class="input" type="date" data-date="to" value="${to}"></label>
      </div>
      ${stats([
      ["Orders", list.length, "receipt_long"],
      ["Revenue", money(sum(list)), "payments"],
      ["Average order", money(list.length ? sum(list) / list.length : 0), "analytics"],
    ])}
      ${card(
      "Popular food",
      table(
        ["Dish", "Sold", "Sales"],
        sold(list).map(
          ([n, d]) => `<tr><td>${h(n)}</td><td>${d.qty}</td><td>${money(d.value)}</td></tr>`,
        ),
      ),
    )}
    `;
  },

  async settings() {
    rows = (await adminService.list("settings")).data;

    const fields = [
      ["restaurantName", "Restaurant name"],
      ["branch", "Branch"],
      ["currency", "Currency"],
      ["contactEmail", "Contact email"],
    ];

    return card(
      "Restaurant and branch",
      `<form id="settings">
        ${fields.map(([k, label]) => `
          <label class="field">${label}
            <input class="input" name="${k}" value="${h(rows[0][k])}" required>
          </label>
        `).join("")}
        <button class="btn btn-primary">Save settings</button>
      </form>`,
    ) + card(
      "My account (real backend)",
      '<p class="text-muted">Loads GET /users/me for the signed-in user.</p><button type="button" class="btn btn-outline" data-account>Load account</button><pre id="account"></pre>',
    );
  },
};

function renderBranchesView(restaurantId = selectedRestaurantId) {
  const restaurantName =
    dashboardRestaurants.find(
      (restaurant) => restaurant.id === restaurantId,
    )?.name ?? "Selected restaurant";

  return renderBranchesHtml({
    status: branchManagementState.status,
    branches: accessibleBranches.filter(matches),
    restaurantName,
    errorMessage: branchManagementState.errorMessage,
    emptyMessage: branchManagementState.emptyMessage,
    canManageBranches: hasRestaurantWideAdminMembership(dashboardMemberships, restaurantId),
  });
}

function showBranchesView(restaurantId = selectedRestaurantId) {
  const body = $("body");
  const html = renderBranchesView(restaurantId);
  if (body) body.innerHTML = html;
  else view.innerHTML = html;
}

function openBranchForm(branch = null) {
  if (!hasRestaurantWideAdminMembership(dashboardMemberships, selectedRestaurantId)) return;
  if (branch && !accessibleBranches.some((entry) => entry.id === branch.id)) return;

  const restaurantName = dashboardRestaurants.find((entry) => entry.id === selectedRestaurantId)?.name ?? "";
  dialog.classList.add("branch-management-dialog");
  dialog.innerHTML = renderBranchFormHtml(branch, restaurantName);
  dialog.showModal();

  const form = $("branch-management-form");
  const nameInput = $("branch-name");
  const nameError = $("branch-name-error");
  const addressInput = $("branch-address");
  const addressError = $("branch-address-error");
  const status = $("branch-form-status");

  const validate = () => {
    const errors = validateBranchForm({ name: nameInput.value, address: addressInput.value });
    nameError.textContent = errors.name || "";
    nameInput.classList.toggle("is-invalid", Boolean(errors.name));
    nameInput.setAttribute("aria-invalid", String(Boolean(errors.name)));
    addressError.textContent = errors.address || "";
    addressInput.classList.toggle("is-invalid", Boolean(errors.address));
    addressInput.setAttribute("aria-invalid", String(Boolean(errors.address)));
    return Object.keys(errors).length === 0;
  };

  nameInput.addEventListener("blur", validate);
  addressInput.addEventListener("blur", validate);
  form.addEventListener("input", () => {
    if (nameInput.getAttribute("aria-invalid") === "true" || addressInput.getAttribute("aria-invalid") === "true") validate();
    status.textContent = "";
  });

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    if (!validate()) {
      status.textContent = "Correct the highlighted field before continuing.";
      status.setAttribute("role", "alert");
      return;
    }

    status.setAttribute("role", "status");
    status.textContent = "Details are valid. Saving is unavailable; no request was sent.";
  });
}

function openBranchDeactivation(branch) {
  if (!hasRestaurantWideAdminMembership(dashboardMemberships, selectedRestaurantId)) return;
  if (!accessibleBranches.some((entry) => entry.id === branch.id)) return;

  const restaurantName = dashboardRestaurants.find((entry) => entry.id === selectedRestaurantId)?.name ?? "";
  dialog.classList.add("branch-management-dialog");
  dialog.innerHTML = renderDeactivateBranchHtml(branch, restaurantName);
  dialog.showModal();
}

function openTableForm(table = null) {
  if (!hasRestaurantWideAdminMembership(dashboardMemberships, selectedRestaurantId)) return;
  const branch = accessibleBranches.find((entry) => entry.id === selectedBranchId);
  if (!branch || (table && table.branchId !== branch.id)) return;

  dialog.classList.add("table-management-dialog");
  dialog.innerHTML = renderTableFormHtml(table, branch.name);
  dialog.showModal();

  const form = $("table-management-form");
  const numberInput = $("table-number");
  const capacityInput = $("table-capacity");
  const numberError = $("table-number-error");
  const capacityError = $("table-capacity-error");
  const status = $("table-form-status");

  const validate = () => {
    const errors = validateTableForm({
      tableNumber: numberInput.value,
      capacity: capacityInput.value,
    });
    numberError.textContent = errors.tableNumber || "";
    numberInput.classList.toggle("is-invalid", Boolean(errors.tableNumber));
    numberInput.setAttribute("aria-invalid", String(Boolean(errors.tableNumber)));
    capacityError.textContent = errors.capacity || "";
    capacityInput.classList.toggle("is-invalid", Boolean(errors.capacity));
    capacityInput.setAttribute("aria-invalid", String(Boolean(errors.capacity)));
    return Object.keys(errors).length === 0;
  };

  numberInput.addEventListener("blur", validate);
  capacityInput.addEventListener("blur", validate);
  form.addEventListener("input", () => {
    if (numberInput.getAttribute("aria-invalid") === "true" || capacityInput.getAttribute("aria-invalid") === "true") validate();
    status.textContent = "";
  });
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    if (!validate()) {
      status.textContent = "Correct the highlighted fields before continuing.";
      status.setAttribute("role", "alert");
      return;
    }

    status.setAttribute("role", "status");
    status.textContent = "Details are valid. Saving is unavailable; no request was sent.";
  });
}

function openTableDeactivation(table) {
  if (!hasRestaurantWideAdminMembership(dashboardMemberships, selectedRestaurantId)) return;
  const branch = accessibleBranches.find((entry) => entry.id === selectedBranchId);
  if (!branch || table.branchId !== branch.id) return;

  dialog.classList.add("table-management-dialog");
  dialog.innerHTML = renderDeactivateTableHtml(table, branch.name);
  dialog.showModal();
}

function openMenuManagementForm(item = null) {
  const state = menuManagementController.getState();
  const canManageMenu = hasRestaurantWideAdminMembership(
    dashboardMemberships,
    selectedRestaurantId,
  );
  const branch = accessibleBranches.find((entry) => entry.id === selectedBranchId);
  if (!canManageMenu || !branch || state.categoriesStatus !== "ready" || !state.categories.length) return;
  if (item && !state.items.some((entry) => String(entry.id) === String(item.id))) return;
  if (item?.branchId && item.branchId !== branch.id) return;

  dialog.classList.add("menu-management-dialog");
  dialog.innerHTML = renderMenuItemFormHtml({
    item,
    categories: state.categories,
    branchName: branch.name,
    currency: item?.branchId === branch.id ? item.currency || "" : "",
  });
  dialog.showModal();

  const form = $("menu-management-form");
  const nameInput = $("menu-item-name");
  const categoryInput = $("menu-item-category");
  const priceInput = $("menu-item-price");
  const availabilityInput = $("menu-item-availability");
  const nameError = $("menu-item-name-error");
  const categoryError = $("menu-item-category-error");
  const priceError = $("menu-item-price-error");
  const availabilityError = $("menu-item-availability-error");
  const status = $("menu-management-form-status");

  const validate = () => {
    const errors = validateMenuItemForm({
      name: nameInput.value,
      categoryId: categoryInput.value,
      price: priceInput.value,
      available: availabilityInput.value,
      categories: state.categories,
    });
    nameError.textContent = errors.name || "";
    categoryError.textContent = errors.categoryId || "";
    priceError.textContent = errors.price || "";
    availabilityError.textContent = errors.available || "";
    [
      [nameInput, errors.name],
      [categoryInput, errors.categoryId],
      [priceInput, errors.price],
      [availabilityInput, errors.available],
    ].forEach(([input, error]) => {
      input.classList.toggle("is-invalid", Boolean(error));
      input.setAttribute("aria-invalid", String(Boolean(error)));
    });
    return Object.keys(errors).length === 0;
  };

  [nameInput, categoryInput, priceInput, availabilityInput].forEach((input) =>
    input.addEventListener("blur", validate),
  );
  form.addEventListener("input", () => {
    if ([nameInput, categoryInput, priceInput, availabilityInput].some(
      (input) => input.getAttribute("aria-invalid") === "true",
    )) validate();
    status.textContent = "";
  });
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    if (!validate()) {
      status.textContent = "Correct the highlighted fields before continuing.";
      status.setAttribute("role", "alert");
      return;
    }

    status.setAttribute("role", "status");
    status.textContent = "Details are valid. Saving is unavailable; no request was sent.";
  });
}

function openStaffForm(staffMember = null) {
  const scope = staffManagerScope();
  if (!scope.canManage) return;
  if (staffMember && (!staffRecords.some((entry) => String(entry.membership_id) === String(staffMember.membership_id))
    || (!scope.isAdmin && (!staffMember.branch_id || !scope.branches.some((entry) => String(entry.id) === String(staffMember.branch_id)))))) return;
  staffDialogTrigger = document.activeElement;
  staffDialogMembershipId = staffMember?.membership_id || "";
  const allowedRoles = scope.isAdmin ? ["admin", "manager", "cashier", "server", "cook", "driver"] : ["manager", "cashier", "server", "cook", "driver"];
  const renderForm = (errorMessage = "") => {
    dialog.setAttribute("role", "dialog");
    dialog.setAttribute("aria-modal", "true");
    dialog.setAttribute("aria-labelledby", "staff-dialog-title");
    dialog.classList.add("staff-management-dialog");
    dialog.innerHTML = renderStaffFormHtml({ staffMember, branches: scope.branches, selectedBranchId, allowedRoles, errorMessage });
    if (!dialog.open) dialog.showModal();
    bindForm();
    $("staff-role")?.focus();
  };
  const bindForm = () => {
    const form = $("staff-management-form");
    const roleInput = $("staff-role");
    const updateBranchControl = () => {
      const wrap = $("staff-branch-wrap");
      if (roleInput.value === "admin") { wrap.innerHTML = ""; return; }
      const oldValue = $("staff-branch")?.value || staffMember?.branch_id || selectedBranchId;
      wrap.innerHTML = `<label class="field" for="staff-branch">Branch<select class="input" id="staff-branch" required><option value="">Select a branch</option>${scope.branches.map((item) => `<option value="${h(item.id)}" ${String(item.id) === String(oldValue) ? "selected" : ""}>${h(item.name)}</option>`).join("")}</select><span id="staff-branch-error" class="field-error" aria-live="polite"></span></label>`;
    };
    roleInput.addEventListener("change", updateBranchControl);
    form.addEventListener("input", () => { const status = $("staff-form-status"); if (status) status.textContent = ""; });
    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      const status = $("staff-form-status");
      const email = $("staff-email")?.value.trim() || staffMember?.email || "";
      const nextRole = roleInput.value;
      const branchId = nextRole === "admin" ? null : ($("staff-branch")?.value || "");
      const errors = validateStaffForm({ email, role: nextRole, branchId: branchId || "", branches: scope.branches });
      for (const [key, id] of [["email", "staff-email-error"], ["role", "staff-role-error"], ["branchId", "staff-branch-error"]]) {
        const target = $(id); if (target) target.textContent = errors[key] || "";
      }
      if (Object.keys(errors).length) { status.textContent = "Correct the highlighted fields before continuing."; status.setAttribute("role", "alert"); return; }
      const submit = form.querySelector('[type="submit"]'); submit.disabled = true;
      try {
        let result;
        if (!staffMember) result = await addStaff(selectedRestaurantId, { email, role: nextRole, branch_id: branchId });
        else {
          const patch = {};
          if (nextRole !== staffMember.role) patch.role = nextRole;
          if (branchId !== staffMember.branch_id) patch.branch_id = branchId;
          if (!Object.keys(patch).length) { dialog.close(); return; }
          result = await updateStaff(selectedRestaurantId, staffMember.membership_id, patch);
        }
        if (result.status === 401) { location.replace(ROUTES.login); return; }
        if (!result.ok) { status.textContent = staffErrorMessage(result, staffMember ? "update" : "add"); status.setAttribute("role", "alert"); return; }
        dialog.close(); showToast(staffMember ? "Staff member updated." : "Staff member added."); await loadStaff();
      } catch (error) { status.textContent = `${error?.message || "The request failed."} Check your connection, then retry.`; status.setAttribute("role", "alert"); }
      finally { if (submit.isConnected) submit.disabled = false; }
    });
  };
  renderForm();
}

function openStaffDeactivation(staffMember) {
  const scope = staffManagerScope();
  if (!scope.canManage || (!scope.isAdmin && (!staffMember.branch_id || !scope.branches.some((entry) => String(entry.id) === String(staffMember.branch_id))))) return;
  staffDialogTrigger = document.activeElement;
  staffDialogMembershipId = staffMember.membership_id;
  dialog.setAttribute("role", "dialog"); dialog.setAttribute("aria-modal", "true"); dialog.setAttribute("aria-labelledby", "staff-dialog-title");
  dialog.classList.add("staff-management-dialog");
  dialog.innerHTML = renderStaffDeactivationHtml({ staffMember });
  dialog.showModal();
  dialog.querySelector("[data-close]")?.focus();
}

async function crud(name) {
  const { fields } = SECTIONS[name];

  rows = (await adminService.list(name)).data;

  const low =
    name === "inventory"
      ? rows.filter((x) => Number(x.stock) <= Number(x.minimum))
      : [];

  const cell = (x, [k, , type]) =>
    type === "file"
      ? thumb(x)
      : type === "number" && k === "price"
        ? money(Number(x[k]))
        : h(String(x[k] ?? ""));

  return (
    (low.length
      ? `<p class="note">${icon("warning")} Low stock: ${h(low.map((x) => x.name).join(", "))}</p>`
      : "") +
    card(
      "All records",
      table(
        [...fields.map((f) => f[1].split(",")[0]), "Actions"],
        rows.filter(matches).map((x) => {
          if (name === "menu") {
            return `<tr>
              ${fields.map((f) => `<td>${cell(x, f)}</td>`).join("")}
              <td>
                <div class="admin-action-row">
                  <button type="button" class="admin-action" data-menu-view="${x.id}"
                    aria-label="View ${h(x.name)}" title="View" data-tooltip="View">${icon("visibility")}</button>
                  <button type="button" class="admin-action" data-edit="${x.id}"
                    aria-label="Edit ${h(x.name)}" title="Edit" data-tooltip="Edit">${icon("edit")}</button>
                  <button type="button" class="admin-action admin-action--delete" data-delete="${x.id}"
                    aria-label="Delete ${h(x.name)}" title="Delete" data-tooltip="Delete">${icon("delete")}</button>
                </div>
              </td>
            </tr>`;
          }

          return `<tr>
            ${fields.map((f) => `<td>${cell(x, f)}</td>`).join("")}
            <td>
              <div class="admin-action-row">
                <button type="button" class="admin-action" data-record-view="${x.id}"
                  aria-label="View ${h(x.name)}" title="View" data-tooltip="View">${icon("visibility")}</button>
                <button type="button" class="admin-action" data-edit="${x.id}"
                  aria-label="Edit ${h(x.name)}" title="Edit" data-tooltip="Edit">${icon("edit")}</button>
                <button type="button" class="admin-action admin-action--delete" data-delete="${x.id}"
                  aria-label="Delete ${h(x.name)}" title="Delete" data-tooltip="Delete">${icon("delete")}</button>
              </div>
            </td>
          </tr>`;
        }),
      ),
    )
  );
}

async function draw() {
  const name = route();

  try {
    if (name === "overview") {
      const branchName =
        accessibleBranches.find((b) => b.id === selectedBranchId)?.name ?? "";

      const restaurantName =
        dashboardRestaurants.find((r) => r.id === selectedRestaurantId)?.name ?? "";

      $("body").innerHTML = renderOverviewHtml(
        overviewController.getState(),
        { branchName, restaurantName },
      );

      return;
    }

    if (name === "orders") {
      renderOrdersView();
      return;
    }

    if (name === "restaurants") {
      $("body").innerHTML = await VIEWS.restaurants();
      return;
    }

    if (name === "branches") {
      $("body").innerHTML = await VIEWS.branches();
      return;
    }

    if (name === "categories") {
      $("body").innerHTML = await VIEWS.categories();
      return;
    }

    if (name === "tables") {
      $("body").innerHTML = VIEWS.tables();
      return;
    }

    if (name === "menu") {
      renderMenuManagementBody();
      await loadMenuManagement();
      return;
    }

    if (name === "staff") {
      renderStaffManagementBody();
      await loadStaff();
      return;
    }

    $("body").innerHTML = SECTIONS[name]
      ? await crud(name)
      : await VIEWS[name]();
  } catch {
    $("body").innerHTML =
      '<p class="note">Couldn’t load this section. Reload the page.</p>';
  }
}

async function render() {
  const name = route();

  updateDataBadge();

  if (name !== lastRoute) {
    if (lastRoute === "overview") overviewController.clear();
    if (lastRoute === "orders") {
      ordersController.clear();
      orderDetailsController.clear();
      modalStatusError = "";
    }
    if (lastRoute === "payments") paymentsController.clear();
    if (lastRoute === "menu") menuManagementController.clear();
    query = "";
    filter = "";
    lastRoute = name;
    if (dialog.open) dialog.close();
  }

  document.title = getAdminPageTitle(name);
  $("title").textContent = NAV.find(([id]) => id === name)[1];

  document.querySelectorAll(".sidebar nav a").forEach((a) =>
    a.classList.toggle(
      "is-active",
      a.getAttribute("href") === pageHref(name),
    ),
  );

  const options = {
    orders: STATUSES,
    payments: ["pending", "paid", "failed", "refunded"],
  }[name];

  const isRestaurantAdmin = hasRestaurantWideAdminMembership(
    dashboardMemberships,
    selectedRestaurantId,
  );

  const showBranchSelector =
    accessibleBranches.length > 1 ||
    (name === "overview" && isRestaurantAdmin && accessibleBranches.length > 0);

  view.innerHTML = `
    ${hasUnscopedManagerMembership(dashboardMemberships)
      ? '<p class="note">An active Manager membership with no branch assignment was found for this account. It grants no branch access and needs administrator review.</p>'
      : ""
    }

    <div class="filters">
      ${dashboardRestaurants.length > 1
      ? `<label class="dashboard-scope-label">
              Restaurant
              <select class="input" id="dashboard-restaurant" aria-label="Restaurant">
                ${dashboardRestaurants.map((r) => `
                  <option value="${h(r.id)}" ${r.id === selectedRestaurantId ? "selected" : ""}>
                    ${h(r.name)}
                  </option>
                `).join("")}
              </select>
            </label>`
      : ""
    }

      ${showBranchSelector
      ? `<label class="dashboard-scope-label">
              Branch
              <select class="input" id="dashboard-branch" aria-label="Branch">
                ${name === "overview" && isRestaurantAdmin
        ? `<option value="__all__" ${overviewScope === "restaurant" ? "selected" : ""}>All branches</option>`
        : ""
      }

                ${accessibleBranches.map((b) => `
                  <option
                    value="${h(b.id)}"
                    ${(name !== "overview" || overviewScope === "branch") &&
          b.id === selectedBranchId
          ? "selected"
          : ""
        }
                  >
                    ${h(b.name)}
                  </option>
                `).join("")}
              </select>
            </label>`
      : ""
    }

      ${name !== "orders" && name !== "tables" && (options || SECTIONS[name])
      ? `<div class="admin-search-wrap">
              ${icon("search")}
              <input class="input" type="search" id="search"
                placeholder="${name === "payments" ? "Search order ID, customer, or method…" : "Search"}"
                aria-label="Search">
            </div>`
      : ""
    }

      ${options
      ? `<select class="input" id="filter" aria-label="Status">
              <option value="">All statuses</option>
              ${options.map((s) => `
                <option value="${s}" ${filter === s ? "selected" : ""}>
                  ${name === "payments" ? PAYMENT_STATUS_LABELS[s] : statusLabel(s)}
                </option>
              `).join("")}
            </select>`
      : ""
    }

      ${SECTIONS[name] && name !== "restaurants" && name !== "branches" && name !== "tables" && name !== "menu"
        && name !== "staff"
      ? `<button type="button" class="btn btn-primary" data-edit="new">
              ${icon("add")}Add ${SECTIONS[name].one}
            </button>`
      : ""
    }
    </div>

    <div id="body"><p class="text-muted">Loading…</p></div>
  `;

  if (name === "overview") {
    await overviewController.load({
      scope: isRestaurantAdmin ? overviewScope : "branch",
      branchId: selectedBranchId,
      restaurantId: selectedRestaurantId,
      accessibleBranches,
      isRestaurantAdmin,
    });

    return;
  }

  if (name === "orders") {
    await ordersController.load({
      branchId: selectedBranchId,
      restaurantId: selectedRestaurantId,
      accessibleBranches,
      status: filter,
      limit: 20,
      offset: 0,
    });

    return;
  }

  if (name === "payments") {
    await ensurePaymentsLoaded({ offset: 0 });
    return;
  }

  if (name === "menu") {
    await loadMenuManagement();
    return;
  }

  if (name === "staff") {
    await loadStaff();
    return;
  }

  if (name === "tables") {
    await draw();
    return;
  }

  orders = (await orderService.list()).data;
  await draw();
}

async function loadRestaurantScope(restaurantId, preferredBranchId = "") {
  if (!dashboardRestaurants.some((restaurant) => restaurant.id === restaurantId)) {
    return false;
  }

  if (route() === "branches") {
    branchManagementState = { status: "loading", errorMessage: "", emptyMessage: "" };
    showBranchesView(restaurantId);
  }

  const requestSequence = ++scopeRequestSequence;
  const result = await userService.getDashboardBranches(restaurantId);

  if (requestSequence !== scopeRequestSequence) return false;
  if (!isCurrentFirebaseUser(dashboardUid)) return false;

  const returnedBranches = readDashboardBranches(result, restaurantId);
  if (returnedBranches === null) {
    if (result?.status === 401) {
      location.replace(ROUTES.login);
      return false;
    }

    if (route() === "branches") {
      accessibleBranches = [];
      selectedRestaurantId = restaurantId;
      selectedBranchId = "";
      branchManagementState = {
        status: "error",
        errorMessage: result?.status === 403
          ? "You don't have permission to view branches for this restaurant."
          : "Branches couldn't be loaded. Please try again.",
        emptyMessage: "",
      };
      showBranchesView();
      return false;
    }

    location.replace(ROUTES.home);
    return false;
  }

  const isRestaurantAdmin = hasRestaurantWideAdminMembership(
    dashboardMemberships,
    restaurantId,
  );
  accessibleBranches = getMembershipAuthorizedBranches(
    dashboardMemberships,
    restaurantId,
    returnedBranches,
  );
  branchManagementState = { status: "ready", errorMessage: "", emptyMessage: "" };
  const previousBranchId = selectedBranchId;

  if (!accessibleBranches.length && !isRestaurantAdmin) {
    if (selectedBranchId) {
      await leaveBranchRoom(selectedBranchId);
    }

    selectedRestaurantId = restaurantId;
    selectedBranchId = "";

    if (route() === "branches") {
      branchManagementState = {
        status: "ready",
        errorMessage: "",
        emptyMessage: "No active assigned branch was returned for this Manager membership.",
      };
      showBranchesView();
      return false;
    }

    view.innerHTML = `
      <section class="card pad">
        <h2>Branch access unavailable</h2>
        <p>No active assigned branch was returned for this Manager membership.</p>
      </section>
    `;

    return false;
  }

  selectedRestaurantId = restaurantId;

  selectedBranchId = accessibleBranches.some(
    (branch) => branch.id === preferredBranchId,
  )
    ? preferredBranchId
    : accessibleBranches[0]?.id ?? "";

  overviewScope = isRestaurantAdmin ? "restaurant" : "branch";

  if (previousBranchId && previousBranchId !== selectedBranchId) {
    await leaveBranchRoom(previousBranchId);
  }

  saveDashboardScope(
    dashboardUid,
    selectedRestaurantId,
    selectedBranchId,
  );

  await selectRealtimeBranch(selectedBranchId, selectedRestaurantId);
  await render();

  return true;
}

async function openForm(name, item) {
  if (name === "menu") return openMenuManagementForm(item);

  const { fields } = SECTIONS[name];

  const inputs = await Promise.all(
    fields.map(async ([k, label, type = "text", opts]) => {
      const value = item[k] ?? "";

      if (opts?.from) {
        opts = (await adminService.list(opts.from)).data.map((x) => x.name);
      }

      if (type === "checks") {
        return `<fieldset>
          <legend>${label}</legend>
          ${opts.map((o) => `
            <label class="checkbox">
              <input type="checkbox" name="${k}" value="${o}" ${value.includes(o) ? "checked" : ""}>
              ${o}
            </label>
          `).join("")}
        </fieldset>`;
      }

      const control =
        type === "select"
          ? `<select class="input" name="${k}" required>
              ${opts.map((o) => `<option ${o === value ? "selected" : ""}>${h(o)}</option>`).join("")}
            </select>`
          : type === "textarea"
            ? `<textarea class="input" name="${k}" rows="4" required>${h(value)}</textarea>`
            : type === "file"
              ? `<input class="input" type="file" name="${k}" accept="image/*">`
              : `<input class="input" name="${k}" type="${type === "optional" ? "text" : type}"
                  ${type === "number" ? 'min="0" step="0.01"' : ""}
                  value="${h(String(value))}"
                  ${type === "optional" ? "" : "required"}>`;

      return `<label class="field">${label}${control}</label>`;
    }),
  );

  dialog.innerHTML = `
    <form id="record">
      <h2>${item.id ? "Edit" : "Add"} ${SECTIONS[name].one}</h2>
      ${inputs.join("")}
      <div class="row">
        <button type="button" class="btn btn-outline" data-close>Cancel</button>
        <button class="btn btn-primary">Save</button>
      </div>
    </form>
  `;

  dialog.showModal();

  $("record").onsubmit = async (e) => {
    e.preventDefault();

    const form = new FormData(e.target);
    const next = { ...item };

    for (const [k, , type] of SECTIONS[name].fields) {
      if (type === "checks") {
        next[k] = form.getAll(k);
      } else if (type !== "file") {
        next[k] = String(form.get(k)).trim();
      } else if (form.get(k).size) {
        try {
          const bitmap = await createImageBitmap(form.get(k));
          const canvas = Object.assign(
            document.createElement("canvas"),
            { width: 240, height: 240 },
          );

          const side = Math.min(bitmap.width, bitmap.height);

          canvas.getContext("2d").drawImage(
            bitmap,
            (bitmap.width - side) / 2,
            (bitmap.height - side) / 2,
            side,
            side,
            0,
            0,
            240,
            240,
          );

          next[k] = canvas.toDataURL("image/jpeg", 0.8);
        } catch {
          return showToast("That file isn't a readable image.", "error");
        }
      }
    }

    if (name === "categories") {
      const result = await createCategory({
        restaurantId: selectedRestaurantId,
        name: next.name,
        description: next.description || null,
        sortOrder: 0,
      });

      if (!result.ok) {
        showToast(result.error.message, "error");
        return;
      }

      showToast("Category created successfully.", "success");
      dialog.close();
      await draw();
      return;
    }

    done(await adminService.save(name, next), "Saved (demo)");
  };
}

function done(result, message) {
  showToast(
    result.ok ? message : result.error.message,
    result.ok ? "success" : "error",
  );

  if (result.ok) {
    dialog.close();
    draw();
  }
}

function openMenuView(item) {
  dialog.innerHTML = `
    <h2>${h(item.name)}</h2>
    ${item.image ? `<img class="menu-form-preview" src="${h(item.image)}" alt="${h(item.name)}">` : ""}
    <div class="menu-view-details">
      <p><span class="text-muted">Category</span><b>${h(item.category)}</b></p>
      <p><span class="text-muted">Price</span><b>${money(Number(item.price))}</b></p>
      <p><span class="text-muted">Available</span><b>${h(item.available)}</b></p>
    </div>
    <button type="button" class="btn btn-outline" data-close>Close</button>
  `;

  dialog.showModal();
}

function openRecordView(item) {
  const fields = SECTIONS[route()].fields;

  dialog.innerHTML = `
    <h2>${h(item.name)}</h2>
    <div class="menu-view-details">
      ${fields.map(([key, label]) => `
        <p>
          <span class="text-muted">${h(label.split(",")[0])}</span>
          <b>${h(Array.isArray(item[key]) ? item[key].join(", ") : String(item[key] ?? ""))}</b>
        </p>
      `).join("")}
    </div>
    <button type="button" class="btn btn-outline" data-close>Close</button>
  `;

  dialog.showModal();
}

const imageUrlValid = (url) => {
  try {
    const parsed = new URL(url);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
};

function preloadImage(url) {
  return new Promise((resolve) => {
    const image = new Image();
    image.onload = () => resolve(true);
    image.onerror = () => resolve(false);
    image.src = url;
  });
}

async function fileToDataUrl(file) {
  const bitmap = await createImageBitmap(file);
  const maxSide = 1200;
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));

  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);

  canvas.getContext("2d").drawImage(
    bitmap,
    0,
    0,
    canvas.width,
    canvas.height,
  );

  const mime = ["image/jpeg", "image/png", "image/webp"].includes(file.type)
    ? file.type
    : "image/jpeg";

  return canvas.toDataURL(mime, 0.86);
}

async function openMenuForm(item = {}) {
  const isExisting = Boolean(item.id);
  const existingImage = String(item.image ?? "");
  const existingUrl = /^https?:\/\//i.test(existingImage);

  dialog.innerHTML = `
    <form id="record">
      <h2>${isExisting ? "Edit" : "Add"} food item</h2>

      <label class="field">
        Name
        <input class="input" name="name" value="${h(String(item.name ?? ""))}" required>
      </label>

      <label class="field">
        Category
        <select class="input" name="category" required></select>
      </label>

      <label class="field">
        Price (USD)
        <input class="input" name="price" type="number" min="0" step="0.01"
          value="${h(String(item.price ?? ""))}" required>
      </label>

      <label class="field">
        Available
        <select class="input" name="available" required>
          <option ${item.available !== "No" ? "selected" : ""}>Yes</option>
          <option ${item.available === "No" ? "selected" : ""}>No</option>
        </select>
      </label>

      <fieldset class="menu-image-field">
        <legend>Image</legend>

        <div class="menu-image-tabs" role="tablist" aria-label="Image source">
          <button type="button" role="tab"
            class="menu-image-tab ${existingUrl ? "" : "is-active"}"
            data-image-tab="upload"
            aria-selected="${existingUrl ? "false" : "true"}">
            Upload File
          </button>

          <button type="button" role="tab"
            class="menu-image-tab ${existingUrl ? "is-active" : ""}"
            data-image-tab="url"
            aria-selected="${existingUrl ? "true" : "false"}">
            Image URL
          </button>
        </div>

        <div class="menu-image-panel ${existingUrl ? "" : "is-active"}" data-image-panel="upload">
          <label class="field">
            Select image
            <input class="input" id="menu-image-file" type="file"
              accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp">
          </label>
        </div>

        <div class="menu-image-panel ${existingUrl ? "is-active" : ""}" data-image-panel="url">
          <label class="field">
            Image URL
            <input class="input" id="menu-image-url" type="url"
              placeholder="https://example.com/image.jpg"
              value="${existingUrl ? h(existingImage) : ""}">
          </label>
        </div>

        <p class="menu-image-error" id="menu-image-error" role="alert"></p>

        <div class="menu-image-preview-wrap">
          ${existingImage
      ? `<img class="menu-form-preview" id="menu-image-preview" src="${h(existingImage)}" alt="Food item preview">
                 <button type="button" class="menu-preview-remove" id="menu-preview-remove"
                   aria-label="Remove image" title="Remove image">${icon("close")}</button>`
      : `<img class="menu-form-preview" id="menu-image-preview" alt="Food item preview" hidden>`
    }
        </div>
      </fieldset>

      <div class="row">
        <button type="button" class="btn btn-outline" data-close>Cancel</button>
        <button class="btn btn-primary">Save</button>
      </div>
    </form>
  `;

  const categories = (await adminService.list("categories")).data;
  const categorySelect = dialog.querySelector('[name="category"]');

  categorySelect.innerHTML = categories.map((category) =>
    `<option ${category.name === item.category ? "selected" : ""}>${h(category.name)}</option>`,
  ).join("");

  dialog.showModal();

  let mode = existingUrl ? "url" : "upload";
  let uploadedFile = null;
  let previewImage = existingImage;
  let previewObjectUrl = "";
  let urlCheckTimer = null;

  const preview = $("menu-image-preview");
  const error = $("menu-image-error");
  const urlInput = $("menu-image-url");

  dialog.querySelectorAll("[data-image-tab]").forEach((tab) =>
    tab.addEventListener("click", () => {
      mode = tab.dataset.imageTab;

      dialog.querySelectorAll("[data-image-tab]").forEach((x) => {
        x.classList.toggle("is-active", x === tab);
        x.setAttribute("aria-selected", String(x === tab));
      });

      dialog.querySelectorAll("[data-image-panel]").forEach((panel) =>
        panel.classList.toggle(
          "is-active",
          panel.dataset.imagePanel === mode,
        ),
      );
    }),
  );

  $("menu-image-file").addEventListener("change", (e) => {
    const file = e.target.files[0];
    if (!file) return;

    const allowed = ["image/jpeg", "image/png", "image/webp"].includes(file.type);

    if (!allowed) {
      e.target.value = "";
      uploadedFile = null;
      error.textContent = "Please select a JPG, PNG, or WebP image.";
      return;
    }

    error.textContent = "";
    uploadedFile = file;

    if (previewObjectUrl) {
      URL.revokeObjectURL(previewObjectUrl);
    }

    previewObjectUrl = URL.createObjectURL(file);
    preview.src = previewObjectUrl;
    preview.hidden = false;
    previewImage = previewObjectUrl;
  });

  const checkUrl = () => {
    clearTimeout(urlCheckTimer);

    const url = urlInput.value.trim();

    if (!url) {
      error.textContent = "";
      return;
    }

    if (!imageUrlValid(url)) {
      error.textContent = "Enter a valid HTTP or HTTPS image URL.";
      preview.hidden = Boolean(existingImage);

      if (!existingImage) {
        preview.removeAttribute("src");
      }

      return;
    }

    urlCheckTimer = setTimeout(async () => {
      const valid = await preloadImage(url);

      if (urlInput.value.trim() !== url) return;

      if (valid) {
        error.textContent = "";
        preview.src = url;
        preview.hidden = false;
        previewImage = url;
      } else {
        error.textContent = "This URL could not load as an image.";
        preview.hidden = true;
      }
    }, 350);
  };

  urlInput.addEventListener("input", checkUrl);

  $("menu-preview-remove")?.addEventListener("click", () => {
    previewImage = "";
    uploadedFile = null;
    $("menu-image-file").value = "";
    urlInput.value = "";
    preview.removeAttribute("src");
    preview.hidden = true;
  });

  $("record").onsubmit = async (e) => {
    e.preventDefault();

    const next = { ...item };
    const form = new FormData(e.target);

    next.name = String(form.get("name")).trim();
    next.category = String(form.get("category")).trim();
    next.price = String(form.get("price")).trim();
    next.available = String(form.get("available")).trim();

    try {
      if (mode === "upload") {
        if (uploadedFile) {
          next.image = await fileToDataUrl(uploadedFile);
        } else if (!previewImage) {
          next.image = "";
        } else {
          next.image = existingImage;
        }
      } else {
        const url = urlInput.value.trim();

        if (url) {
          if (!imageUrlValid(url)) {
            error.textContent = "Enter a valid HTTP or HTTPS image URL.";
            return;
          }

          if (!(await preloadImage(url))) {
            error.textContent = "This URL could not load as an image.";
            return;
          }

          next.image = url;
        } else if (!previewImage) {
          next.image = "";
        } else {
          next.image = existingImage;
        }
      }
    } catch {
      return showToast("That file isn't a readable image.", "error");
    }

    showToast("Menu item saving is unavailable until its API contract is confirmed. No request was sent.", "error");
  };
}

document.querySelector("main").addEventListener("click", async (e) => {
  const d = e.target.closest("button")?.dataset;
  if (!d) return;

  const name = route();
  const orderTransition = getOrderTransitionFromClick(e);
  if (orderTransition) {
    modalStatusError = "";
    await orderStatusController.transition({
      ...orderTransition,
      branchId: selectedBranchId,
      restaurantId: selectedRestaurantId,
      accessibleBranches,
      loadedOrders: ordersController.getState().orders,
      memberships: dashboardMemberships,
    });
    return;
  }

  if (d.paymentPage) {
    const current = paymentsController.getState();
    const nextOffset = d.paymentPage === "next"
      ? current.offset + current.limit
      : Math.max(0, current.offset - current.limit);
    await paymentsController.load({
      branchId: selectedBranchId,
      restaurantId: selectedRestaurantId,
      accessibleBranches,
      memberships: dashboardMemberships,
      status: filter,
      limit: current.limit,
      offset: nextOffset,
    });
    return;
  }

  if (d.paymentConfirm) {
    if (!canConfirmPayments({
      memberships: dashboardMemberships,
      restaurantId: selectedRestaurantId,
      branchId: selectedBranchId,
    })) return;
    const verificationMethod = d.paymentMethod === "cash" ? "cash_received" : "merchant_app";
    dialog.innerHTML = `
      <form id="payment-confirm-form">
        <h2>Confirm payment</h2>
        <label class="field">Staff verification note
          <textarea class="input" name="note" rows="3" maxlength="1000" placeholder="${d.paymentMethod === "cash" ? "Cash counted and received" : "Verified in ABA Mobile"}"></textarea>
        </label>
        ${d.paymentMethod === "cash" ? "" : `<label class="field">Verified transaction reference (optional)
          <input class="input" name="transaction_reference" maxlength="150" />
        </label>`}
        <div class="row">
          <button type="button" class="btn btn-outline" data-close>Cancel</button>
          <button type="submit" class="btn btn-primary">Confirm payment</button>
        </div>
      </form>
    `;
    dialog.showModal();
    $("payment-confirm-form").onsubmit = async (event) => {
      event.preventDefault();
      const body = Object.fromEntries(new FormData(event.currentTarget));
      const result = await paymentsController.runAction(d.paymentConfirm, () =>
        paymentService.confirmPayment(d.paymentConfirm, {
          verificationMethod,
          note: body.note?.trim() || null,
          transactionReference: d.paymentMethod === "cash" ? null : (body.transaction_reference?.trim() || null),
        }));
      if (result.ok) {
        dialog.close();
        showToast("Payment confirmed.", "success");
        await paymentsController.load({
          branchId: selectedBranchId,
          restaurantId: selectedRestaurantId,
          accessibleBranches,
          memberships: dashboardMemberships,
          status: filter,
          limit: 20,
          offset: 0,
        });
      } else {
        showToast(result.error?.message || "Unable to confirm payment.", "error");
      }
    };
    return;
  }

  if (d.paymentReject || d.paymentRefund) {
    const isRefund = Boolean(d.paymentRefund);
    const paymentId = d.paymentRefund || d.paymentReject;
    const authorized = isRefund
      ? canRefundPayments({
          memberships: dashboardMemberships,
          restaurantId: selectedRestaurantId,
          branchId: selectedBranchId,
        })
      : canConfirmPayments({
          memberships: dashboardMemberships,
          restaurantId: selectedRestaurantId,
          branchId: selectedBranchId,
        });
    if (!authorized) return;
    dialog.innerHTML = `
      <form id="payment-action-form">
        <h2>${isRefund ? "Refund payment" : "Reject payment"}</h2>
        <p class="text-muted">${isRefund ? "This records a manual full refund. It does not call an ABA provider." : "Rejecting a pending payment leaves the order placed."}</p>
        <label class="field">${isRefund ? "Refund" : "Rejection"} reason
          <textarea class="input" name="reason" rows="4" maxlength="1000" required></textarea>
        </label>
        <div class="row">
          <button type="button" class="btn btn-outline" data-close>Cancel</button>
          <button type="submit" class="btn btn-primary">${isRefund ? "Refund" : "Reject"}</button>
        </div>
      </form>
    `;
    dialog.showModal();
    $("payment-action-form").onsubmit = async (event) => {
      event.preventDefault();
      const reason = String(new FormData(event.currentTarget).get("reason") || "").trim();
      if (!reason) {
        showToast(`A non-empty ${isRefund ? "refund" : "rejection"} reason is required.`, "error");
        return;
      }
      const result = await paymentsController.runAction(paymentId, () =>
        isRefund
          ? paymentService.refundPayment(paymentId, { reason })
          : paymentService.rejectPayment(paymentId, { reason }));
      if (result.ok) {
        dialog.close();
        showToast(isRefund ? "Refund recorded." : "Payment rejected.", "success");
        await paymentsController.load({
          branchId: selectedBranchId,
          restaurantId: selectedRestaurantId,
          accessibleBranches,
          memberships: dashboardMemberships,
          status: filter,
          limit: 20,
          offset: 0,
        });
      } else {
        showToast(result.error?.message || `Unable to ${isRefund ? "refund" : "reject"} payment.`, "error");
      }
    };
    return;
  }

  if (d.branchCreate) {
    openBranchForm();
    return;
  }

  if (d.branchRetry) {
    loadRestaurantScope(selectedRestaurantId);
    return;
  }

  if (d.branchEdit) {
    const branch = accessibleBranches.find((entry) => entry.id === d.branchEdit);
    if (branch) openBranchForm(branch);
    return;
  }

  if (d.branchDeactivate) {
    const branch = accessibleBranches.find((entry) => entry.id === d.branchDeactivate);
    if (branch) openBranchDeactivation(branch);
    return;
  }

  if (d.tableCreate) {
    openTableForm();
    return;
  }

  if (d.tableEdit) {
    const table = tableRecords.find((entry) => String(entry.id) === d.tableEdit);
    if (table) openTableForm(table);
    return;
  }

  if (d.tableDeactivate) {
    const table = tableRecords.find((entry) => String(entry.id) === d.tableDeactivate);
    if (table) openTableDeactivation(table);
    return;
  }

  if (d.menuRetry) {
    await loadMenuManagement();
    return;
  }

  if (d.menuCreate) {
    openMenuManagementForm();
    return;
  }

  if (d.menuEdit) {
    const item = menuManagementController.getState().items.find(
      (entry) => String(entry.id) === d.menuEdit,
    );
    if (item) openMenuManagementForm(item);
    return;
  }

  if (d.staffCreate) {
    openStaffForm();
    return;
  }

  if (d.staffEdit) {
    const staffMember = staffRecords.find(
      (entry) => String(entry.membership_id) === d.staffEdit,
    );
    if (staffMember) openStaffForm(staffMember);
    return;
  }

  if (d.staffDeactivate) {
    const staffMember = staffRecords.find(
      (entry) => String(entry.membership_id) === d.staffDeactivate,
    );
    if (staffMember) openStaffDeactivation(staffMember);
    return;
  }

  if (d.staffRetry) { await loadStaff(); return; }
  if (d.staffReactivate) {
    const member = staffRecords.find((entry) => String(entry.membership_id) === d.staffReactivate);
    const scope = staffManagerScope();
    if (!member || !scope.canManage || (!scope.isAdmin && (!member.branch_id || !scope.branches.some((branch) => String(branch.id) === String(member.branch_id))))) return;
    const button = e.target.closest("button"); button.disabled = true;
    try {
      const result = await updateStaff(selectedRestaurantId, member.membership_id, { status: "active" });
      if (result.status === 401) { location.replace(ROUTES.login); return; }
      if (!result.ok) { showToast(staffErrorMessage(result, "update"), "error"); return; }
      showToast("Staff member reactivated."); await loadStaff();
    } finally { if (button.isConnected) button.disabled = false; }
    return;
  }

  if (name === "menu") return;
  if (name === "staff") return;

  if (d.menuView) {
    openMenuView(rows.find((x) => x.id === Number(d.menuView)));
  }

  if (d.recordView) {
    openRecordView(rows.find((x) => x.id === Number(d.recordView)));
  }

  if (d.edit) {
    openForm(name, rows.find((x) => x.id === Number(d.edit)) ?? {});
  }

  if (d.delete) {
    const item = rows.find((x) => x.id === Number(d.delete));
    const [other, field] = SECTIONS[name].usedBy ?? [];

    if (
      other &&
      (await adminService.list(other)).data.some((x) => x[field] === item.name)
    ) {
      return showToast(`${item.name} is still used in ${other}.`, "error");
    }

    dialog.innerHTML = `
      <h2>Delete ${h(item.name)}?</h2>
      <p>This can't be undone.</p>
      <div class="row">
        <button type="button" class="btn btn-outline" data-close>Cancel</button>
        <button type="button" class="btn btn-primary" id="confirm">Delete</button>
      </div>
    `;

    dialog.showModal();

    $("confirm").onclick = async () =>
      done(await adminService.remove(name, item.id), "Deleted");
  }

  if (d.branchOrderView) {
    modalStatusError = "";
    dialog.innerHTML = renderOrderDetailsHtml({ status: "loading", details: null });
    dialog.showModal();

    await orderDetailsController.load({
      branchId: selectedBranchId,
      orderId: d.branchOrderView,
      restaurantId: selectedRestaurantId,
      accessibleBranches,
      loadedOrders: ordersController.getState().orders,
    });
  }

  if (d.ordersPage) {
    const current = ordersController.getState();

    const nextOffset =
      d.ordersPage === "next"
        ? current.offset + current.limit
        : Math.max(0, current.offset - current.limit);

    await ordersController.load({
      branchId: selectedBranchId,
      restaurantId: selectedRestaurantId,
      accessibleBranches,
      status: filter,
      limit: current.limit,
      offset: nextOffset,
    });
  }

  if (d.next) {
    const result = await orderService.advance(d.next);

    showToast(
      result.ok ? "Status updated (demo)" : result.error.message,
      result.ok ? "success" : "error",
    );

    orders = (await orderService.list()).data;
    draw();
  }

  if (d.view) {
    const o = orders.find((x) => x.id === d.view);

    dialog.innerHTML = `
      <h2>#${h(o.id)}</h2>
      <p>${h(o.customer)}, ${h(o.type)}</p>
      <ul>${o.items.map((i) => `<li>${i.qty}× ${h(i.name)} ${h(i.mods)}</li>`).join("")}</ul>
      <p>${h(o.note)}</p>
      <p><b>Total ${money(orderTotal(o))}</b></p>
      <button type="button" class="btn btn-outline" data-close>Close</button>
    `;

    dialog.showModal();
  }

  if ("account" in d) {
    const out = $("account");
    out.textContent = "Loading…";

    try {
      const { userService } = await import("../../services/user.service.js");
      const result = await userService.getMe();

      out.textContent = result.ok
        ? JSON.stringify(result.data, null, 2)
        : result.error.message;
    } catch {
      out.textContent =
        "Couldn't load your account. Check the Firebase config and sign in.";
    }
  }
});

dialog.addEventListener("click", async (e) => {
  if (e.target.closest("[data-close]")) {
    dialog.close();
    return;
  }

  if (e.target.closest("[data-staff-confirm-deactivate]")) {
    const member = staffRecords.find((entry) => String(entry.membership_id) === String(staffDialogMembershipId));
    const button = e.target.closest("button");
    if (!member || !button) return;
    button.disabled = true;
    try {
      const result = await deactivateStaff(selectedRestaurantId, member.membership_id);
      if (result.status === 401) { location.replace(ROUTES.login); return; }
      if (!result.ok) {
        const status = dialog.querySelector('[role="status"]');
        if (status) status.textContent = staffErrorMessage(result, "update");
        return;
      }
      dialog.close(); showToast("Staff member deactivated."); await loadStaff();
    } catch (error) {
      const status = dialog.querySelector('[role="status"]');
      if (status) status.textContent = `${error?.message || "The request failed."} Check your connection, then retry.`;
    } finally { if (button.isConnected) button.disabled = false; }
    return;
  }

  const orderTransition = getOrderTransitionFromClick(e);

  if (orderTransition) {
    modalStatusError = "";

    await orderStatusController.transition({
      ...orderTransition,
      branchId: selectedBranchId,
      restaurantId: selectedRestaurantId,
      accessibleBranches,
      loadedOrders: ordersController.getState().orders,
      memberships: dashboardMemberships,
    });
  }
});

dialog.addEventListener("close", () => {
  modalStatusError = "";
  dialog.classList.remove("branch-management-dialog");
  dialog.classList.remove("table-management-dialog");
  dialog.classList.remove("menu-management-dialog");
  dialog.classList.remove("staff-management-dialog");
  dialog.removeAttribute("role");
  dialog.removeAttribute("aria-modal");
  dialog.removeAttribute("aria-labelledby");
  if (staffDialogTrigger?.isConnected) staffDialogTrigger.focus();
  staffDialogTrigger = null;
  staffDialogMembershipId = "";
  orderDetailsController.clear();
  dialog.innerHTML = "";
});

dialog.addEventListener("keydown", (event) => {
  if (!dialog.classList.contains("staff-management-dialog")) return;
  if (event.key === "Escape") { dialog.close(); return; }
  if (event.key !== "Tab") return;
  const items = [...dialog.querySelectorAll('button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [href], [tabindex]:not([tabindex="-1"])')].filter((item) => item.offsetParent !== null);
  if (!items.length) { event.preventDefault(); dialog.focus(); return; }
  const first = items[0]; const last = items[items.length - 1];
  if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
  else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
});

view.addEventListener("input", (e) => {
  const t = e.target;

  if (t.id === "search") {
    query = t.value;
    if (route() === "menu") renderMenuManagementBody();
    else if (route() === "staff") renderStaffManagementBody();
    else draw();
  }

  if (t.id === "filter") {
    filter = t.value;

    if (route() === "orders") {
      ordersController.load({
        branchId: selectedBranchId,
        restaurantId: selectedRestaurantId,
        accessibleBranches,
        status: filter,
        limit: ordersController.getState().limit,
        offset: 0,
      });
    } else if (route() === "payments") {
      return;
    } else {
      draw();
    }
  }

  if (t.dataset.date) {
    if (t.dataset.date === "from") from = t.value;
    else to = t.value;

    draw();
  }
});

view.addEventListener("change", async (e) => {
  if (e.target.id === "filter") {
    filter = e.target.value;
    if (route() === "payments") {
      await paymentsController.load({
        branchId: selectedBranchId,
        restaurantId: selectedRestaurantId,
        accessibleBranches,
        memberships: dashboardMemberships,
        status: filter,
        limit: 20,
        offset: 0,
      });
      return;
    }
  }

  if (e.target.id === "dashboard-restaurant") {
    await loadRestaurantScope(e.target.value);
    return;
  }

  if (e.target.id !== "dashboard-branch") return;

  const branchId = e.target.value;

  // Restaurant-wide Admin overview.
  if (branchId === "__all__") {
    const isRestaurantAdmin = hasRestaurantWideAdminMembership(
      dashboardMemberships,
      selectedRestaurantId,
    );

    if (!isRestaurantAdmin || route() !== "overview") return;

    overviewScope = "restaurant";

    // The selected branch is retained for branch-specific pages,
    // but the realtime room is not needed for the aggregate overview.
    if (selectedBranchId) {
      await leaveBranchRoom(selectedBranchId);
    }

    await overviewController.load({
      scope: "restaurant",
      restaurantId: selectedRestaurantId,
      accessibleBranches,
      isRestaurantAdmin: true,
    });

    return;
  }

  // A specific branch was selected.
  if (!accessibleBranches.some((branch) => branch.id === branchId)) {
    return;
  }

  const previousBranchId = selectedBranchId;

  selectedBranchId = branchId;
  overviewScope = "branch";

  if (previousBranchId && previousBranchId !== branchId) {
    await leaveBranchRoom(previousBranchId);
  }

  await selectRealtimeBranch(branchId, selectedRestaurantId);

  saveDashboardScope(
    dashboardUid,
    selectedRestaurantId,
    selectedBranchId,
  );

  orderDetailsController.clear();

  if (dialog.open) {
    dialog.close();
  }

  if (route() === "overview") {
    await overviewController.load({
      scope: "branch",
      branchId: selectedBranchId,
      restaurantId: selectedRestaurantId,
      accessibleBranches,
    });

    return;
  }

  if (route() === "orders") {
    await ordersController.load({
      branchId: selectedBranchId,
      restaurantId: selectedRestaurantId,
      accessibleBranches,
      status: filter,
      limit: ordersController.getState().limit,
      offset: 0,
    });

    return;
  }

  if (route() === "payments") {
    await paymentsController.load({
      branchId: selectedBranchId,
      restaurantId: selectedRestaurantId,
      accessibleBranches,
      memberships: dashboardMemberships,
      status: filter,
      limit: 20,
      offset: 0,
    });
    return;
  }

  await render();
});

view.addEventListener("submit", async (e) => {
  e.preventDefault();

  done(
    await adminService.save(
      "settings",
      { id: 1, ...Object.fromEntries(new FormData(e.target)) },
    ),
    "Settings saved (demo)",
  );
});

function redirectToLogin() {
  const destination =
    `${location.pathname}${location.search}${location.hash}`;

  location.replace(
    `${ROUTES.login}?redirect=${encodeURIComponent(destination)}`,
  );
}

async function initializeAdmin() {
  if (!isFirebaseConfigured) {
    redirectToLogin();
    return;
  }

  const identity = await waitForAuthReady();
  const uid = identity.firebaseUser?.uid;

  if (!uid) {
    redirectToLogin();
    return;
  }

  if (!await getIdToken()) {
    redirectToLogin();
    return;
  }

  const sync = await userService.sync();

  if (!isCurrentFirebaseUser(uid)) return;

  if (!sync.ok) {
    if (sync.status === 401) redirectToLogin();
    else location.replace(ROUTES.home);
    return;
  }

  const profileResult = await userService.getMe();

  if (!isCurrentFirebaseUser(uid)) return;

  if (!profileResult.ok) {
    if (profileResult.status === 401) redirectToLogin();
    else location.replace(ROUTES.home);
    return;
  }

  const membershipResult = await userService.getMemberships();

  if (!isCurrentFirebaseUser(uid)) return;

  if (!membershipResult.ok) {
    if (membershipResult.status === 401) redirectToLogin();
    else location.replace(ROUTES.home);
    return;
  }

  const { profile, memberships } = readIdentityContext(
    profileResult,
    membershipResult,
  );

  if (!hasDashboardMembership(memberships)) {
    const needsReview = memberships.some(
      (membership) =>
        membership?.status === "active" &&
        String(membership.role).toLowerCase() === "manager" &&
        membership.branch_id === null,
    );

    view.innerHTML = `
      <section class="card pad">
        <h2>Admin dashboard access unavailable</h2>
        <p>
          ${needsReview
        ? "Your active restaurant-wide Manager membership has no branch assignment. It was not treated as access to every branch and needs review by an administrator."
        : "An active restaurant-wide Admin or branch-specific Manager membership is required."
      }
        </p>
      </section>
    `;

    return;
  }

  dashboardUid = uid;
  dashboardMemberships = memberships;
  dashboardRestaurants = getDashboardRestaurants(memberships);

  dashboardAuthUnsubscribe?.();
  dashboardAuthUnsubscribe = subscribeToDashboardIdentity(authState, uid, () => {
    dashboardAuthUnsubscribe?.();
    dashboardAuthUnsubscribe = null;
    scopeRequestSequence += 1;
    dashboardUid = "";
    dashboardMemberships = [];
    dashboardRestaurants = [];
    accessibleBranches = [];
    selectedRestaurantId = "";
    selectedBranchId = "";
    paymentsController.clear();
    location.reload();
  });

  if (!dashboardRestaurants.length) {
    view.innerHTML = `
      <section class="card pad">
        <h2>Admin dashboard access unavailable</h2>
        <p>No eligible restaurant membership was returned.</p>
      </section>
    `;

    return;
  }

  authState.set({ profile, memberships });

  const savedScope = readDashboardScope(uid);
  const initialRestaurantId = getInitialDashboardRestaurantId(
    dashboardMemberships,
    savedScope,
  );

  const scopeLoaded = await loadRestaurantScope(
    initialRestaurantId,
    savedScope?.branchId ?? "",
  );

  if (!scopeLoaded || !isCurrentFirebaseUser(uid)) return;

  renderSidebar($("sidebar-root"));

  bindAdminNavigation({
    onNavigate: (nextView) => {
      if (document.body.dataset.view === nextView) return;
      document.body.dataset.view = nextView;
      render();
      window.scrollTo(0, 0);
    },
  });

  orderService.onChange(async () => {
    if (["overview", "orders", "payments", "menu", "staff", "tables", "branches", "restaurants"].includes(route())) return;
    orders = (await orderService.list()).data;
    draw();
  });
}

initializeAdmin().catch((error) => {
  console.error("Admin authentication could not be completed.", error);
  location.replace(ROUTES.home);
});
