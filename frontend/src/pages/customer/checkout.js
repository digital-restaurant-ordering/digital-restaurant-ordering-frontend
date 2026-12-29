import { ROUTES } from "../../config/app-config.js";
import { cartState, clearCart } from "../../state/cart.state.js";
import { waitForAuthReady } from "../../services/auth.service.js";
import { getRestaurant } from "../../services/restaurant.service.js";
import { createOrder } from "../../services/order.service.js";
import { abaPaymentService } from "../../services/aba-payment.service.js";
import { stepperHtml } from "../../components/customer/stepper.js";
import { buildMenuUrl } from "./menu-branch-controller.js";
import { createCheckoutController, renderCheckoutHtml } from "./checkout-controller.js";

export function initialize() {
  console.log("CHECKOUT.JS INITIALIZED");
  console.log("1. INITIALIZE STARTED");

  const $ = (id) => document.getElementById(id);
  const root = $("checkout-root");

  console.log("2. ROOT:", root);
  const params = new URLSearchParams(location.search);
  let active = true;
  let restaurantName = "";
  let confirmationCart = null;
  let confirmationRestaurantName = "";
  let orderType = "pickup";
  let tableId = params.get("table_id") || "";
  let deliveryAddress = "";
  let customerNote = null;

  const cartHref = () => ROUTES.cart;
  const menuHref = () => {
    const cart = confirmationCart || cartState.get();

    return buildMenuUrl(ROUTES.menu, {
      restaurantId: cart.restaurantId || "",
      branchId: cart.branchId || "",
    });
  };

  $("stepper").innerHTML = stepperHtml(1);
  console.log("BEFORE STEPPER");

  $("stepper").innerHTML = stepperHtml(1);

  console.log("AFTER STEPPER");

  $("back-to-cart").href = cartHref();

  console.log("AFTER BACK TO CART");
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
    console.log("CHECKOUT DEBUG:", {
      cart: cartState.get(),
      branchId: cartState.get().branchId,
      items: cartState.get().items,
      itemCount: cartState.get().items?.length,
    });
    console.log("CHECKOUT STATE:", controller.getState());
    console.log("CONFIRMATION CART:", confirmationCart);
    root.innerHTML = renderCheckoutHtml({
      state: controller.getState(),
      cart: controller.getState().order && confirmationCart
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

    const restaurantId = cartState.get().restaurantId || params.get("restaurant_id") || "";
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
