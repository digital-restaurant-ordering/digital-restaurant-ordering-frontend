import { escapeHtml } from "../../utils/validators.js";

const FILTERS = new Set(["all", "unread", "read"]);
const TYPE_PRESENTATION = {
  new_order: { label: "New order", icon: "shopping_bag" },
  order_placed: { label: "Order placed", icon: "shopping_bag" },
  order_accepted: { label: "Order accepted", icon: "check_circle" },
  order_preparing: { label: "Preparing", icon: "soup_kitchen" },
  order_ready: { label: "Order ready", icon: "takeout_dining" },
  order_completed: { label: "Order completed", icon: "task_alt" },
  order_canceled: { label: "Order canceled", icon: "cancel" },
  order_status_update: { label: "Order status update", icon: "sync_alt" },
  order_status_updated: { label: "Order status update", icon: "sync_alt" },
  payment_received: { label: "Payment received", icon: "payments" },
  payment_rejected: { label: "Payment rejected", icon: "money_off" },
  payment_refunded: { label: "Payment refunded", icon: "currency_exchange" },
  kitchen_update: { label: "Kitchen update", icon: "soup_kitchen" },
  order_preparation_update: { label: "Kitchen update", icon: "soup_kitchen" },
  preparation_update: { label: "Kitchen update", icon: "soup_kitchen" },
  inventory_low_stock: { label: "Low stock alert", icon: "inventory_2" },
  restaurant_update: { label: "Restaurant update", icon: "storefront" },
  branch_update: { label: "Branch update", icon: "location_on" },
  staff_update: { label: "Staff update", icon: "groups" },
};

const FILTER_LABELS = {
  all: "All",
  unread: "Unread",
  read: "Read",
};

function notificationType(notification) {
  const rawType = notification?.type || notification?.category || "";
  return String(rawType).trim().toLowerCase().replace(/[\s.-]+/g, "_");
}

export function getNotificationPresentation(type) {
  const normalizedType = String(type || "").trim().toLowerCase().replace(/[\s.-]+/g, "_");
  return TYPE_PRESENTATION[normalizedType] || { label: "Notification", icon: "notifications" };
}

export function isNotificationRead(notification) {
  return notification?.is_read === true || Boolean(notification?.read_at);
}

export function getUnreadNotificationCount(notifications = []) {
  return (Array.isArray(notifications) ? notifications : [])
    .filter((notification) => notification && typeof notification === "object")
    .filter((notification) => !isNotificationRead(notification)).length;
}

export function formatNotificationTimestamp(timestamp, now = Date.now()) {
  if (typeof timestamp !== "string" || !timestamp.trim()) return "Date unavailable";
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) return "Date unavailable";

  const differenceSeconds = Math.round((date.getTime() - now) / 1000);
  const absoluteSeconds = Math.abs(differenceSeconds);
  const relative = typeof Intl.RelativeTimeFormat === "function"
    ? new Intl.RelativeTimeFormat(undefined, { numeric: "auto" })
    : null;
  if (!relative) return date.toLocaleString();
  if (absoluteSeconds < 60) return relative.format(Math.round(differenceSeconds), "second");
  if (absoluteSeconds < 3600) return relative.format(Math.round(differenceSeconds / 60), "minute");
  if (absoluteSeconds < 86400) return relative.format(Math.round(differenceSeconds / 3600), "hour");
  if (absoluteSeconds < 604800) return relative.format(Math.round(differenceSeconds / 86400), "day");
  return date.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
}

function notificationId(notification) {
  return notification?.id === null || notification?.id === undefined
    ? ""
    : String(notification.id);
}

function visibleNotifications(state) {
  return state.notifications.filter((notification) => notification && typeof notification === "object").filter((notification) => {
    if (state.filter === "unread") return !isNotificationRead(notification);
    if (state.filter === "read") return isNotificationRead(notification);
    return true;
  });
}

function notificationItemHtml(notification, state) {
  const id = notificationId(notification);
  const type = notificationType(notification);
  const presentation = getNotificationPresentation(type);
  const read = isNotificationRead(notification);
  const title = notification?.title || presentation.label;
  const message = notification?.message || notification?.body || notification?.description || "";
  const timestamp = notification?.created_at || notification?.createdAt;
  const time = formatNotificationTimestamp(timestamp);
  const data = notification?.data && typeof notification.data === "object" ? notification.data : {};
  const metaTags = [];
  if (data.order_number) metaTags.push(`Order #${data.order_number}`);
  if (data.status) metaTags.push(String(data.status).replace(/_/g, " "));
  if (data.payment_status) metaTags.push(`Payment: ${String(data.payment_status).replace(/_/g, " ")}`);
  const metaHtml = metaTags.length
    ? `<div class="notification-meta-tags">${metaTags.map((tag) => `<span class="notification-meta-tag">${escapeHtml(tag)}</span>`).join("")}</div>`
    : "";

  return `<li class="notification-item${read ? " is-read" : " is-unread"}">
    <span class="notification-type-icon notification-type-icon--${escapeHtml(type || "other")}" aria-label="${escapeHtml(presentation.label)}">
      <span class="material-icons" aria-hidden="true">${escapeHtml(presentation.icon)}</span>
    </span>
    <div class="notification-item-content">
      <div class="notification-item-heading">
        <h3>${escapeHtml(title)}</h3>
        <span class="notification-category">${escapeHtml(presentation.label)}</span>
      </div>
      ${message ? `<p>${escapeHtml(message)}</p>` : ""}
      ${metaHtml}
      <time class="notification-time"${typeof timestamp === "string" && !Number.isNaN(new Date(timestamp).getTime())
        ? ` datetime="${escapeHtml(new Date(timestamp).toISOString())}"`
        : ""}>${escapeHtml(time)}</time>
    </div>
    ${!read && id ? `<button type="button" class="btn btn-outline notification-read-action"
      data-notification-read="${escapeHtml(id)}" ${state.markingId === id || state.markingAll ? "disabled" : ""}
      aria-label="Mark ${escapeHtml(title)} as read">${state.markingId === id ? "Marking…" : "Mark as read"}</button>` : ""}
    ${!read ? '<span class="notification-unread-dot" aria-label="Unread"></span>' : ""}
  </li>`;
}

