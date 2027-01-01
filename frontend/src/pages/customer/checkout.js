import { ROUTES } from "../../config/app-config.js";
import { cartState, clearCart, reconcileCartItems } from "../../state/cart.state.js";
import { getCurrentFirebaseUid, getIdToken, waitForAuthReady } from "../../services/auth.service.js";
import { getRestaurant } from "../../services/restaurant.service.js";
import { createOrder } from "../../services/order.service.js";
import { abaPaymentService } from "../../services/aba-payment.service.js";
import { paymentService } from "../../services/payment.service.js";
import { getCustomerOrder } from "../../services/order.service.js";
import {
  connectSocket,
  disconnectSocket,
  joinOrderRoom,
  leaveOrderRoom,
  onSocket,
} from "../../services/socket.service.js";
import { stepperHtml } from "../../components/customer/stepper.js";
import { buildMenuUrl } from "./menu-branch-controller.js";
import {
  checkoutPaymentRecoveryKey,
  createCheckoutController,
  paymentRecoveryBelongsTo,
  renderCheckoutHtml,
} from "./checkout-controller.js";

export function initialize() {
  const $ = (id) => document.getElementById(id);
  const root = $("checkout-root");

  const params = new URLSearchParams(location.search);
  let active = true;
  let restaurantName = "";
  let confirmationCart = null;
  let confirmationRestaurantName = "";
  let orderType = "pickup";
  let tableId = params.get("table_id") || "";
  let deliveryAddress = "";
  let customerNote = "";
  let paymentMethod = "aba_qr";
  let transactionReference = "";
  let socketUnsubscribers = [];
  let refreshInterval = null;
  let refreshInFlight = false;
  let checkoutUid = null;
  const LEGACY_PAYMENT_RECOVERY_KEY = "delish.checkout.payment-recovery";

  const readPaymentRecovery = (uid) => {
    const key = checkoutPaymentRecoveryKey(uid);
    if (!key) return null;
    try {
      const raw = sessionStorage.getItem(key);
      if (!raw) return null;
      const recovery = JSON.parse(raw);
      if (!paymentRecoveryBelongsTo(recovery, uid)) {
        sessionStorage.removeItem(key);
        return null;
      }
      return recovery;
    } catch {
      try { sessionStorage.removeItem(key); } catch {}
      return null;
    }
  };

  const writePaymentRecovery = (state) => {
    if (!state?.createdOrderId || !checkoutUid || state.ownerUid !== checkoutUid) return;
    const key = checkoutPaymentRecoveryKey(checkoutUid);
    try {
      sessionStorage.setItem(key, JSON.stringify({
        ownerUid: checkoutUid,
        orderId: state.createdOrderId,
        order: state.order,
        paymentMethod: state.paymentMethod,
        transactionReference: state.transactionReference || "",
      }));
    } catch {
      // Checkout remains usable in memory when session storage is unavailable.
    }
  };

  const clearPaymentRecovery = (uid = checkoutUid) => {
    const key = checkoutPaymentRecoveryKey(uid);
    if (!key) return;
    try { sessionStorage.removeItem(key); } catch {}
  };

  const cartHref = () => ROUTES.cart;
  const menuHref = () => {
    const cart = confirmationCart || cartState.get();

    return buildMenuUrl(ROUTES.menu, {
      restaurantId: cart.restaurantId || "",
      branchId: cart.branchId || "",
    });
  };

  $("stepper").innerHTML = stepperHtml(1);
  $("back-to-cart").href = cartHref();

  const redirectToLogin = () => {
    const dest = `${location.pathname}${location.search}${location.hash}`;
    location.replace(`${ROUTES.login}?redirect=${encodeURIComponent(dest)}`);
  };

  const controller = createCheckoutController({
    submitOrder: (payload, options) => createOrder(payload, options),
    recordPayment: (orderId, options) => paymentService.recordPayment(orderId, options),
    paymentService: abaPaymentService,
    getCurrentUid: getCurrentFirebaseUid,
    onPaymentSucceeded: (order, payment) => {
      confirmationCart = structuredClone(cartState.get());
      confirmationRestaurantName = restaurantName;
      clearPaymentRecovery();
      clearCart();
      void connectSocket(getIdToken).then(() => joinOrderRoom(order.id));
    },
    onPaymentRecovery: (state) => {
      writePaymentRecovery(state);
      if (state.createdOrderId) {
        void connectSocket(getIdToken).then(() => joinOrderRoom(state.createdOrderId));
      }
    },
    onUnauthenticated: () => redirectToLogin(),
    onStateChange: () => render(),
  });

  async function refreshCurrentOrderFromBackend() {
    if (refreshInFlight) return;
    const state = controller.getState();
    if (!state.createdOrderId) return;
    refreshInFlight = true;
    try {
      await controller.refreshLatestOrder((orderId) => getCustomerOrder(orderId, { expectedUid: checkoutUid }));
    } finally {
      refreshInFlight = false;
    }
  }

  const handleRelevantRealtimeEvent = (event) => {
    if (!event || typeof event !== "object") return;
    if (event.order_id !== controller.getState().createdOrderId) return;
    void refreshCurrentOrderFromBackend();
  };

  socketUnsubscribers = [
    onSocket("order:status_updated", handleRelevantRealtimeEvent),
    onSocket("payment:status_updated", handleRelevantRealtimeEvent),
    onSocket("connect", refreshCurrentOrderFromBackend),
  ];
  void connectSocket(getIdToken);
  refreshInterval = window.setInterval(() => {
    if (document.visibilityState === "hidden") return;
    void refreshCurrentOrderFromBackend();
  }, 30000);

  function render() {
    if (!active) return;
    const state = controller.getState();
    const isPlaced = state.status === "placed" && Boolean(state.order);
    $("stepper").innerHTML = stepperHtml(isPlaced ? 2 : 1);
    root.innerHTML = renderCheckoutHtml({
      state,
      cart: isPlaced && confirmationCart
        ? confirmationCart
        : cartState.get(),
      restaurantName: confirmationCart
        ? confirmationRestaurantName
        : restaurantName,
      orderType,
      tableId,
      deliveryAddress,
      customerNote,
      paymentCapabilities: controller.getPaymentCapabilities(),
      menuHref: menuHref(),
    });
  }

  root.addEventListener("change", (event) => {
    if (event.target.id === "order-type") {
      orderType = event.target.value;
      const deliveryBox = $("delivery-fields");
      const dineInBox = $("dine-in-fields");
      if (deliveryBox) deliveryBox.hidden = orderType !== "delivery";
      if (dineInBox) dineInBox.hidden = orderType !== "dine_in";
    }
    if (event.target.name === "payment_method") {
      paymentMethod = event.target.value === "cash" ? "cash" : "aba_qr";
      const referenceBox = $("transaction-reference-fields");
      if (referenceBox) referenceBox.hidden = paymentMethod === "cash";
    }
  });

  root.addEventListener("input", (event) => {
    if (event.target.id === "delivery-address") deliveryAddress = event.target.value;
    if (event.target.id === "table-id") tableId = event.target.value;
    if (event.target.id === "customer-note") customerNote = event.target.value;
    if (event.target.id === "transaction-reference") transactionReference = event.target.value;
  });

  root.addEventListener("click", async (event) => {
    if (!event.target.closest("#retry-payment-btn")) return;
    await controller.retryPayment({
      transactionReference,
    });
  });

  root.addEventListener("submit", async (event) => {
    if (event.target.id !== "checkout-form") return;
    event.preventDefault();
    const { branchId, items } = cartState.get();
    if (cartState.get().validationStatus !== "validated" || cartState.get().unavailableItems?.length) {
      return;
    }
    await controller.placeOrder({
      branchId,
      orderType,
      tableId,
      deliveryAddress,
      customerNote,
      paymentMethod,
      transactionReference,
      items,
    });
  });

  async function bootstrap() {
    const identity = await waitForAuthReady();
    if (!active) return;
    if (!identity.firebaseUser?.uid) {
      redirectToLogin();
      return;
    }
    checkoutUid = identity.firebaseUser.uid;
    if (!controller.bindIdentity(checkoutUid)) {
      redirectToLogin();
      return;
    }
    try { sessionStorage.removeItem(LEGACY_PAYMENT_RECOVERY_KEY); } catch {}
    const recovery = readPaymentRecovery(checkoutUid);
    if (recovery && !controller.restorePaymentRecovery(recovery)) {
      clearPaymentRecovery(checkoutUid);
    }

    await controller.loadPaymentCapabilities();
    paymentMethod = controller.getState().paymentMethod || paymentMethod;
    transactionReference = controller.getState().transactionReference || transactionReference;
    const recoveredOrderId = controller.getState().createdOrderId;
    if (recoveredOrderId) {
      await joinOrderRoom(recoveredOrderId);
      await refreshCurrentOrderFromBackend();
    }

    let currentCart = cartState.get();
    if (!currentCart.items.length || !currentCart.branchId) {
      location.replace(ROUTES.cart);
      return;
    }

    // Revalidate on checkout entry as well: localStorage is not an authority for current prices.
    const [{ listPublicBranches }, { listMenu }] = await Promise.all([
      import("../../services/branch.service.js"),
      import("../../services/menu.service.js"),
    ]);
    const branchResult = await listPublicBranches(currentCart.restaurantId);
    if (!active) return;
    if (!branchResult.ok || !branchResult.data.some((branch) => branch.id === currentCart.branchId)) {
      cartState.set({
        ...currentCart, branchId: null, branchName: null, validationStatus: "unvalidated",
        unavailableItems: [], items: currentCart.items.map((item) => ({ ...item, price: null, currency: null })),
      });
      location.replace(ROUTES.cart);
      return;
    }
    const menuResult = await listMenu({ restaurantId: currentCart.restaurantId, branchId: currentCart.branchId });
    if (!active) return;
    if (!menuResult.ok) {
      cartState.set({ ...currentCart, validationStatus: "error" });
      location.replace(ROUTES.cart);
      return;
    }
    const reconciled = reconcileCartItems(currentCart.items, menuResult.data, currentCart.branchId);
    currentCart = {
      ...currentCart, items: reconciled.items,
      validationStatus: reconciled.unavailableItems.length ? "invalid" : "validated",
      unavailableItems: reconciled.unavailableItems,
    };
    cartState.set(currentCart);
    if (reconciled.unavailableItems.length) {
      location.replace(ROUTES.cart);
      return;
    }

    const restaurantId = currentCart.restaurantId || params.get("restaurant_id") || "";
    if (restaurantId) {
      const rest = await getRestaurant(restaurantId);
      if (!active) return;
      if (rest?.ok && rest.data?.name) restaurantName = rest.data.name;
    }
    render();
  }

  const unsubscribe = cartState.subscribe(render);
  render();
  bootstrap();

  return () => {
    active = false;
    unsubscribe();
    socketUnsubscribers.forEach((unsubscribeSocket) => unsubscribeSocket?.());
    if (refreshInterval) window.clearInterval(refreshInterval);
    const orderId = controller.getState().createdOrderId;
    if (orderId) void leaveOrderRoom(orderId);
    disconnectSocket();
  };
}
