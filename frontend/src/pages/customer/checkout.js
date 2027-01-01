import { ROUTES } from "../../config/app-config.js";
import { cartState, clearCart, reconcileCartItems } from "../../state/cart.state.js";
import { waitForAuthReady } from "../../services/auth.service.js";
import { getRestaurant } from "../../services/restaurant.service.js";
import { createOrder } from "../../services/order.service.js";
import { abaPaymentService } from "../../services/aba-payment.service.js";
import { stepperHtml } from "../../components/customer/stepper.js";
import { buildMenuUrl } from "./menu-branch-controller.js";
import { createCheckoutController, renderCheckoutHtml } from "./checkout-controller.js";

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
    submitOrder: (payload) => createOrder(payload),
    paymentService: abaPaymentService,
    onOrderCreated: (order) => {
      // Preserve confirmation details before clearing the active cart.
      confirmationCart = structuredClone(cartState.get());
      confirmationRestaurantName = restaurantName;

      clearCart();
    },
    onUnauthenticated: () => redirectToLogin(),
    onStateChange: () => render(),
  });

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
  });

  root.addEventListener("input", (event) => {
    if (event.target.id === "delivery-address") deliveryAddress = event.target.value;
    if (event.target.id === "table-id") tableId = event.target.value;
    if (event.target.id === "customer-note") customerNote = event.target.value;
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
  };
}
