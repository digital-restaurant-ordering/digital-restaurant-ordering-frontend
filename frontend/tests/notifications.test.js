import test from "node:test";
import assert from "node:assert/strict";
import { createApiClient } from "../src/services/api-client.js";
import { createNotificationApi } from "../src/services/notification.service.js";
import {
  createNotificationsController,
  formatNotificationTimestamp,
  getNotificationPresentation,
  getUnreadNotificationCount,
  isNotificationRead,
  renderNotificationsHtml,
} from "../src/pages/customer/notifications-controller.js";

const unreadNotification = {
  id: "notification-1",
  type: "new_order",
  title: "New order received",
  message: "Order #104 needs review.",
  created_at: "2027-01-02T10:00:00.000Z",
  is_read: false,
};
const readNotification = {
  id: "notification-2",
  type: "payment_received",
  title: "Payment received",
  message: "Payment has been recorded.",
  created_at: "2027-01-02T09:00:00.000Z",
  is_read: true,
};

function success(data) {
  return { ok: true, status: 200, data, error: null };
}

function failure(status, message) {
  return { ok: false, status, data: null, error: { message, status, details: null } };
}

function makeController(overrides = {}) {
  return createNotificationsController({
    fetchNotifications: async () => success({ notifications: [unreadNotification, readNotification] }),
    markNotificationRead: async () => success({ success: true }),
    markAllNotificationsRead: async () => success({ success: true }),
    ...overrides,
  });
}

test("notification service uses the specified GET and PATCH routes without inventing request bodies", async () => {
  const calls = [];
  const client = {
    get(path, options) {
      calls.push({ method: "GET", path, options });
      return success({ notifications: [] });
    },
    patch(path, body, options) {
      calls.push({ method: "PATCH", path, body, options });
      return success({ success: true });
    },
  };
  const service = createNotificationApi({ client });
  const signal = new AbortController().signal;

  await service.list({ signal });
  await service.markRead("notification/1", { signal });
  await service.markAllRead({ signal });

  assert.deepEqual(calls, [
    { method: "GET", path: "/notifications", options: { signal, expectedUid: undefined } },
    { method: "PATCH", path: "/notifications/notification%2F1/read", body: undefined, options: { signal, expectedUid: undefined } },
    { method: "PATCH", path: "/notifications/read-all", body: undefined, options: { signal, expectedUid: undefined } },
  ]);
});

test("notification service uses the shared authenticated API client", async () => {
  const requests = [];
  const client = createApiClient({
    baseUrl: "https://api.example.test/api/v1",
    getToken: async (expectedUid) => {
      assert.equal(expectedUid, "user-1");
      return "firebase-id-token";
    },
    getCurrentUid: () => "user-1",
    fetchImpl: async (url, options) => {
      requests.push({ url, options });
      return {
        ok: true,
        status: 200,
        text: async () => JSON.stringify({ success: true, notifications: [] }),
      };
    },
  });

  const result = await createNotificationApi({ client }).list({ expectedUid: "user-1" });

  assert.equal(result.ok, true);
  assert.equal(requests[0].url, "https://api.example.test/api/v1/notifications");
  assert.equal(requests[0].options.headers.Authorization, "Bearer firebase-id-token");
});

test("notification loads and actions stay bound to the same current Firebase user", async () => {
  const calls = [];
  const controller = createNotificationsController({
    fetchNotifications: async (options) => {
      calls.push(["GET", options.expectedUid]);
      return success({ notifications: [unreadNotification, { ...unreadNotification, id: "notification-3" }] });
    },
    markNotificationRead: async (id, options) => {
      calls.push(["PATCH", id, options.expectedUid]);
      return success({ success: true });
    },
    markAllNotificationsRead: async (options) => {
      calls.push(["PATCH all", options.expectedUid]);
      return success({ success: true });
    },
  });

  await controller.load({ expectedUid: "firebase-user-a" });
  await controller.markRead("notification-1");
  await controller.markAllRead();

  assert.deepEqual(calls, [
    ["GET", "firebase-user-a"],
    ["PATCH", "notification-1", "firebase-user-a"],
    ["PATCH all", "firebase-user-a"],
  ]);
});