function emptyHtml(filter, hasNotifications) {
  const heading = hasNotifications
    ? `No ${filter === "read" ? "read" : "unread"} notifications`
    : "You're all caught up";
  const message = hasNotifications
    ? `There are no ${filter === "read" ? "read" : "unread"} notifications in this view.`
    : "Live updates about your orders, ABA or cash payments, and kitchen preparation will appear here.";
  const action = hasNotifications
    ? '<button type="button" class="btn btn-outline btn-sm" data-notification-filter="all">Show all notifications</button>'
    : '<a class="btn btn-primary btn-sm" href="/src/pages/customer/menu.html">Browse Menu</a>';
  return `<section class="card notifications-empty" role="status">
    <span class="material-icons" aria-hidden="true">notifications_none</span>
    <h2>${heading}</h2><p>${message}</p>${action}
  </section>`;
}

export function renderNotificationsHtml(state = {}) {
  const current = {
    status: "idle",
    notifications: [],
    filter: "all",
    errorMessage: "",
    actionError: "",
    actionMessage: "",
    markingId: "",
    markingAll: false,
    ...state,
  };
  if (!Array.isArray(current.notifications)) current.notifications = [];
  const unreadCount = getUnreadNotificationCount(current.notifications);
  const visible = visibleNotifications(current);
  const filtersHtml = ["all", "unread", "read"].map((filter) => {
    const count = filter === "all"
      ? current.notifications.length
      : filter === "unread"
        ? unreadCount
        : current.notifications.length - unreadCount;
    return `<button type="button" class="notification-filter${current.filter === filter ? " is-active" : ""}"
      data-notification-filter="${filter}" aria-pressed="${current.filter === filter}">
      ${FILTER_LABELS[filter]} <span>${count}</span>
    </button>`;
  }).join("");

  let content;
  if (current.status === "loading" || current.status === "idle") {
    content = `<section class="card notifications-loading" role="status" aria-live="polite">
      <span class="notification-spinner" aria-hidden="true"></span><span>Loading notifications…</span>
    </section>`;
  } else if (current.status === "error") {
    content = `<section class="card notifications-error" role="alert">
      <span class="material-icons" aria-hidden="true">error_outline</span>
      <div><h2>Notifications couldn’t be loaded</h2><p>${escapeHtml(current.errorMessage || "Try again in a moment.")}</p>
      <button type="button" class="btn btn-outline" data-notification-retry>Retry</button></div>
    </section>`;
  } else if (!current.notifications.length || !visible.length) {
    content = emptyHtml(current.filter, Boolean(current.notifications.length));
  } else {
    content = `<ul class="notification-list">${visible.map((notification) => notificationItemHtml(notification, current)).join("")}</ul>`;
  }

  return `<section class="notifications-page" aria-labelledby="notifications-heading">
    <div class="notifications-intro">
      <div><h2 id="notifications-heading">Notifications</h2>
        <p>Updates about your orders, payments, and account.</p></div>
      <span class="notifications-unread-count" aria-live="polite">
        <span class="material-icons" aria-hidden="true">mark_email_unread</span>
        ${unreadCount} unread
      </span>
    </div>
    <div class="notifications-toolbar">
      <div class="notification-filters" role="group" aria-label="Filter notifications">${filtersHtml}</div>
      <div class="notifications-toolbar-actions">
        <button type="button" class="btn btn-outline notification-refresh" data-notification-retry
          ${current.status === "loading" ? "disabled" : ""}>
          <span class="material-icons" aria-hidden="true">refresh</span>Refresh
        </button>
        <button type="button" class="btn btn-outline notification-read-all" data-notification-read-all
          ${unreadCount === 0 || current.markingAll || current.markingId ? "disabled" : ""}>
          <span class="material-icons" aria-hidden="true">done_all</span>
          ${current.markingAll ? "Marking all…" : "Mark all as read"}
        </button>
      </div>
    </div>
    ${current.actionError ? `<p class="notification-feedback is-error" role="alert">${escapeHtml(current.actionError)}</p>` : ""}
    ${current.actionMessage ? `<p class="notification-feedback is-success" role="status">${escapeHtml(current.actionMessage)}</p>` : ""}
    ${content}
  </section>`;
}

