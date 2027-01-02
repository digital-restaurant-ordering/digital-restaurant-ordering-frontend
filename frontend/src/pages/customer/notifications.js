import { ROUTES } from "../../config/app-config.js";
import { authState } from "../../state/auth.state.js";
import { getIdToken } from "../../services/auth.service.js";
import { notificationService } from "../../services/notification.service.js";
import { connectSocket, onSocket } from "../../services/socket.service.js";
import {
  createNotificationsController,
  renderNotificationsHtml,
} from "./notifications-controller.js";

function signInHtml() {
  const redirect = encodeURIComponent(ROUTES.notifications);
  return `<section class="card notifications-sign-in">
    <span class="material-icons" aria-hidden="true">notifications_none</span>
    <h2>Sign in to view notifications</h2>
    <p>Order and account updates are available after you sign in.</p>
    <a class="btn btn-primary" href="${ROUTES.login}?redirect=${redirect}">Sign in</a>
  </section>`;
}

export function initialize() {
  const root = document.getElementById("customer-notifications");
  if (!root) return () => {};
  let currentUid = null;
  let authReady = false;
  let unsubscribeSocket = null;

  const render = () => {
    if (!authReady) {
      root.innerHTML = renderNotificationsHtml({ status: "loading" });
    } else if (!currentUid) {
      root.innerHTML = signInHtml();
    } else {
      root.innerHTML = renderNotificationsHtml(notificationsController.getState());
    }
  };

  const notificationsController = createNotificationsController({
    fetchNotifications: (options) => notificationService.list(options),
    markNotificationRead: (notificationId, options) => notificationService.markRead(notificationId, options),
    markAllNotificationsRead: (options) => notificationService.markAllRead(options),
    onStateChange: render,
  });

  const handleClick = (event) => {
    const target = event.target instanceof Element ? event.target : null;
    if (!target) return;
    const filterButton = target.closest("[data-notification-filter]");
    if (filterButton) {
      notificationsController.setFilter(filterButton.dataset.notificationFilter);
      return;
    }
    const readButton = target.closest("[data-notification-read]");
    if (readButton) {
      void notificationsController.markRead(readButton.dataset.notificationRead);
      return;
    }
    if (target.closest("[data-notification-read-all]")) {
      void notificationsController.markAllRead();
      return;
    }
    if (target.closest("[data-notification-retry]") && currentUid) {
      void notificationsController.load({ expectedUid: currentUid });
    }
  };

  root.addEventListener("click", handleClick);

  const subscribeRealtime = () => {
    if (unsubscribeSocket) return;
    void connectSocket(getIdToken);
    unsubscribeSocket = onSocket("notification:new", (notification) => {
      if (!currentUid) return;
      notificationsController.prependRealtime(notification);
    });
  };

  const handleAuthState = (state) => {
    authReady = state.ready;
    if (!state.ready) {
      render();
      return;
    }

    const uid = state.firebaseUser?.uid || null;
    if (uid === currentUid) {
      render();
      return;
    }

    currentUid = uid;
    notificationsController.clear();
    if (currentUid) {
      subscribeRealtime();
      void notificationsController.load({ expectedUid: currentUid });
    } else {
      unsubscribeSocket?.();
      unsubscribeSocket = null;
      render();
    }
  };

  const unsubscribe = authState.subscribe(handleAuthState);
  handleAuthState(authState.get());

  return () => {
    root.removeEventListener("click", handleClick);
    unsubscribe();
    unsubscribeSocket?.();
    unsubscribeSocket = null;
    currentUid = null;
    notificationsController.clear();
  };
}