test("notification rows render category indicators, escaped content, timestamps, and unread counts", async () => {
  const controller = makeController();
  await controller.load();
  const html = renderNotificationsHtml(controller.getState());

  assert.equal(getUnreadNotificationCount([unreadNotification, readNotification]), 1);
  assert.equal(isNotificationRead(readNotification), true);
  assert.equal(isNotificationRead(unreadNotification), false);
  assert.deepEqual(getNotificationPresentation("payment_refunded"), {
    label: "Payment refunded",
    icon: "currency_exchange",
  });
  assert.match(html, /1 unread/);
  assert.match(html, /New order received/);
  assert.match(html, /Payment received/);
  assert.match(html, /notification-type-icon--new_order/);
  assert.match(html, /data-notification-read="notification-1"/);
  assert.doesNotMatch(html, /data-notification-read="notification-2"/);
  assert.equal(formatNotificationTimestamp("invalid"), "Date unavailable");
  assert.match(renderNotificationsHtml({
    status: "ready",
    notifications: [{ ...unreadNotification, title: "<img src=x onerror=alert(1)>" }],
  }), /&lt;img src=x onerror=alert\(1\)&gt;/);
});

test("notification presentation covers the supported restaurant event categories", () => {
  const categories = [
    ["new_order", "New order"],
    ["order_status_update", "Order status update"],
    ["payment_received", "Payment received"],
    ["payment_rejected", "Payment rejected"],
    ["payment_refunded", "Payment refunded"],
    ["kitchen_update", "Kitchen update"],
    ["restaurant_update", "Restaurant update"],
    ["branch_update", "Branch update"],
    ["staff_update", "Staff update"],
  ];
  for (const [type, label] of categories) {
    assert.equal(getNotificationPresentation(type).label, label);
    assert.ok(getNotificationPresentation(type).icon);
  }
});