function normalizeNotifications(result) {
  if (!result?.ok) return { error: result?.error?.message || "Notifications could not be loaded." };
  const data = result.data;
  const notifications = Array.isArray(data) ? data : data?.notifications;
  if (!Array.isArray(notifications)) {
    return { error: "The server returned an invalid notifications response." };
  }
  if (notifications.some((notification) => !notification || typeof notification !== "object" || !notificationId(notification))) {
    return { error: "The server returned a notification without a valid ID." };
  }
  return { notifications };
}

export function createNotificationsController({
  fetchNotifications,
  markNotificationRead,
  markAllNotificationsRead,
  onStateChange,
} = {}) {
  let requestSequence = 0;
  let activeController = null;
  let expectedUid = null;
  let state = {
    status: "idle",
    notifications: [],
    filter: "all",
    errorMessage: "",
    actionError: "",
    actionMessage: "",
    markingId: "",
    markingAll: false,
  };

  function setState(next) {
    state = { ...state, ...next };
    onStateChange?.(state);
  }

  function getState() {
    return state;
  }

  function clear() {
    activeController?.abort();
    activeController = null;
    requestSequence += 1;
    expectedUid = null;
    setState({
      status: "idle",
      notifications: [],
      filter: "all",
      errorMessage: "",
      actionError: "",
      actionMessage: "",
      markingId: "",
      markingAll: false,
    });
  }

  async function load({ expectedUid: requestUid } = {}) {
    activeController?.abort();
    const controller = typeof AbortController === "function" ? new AbortController() : null;
    activeController = controller;
    expectedUid = requestUid || null;
    const sequence = ++requestSequence;
    setState({
      status: "loading",
      notifications: [],
      errorMessage: "",
      actionError: "",
      actionMessage: "",
      markingId: "",
      markingAll: false,
    });

    try {
      const result = await fetchNotifications({ signal: controller?.signal, expectedUid });
      if (sequence !== requestSequence || controller?.signal.aborted) return state;
      const normalized = normalizeNotifications(result);
      if (normalized.error) {
        setState({ status: "error", notifications: [], errorMessage: normalized.error });
      } else {
        setState({ status: normalized.notifications.length ? "ready" : "empty", notifications: normalized.notifications, errorMessage: "" });
      }
    } catch (error) {
      if (sequence !== requestSequence || controller?.signal.aborted) return state;
      setState({
        status: "error",
        notifications: [],
        errorMessage: error?.message || "Notifications could not be loaded.",
      });
    }
    return state;
  }

  function setFilter(filter) {
    if (!FILTERS.has(filter)) return;
    setState({ filter, actionError: "", actionMessage: "" });
  }

  async function markRead(id) {
    const notificationIdValue = String(id);
    const notification = state.notifications.find((entry) => notificationId(entry) === notificationIdValue);
    if (!notification || isNotificationRead(notification) || state.markingAll || state.markingId) return { ok: false };
    const sequence = requestSequence;
    setState({ markingId: notificationIdValue, actionError: "", actionMessage: "" });
    let result;
    try {
      result = await markNotificationRead(notificationIdValue, { expectedUid });
    } catch (error) {
      result = { ok: false, error: { message: error?.message } };
    }
    if (sequence !== requestSequence) return result;
    if (!result?.ok) {
      setState({
        markingId: "",
        actionError: result?.error?.message || "This notification could not be marked as read.",
      });
      return result;
    }
    setState({
      notifications: state.notifications.map((entry) =>
        notificationId(entry) === notificationIdValue ? { ...entry, is_read: true } : entry),
      markingId: "",
      actionError: "",
      actionMessage: "Notification marked as read.",
    });
    return result;
  }

  async function markAllRead() {
    if (!getUnreadNotificationCount(state.notifications) || state.markingAll || state.markingId) return { ok: false };
    const sequence = requestSequence;
    setState({ markingAll: true, actionError: "", actionMessage: "" });
    let result;
    try {
      result = await markAllNotificationsRead({ expectedUid });
    } catch (error) {
      result = { ok: false, error: { message: error?.message } };
    }
    if (sequence !== requestSequence) return result;
    if (!result?.ok) {
      setState({
        markingAll: false,
        actionError: result?.error?.message || "Notifications could not be marked as read.",
      });
      return result;
    }
    setState({
      notifications: state.notifications.map((entry) => ({ ...entry, is_read: true })),
      markingAll: false,
      actionError: "",
      actionMessage: "All notifications marked as read.",
    });
    return result;
  }

  function prependRealtime(notification) {
    const id = notificationId(notification);
    if (!id || state.status === "idle") return false;
    if (state.notifications.some((entry) => notificationId(entry) === id)) return false;
    setState({
      status: "ready",
      notifications: [notification, ...state.notifications],
    });
    return true;
  }

  return { clear, getState, load, markAllRead, markRead, prependRealtime, setFilter };
}
