import { getRoute, ROUTES } from "../../config/app-config.js";
import { cartState, setQuantity, removeItem, clearCart } from "../../state/cart.state.js";
import { authState } from "../../state/auth.state.js";
import { fetchDishes, MOCK_BRANCH, MOCK_CURRENCY } from "../../services/mock-data.js";
import { mediaHtml, dishCardHtml } from "../../components/customer/cards.js";
import { bindAddToCart } from "../../components/customer/add-to-cart.js";
import { stepperHtml } from "../../components/customer/stepper.js";
import { escapeHtml } from "../../utils/validators.js";
import { formatCurrency } from "../../utils/format-currency.js";

export function checkoutButtonHtml() {
  const hasCheckout = Boolean(getRoute("checkout"));
  const disabled = hasCheckout ? "" : " disabled aria-disabled=\"true\" aria-describedby=\"checkout-note\"";
  const note = hasCheckout
    ? ""
    : `<p class="text-muted text-sm" id="checkout-note" style="margin-top:8px;text-align:center">Online checkout is not available yet. Your cart is saved locally.</p>`;
  return `<button class="btn btn-primary btn-block" type="button" id="checkout-btn"${disabled}>Proceed to Checkout</button>${note}`;
}

export function initialize() {
  const $ = (id) => document.getElementById(id);
  let suggestions = [];
  let active = true;

  $("stepper").innerHTML = stepperHtml(0);
  $("continue-link").href = ROUTES.menu;

  function itemHtml(item) {
    const modifiers = item.modifiers?.length
      ? `<p class="text-muted text-sm">${item.modifiers.map((modifier) => escapeHtml(modifier.name)).join(", ")}</p>`
      : "";
    return `
    <li class="cart-item" data-id="${escapeHtml(item.dishId)}">
      <div class="cart-thumb">${mediaHtml({ name: item.name, image: item.image }, "ramen_dining")}</div>
      <div class="cart-info">
        <h3>${escapeHtml(item.name)}</h3>
        ${modifiers}
        <p class="text-muted text-sm">${formatCurrency(item.price, item.currency)} each</p>
      </div>
      <div class="qty" role="group" aria-label="Quantity for ${escapeHtml(item.name)}">
        <button type="button" data-qty="-1" aria-label="Decrease quantity" ${item.quantity <= 1 ? "disabled" : ""}><span class="material-icons">remove</span></button>
        <span aria-live="polite">${item.quantity}</span>
        <button type="button" data-qty="1" aria-label="Increase quantity"><span class="material-icons">add</span></button>
      </div>
      <strong class="cart-line-total">${formatCurrency(item.price * item.quantity, item.currency)}</strong>
      <button class="icon-btn" type="button" data-remove aria-label="Remove ${escapeHtml(item.name)}"><span class="material-icons">delete_outline</span></button>
    </li>`;
  }

  function renderSuggestions() {
    const inCart = new Set(cartState.get().items.map((item) => item.dishId));
    const picks = suggestions
      .filter((dish) => dish.available && !inCart.has(dish.id) && ["Desserts", "Drinks"].includes(dish.category))
      .slice(0, 2);
    $("suggest-section").hidden = picks.length === 0;
    $("suggest-grid").innerHTML = picks.map((dish) => dishCardHtml(dish, MOCK_CURRENCY)).join("");
  }

  function render() {
    if (!active) return;
    const { items } = cartState.get();
    const root = $("cart-root");

    if (!items.length) {
      root.innerHTML = `<div class="card state-box"><span class="material-icons">shopping_cart</span><h3>Your cart is empty</h3><p>Add a few dishes from the menu to get started.</p><a class="btn btn-primary" href="${ROUTES.menu}">Browse Menu</a></div>`;
      renderSuggestions();
      return;
    }

    const currency = items[0].currency || MOCK_CURRENCY;
    const subtotal = items.reduce((sum, item) => sum + item.price * item.quantity, 0);
    const count = items.reduce((total, item) => total + item.quantity, 0);

    root.innerHTML = `
    <div class="cart-layout">
      <section class="card cart-list" aria-labelledby="dishes-title">
        <div class="cart-list-head">
          <h2 id="dishes-title">Your Dishes (${count})</h2>
          <button class="link text-sm" type="button" id="clear-cart">Clear Cart</button>
        </div>
        <ul>${items.map(itemHtml).join("")}</ul>
      </section>
      <aside class="card summary" aria-labelledby="summary-title">
        <h2 id="summary-title">Order Summary</h2>
        <p class="text-muted text-sm">Ordering from ${escapeHtml(MOCK_BRANCH.name)}</p>
        <dl class="summary-rows">
          <div><dt>Subtotal</dt><dd>${formatCurrency(subtotal, currency)}</dd></div>
          <div><dt>Fees &amp; final total</dt><dd class="text-muted">Calculated at checkout</dd></div>
        </dl>
        ${checkoutButtonHtml()}
        <a class="btn btn-outline btn-block" href="${ROUTES.menu}" style="margin-top:8px">Add More Dishes</a>
      </aside>
    </div>`;
    renderSuggestions();
  }

  $("cart-root").addEventListener("click", (event) => {
    const row = event.target.closest(".cart-item");
    if (row) {
      const id = row.dataset.id;
      const item = cartState.get().items.find((entry) => entry.dishId === id);
      if (event.target.closest("[data-remove]")) removeItem(id);
      const step = event.target.closest("[data-qty]");
      if (step && item) setQuantity(id, item.quantity + Number(step.dataset.qty));
      return;
    }
    if (event.target.closest("#clear-cart") && confirm("Remove all dishes from your cart?")) clearCart();
    if (event.target.closest("#checkout-btn")) proceedToCheckout();
  });

  async function proceedToCheckout() {
    const checkoutRoute = getRoute("checkout");
    if (!checkoutRoute) return;
    if (!authState.get().ready) {
      await new Promise((resolve) => {
        const unsubscribe = authState.subscribe((state) => {
          if (state.ready) {
            unsubscribe();
            resolve();
          }
        });
      });
    }
    location.href = authState.get().firebaseUser
      ? checkoutRoute
      : `${ROUTES.login}?redirect=${encodeURIComponent(checkoutRoute)}`;
  }

  bindAddToCart($("suggest-grid"), (id) => suggestions.find((dish) => dish.id === id));
  const unsubscribe = cartState.subscribe(render);
  render();
  fetchDishes()
    .then((data) => {
      if (!active) return;
      suggestions = data;
      renderSuggestions();
    })
    .catch((error) => {
      if (active) console.warn("Could not load optional cart suggestions.", error);
    });

  return () => {
    active = false;
    unsubscribe();
  };
}