test("notification filters show all, unread, and read records with matching tab counts", async () => {
  const controller = makeController();
  await controller.load();

  assert.equal((renderNotificationsHtml(controller.getState()).match(/<li class="notification-item/g) || []).length, 2);
  controller.setFilter("unread");
  const unreadHtml = renderNotificationsHtml(controller.getState());
  assert.equal((unreadHtml.match(/<li class="notification-item/g) || []).length, 1);
  assert.match(unreadHtml, /aria-pressed="true"/);
  assert.match(unreadHtml, /Unread <span>1<\/span>/);

  controller.setFilter("read");
  const readHtml = renderNotificationsHtml(controller.getState());
  assert.equal((readHtml.match(/<li class="notification-item/g) || []).length, 1);
  assert.match(readHtml, /Payment received/);
  assert.doesNotMatch(readHtml, /New order received/);
});

test("loading, empty, and error states render without fake notifications and support retry", async () => {
  assert.match(renderNotificationsHtml({ status: "loading" }), /Loading notifications/);
  assert.match(renderNotificationsHtml({ status: "empty", notifications: [] }), /You&#39;re all caught up|You're all caught up/);

  let attempts = 0;
  const controller = makeController({
    fetchNotifications: async () => {
      attempts += 1;
      return attempts === 1 ? failure(503, "Notifications are temporarily unavailable.") : success({ notifications: [] });
    },
  });
  await controller.load();
  assert.equal(controller.getState().status, "error");
  assert.match(renderNotificationsHtml(controller.getState()), /Notifications are temporarily unavailable/);
  assert.match(renderNotificationsHtml(controller.getState()), /data-notification-retry/);

  await controller.load();
  assert.equal(attempts, 2);
  assert.equal(controller.getState().status, "empty");
  assert.match(renderNotificationsHtml(controller.getState()), /You&#39;re all caught up|You're all caught up/);
});

test("marking one notification read updates its visual state only after API success", async () => {
  const calls = [];
  const controller = makeController({
    markNotificationRead: async (id) => {
      calls.push(id);
      return success({ success: true });
    },
  });
  await controller.load();
  await controller.markRead("notification-1");

  assert.deepEqual(calls, ["notification-1"]);
  assert.equal(getUnreadNotificationCount(controller.getState().notifications), 0);
  assert.equal(controller.getState().notifications[0].is_read, true);
  assert.match(renderNotificationsHtml(controller.getState()), /Notification marked as read/);
});

test("mark all read updates all records after API success", async () => {
  let calls = 0;
  const controller = makeController({
    markAllNotificationsRead: async () => {
      calls += 1;
      return success({ success: true });
    },
  });
  await controller.load();
  await controller.markAllRead();

  assert.equal(calls, 1);
  assert.equal(getUnreadNotificationCount(controller.getState().notifications), 0);
  assert.equal(controller.getState().notifications.every((entry) => entry.is_read), true);
  assert.match(renderNotificationsHtml(controller.getState()), /All notifications marked as read/);
});

test("failed read actions preserve unread state and display the backend error", async () => {
  const controller = makeController({
    markNotificationRead: async () => failure(403, "You cannot update this notification."),
  });
  await controller.load();
  const result = await controller.markRead("notification-1");

  assert.equal(result.ok, false);
  assert.equal(getUnreadNotificationCount(controller.getState().notifications), 1);
  assert.equal(controller.getState().actionError, "You cannot update this notification.");
  assert.match(renderNotificationsHtml(controller.getState()), /You cannot update this notification/);
});

test("failed mark-all action preserves unread state and exposes the backend error", async () => {
  const controller = makeController({
    markAllNotificationsRead: async () => failure(500, "Could not update notifications."),
  });
  await controller.load();
  await controller.markAllRead();

  assert.equal(getUnreadNotificationCount(controller.getState().notifications), 1);
  assert.equal(controller.getState().actionError, "Could not update notifications.");
});

test("dot-separated notification types and metadata tags render meaningful presentation", async () => {
  const presentation = getNotificationPresentation("payment.received");
  assert.equal(presentation.label, "Payment received");
  assert.equal(presentation.icon, "payments");

  const orderReadyPresentation = getNotificationPresentation("order.ready");
  assert.equal(orderReadyPresentation.label, "Order ready");

  const controller = makeController({
    fetchNotifications: async () => success({
      notifications: [
        {
          id: "notification-dot-1",
          type: "payment.received",
          title: "Payment recorded",
          message: "ABA KHQR payment confirmed.",
          created_at: "2027-01-02T11:00:00.000Z",
          is_read: false,
          data: {
            order_number: "ORD-209",
            status: "confirmed",
            payment_status: "paid",
          },
        },
      ],
    }),
  });

  await controller.load();
  const html = renderNotificationsHtml(controller.getState());
  assert.match(html, /Payment/);
  assert.match(html, /Order #ORD-209/);
  assert.match(html, /confirmed/);
  assert.match(html, /Payment: paid/);
});

test("prependRealtime adds incoming notifications and deduplicates by id", async () => {
  const controller = makeController();
  await controller.load();

  controller.prependRealtime({
    id: "notification-3",
    type: "order.ready",
    title: "Order ready for pickup",
    message: "Order #105 is ready.",
    created_at: "2027-01-02T10:05:00.000Z",
    is_read: false,
  });

  assert.equal(controller.getState().notifications.length, 3);
  assert.equal(controller.getState().notifications[0].id, "notification-3");
  assert.equal(getUnreadNotificationCount(controller.getState().notifications), 2);

  controller.prependRealtime({
    id: "notification-3",
    type: "order.ready",
    title: "Order ready for pickup",
    message: "Order #105 is ready.",
    created_at: "2027-01-02T10:05:00.000Z",
    is_read: false,
  });

  assert.equal(controller.getState().notifications.length, 3);
});
