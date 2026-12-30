import { getRoute, ROUTES } from "../../config/app-config.js";
import { cartState, setQuantity, removeItem, clearCart, reconcileCartItems } from "../../state/cart.state.js";
import { authState } from "../../state/auth.state.js";
import { mediaHtml } from "../../components/customer/cards.js";
import { stepperHtml } from "../../components/customer/stepper.js";
import { escapeHtml } from "../../utils/validators.js";
import { formatCurrency } from "../../utils/format-currency.js";
import { showToast } from "../../components/common/toast.js";

export function checkoutButtonHtml(canCheckout = false) {
  const hasCheckout = Boolean(getRoute("checkout"));
  const disabled = hasCheckout && canCheckout ? "" : " disabled aria-disabled=\"true\"";
  const note = !canCheckout
    ? `<p class="text-muted text-sm" style="margin-top:8px;text-align:center">Select a branch and confirm every item's price and availability before checkout.</p>`
    : (!hasCheckout ? `<p class="text-muted text-sm" style="margin-top:8px;text-align:center">Online checkout is not available yet.</p>` : "");
  return `<button class="btn btn-primary btn-block" type="button" id="checkout-btn"${disabled}>Proceed to Checkout</button>${note}`;
}

export function initialize() {
  const $ = (id) => document.getElementById(id);
  let active = true;
  let branches = [];
  let branchesStatus = "loading";
  const catalogServices = Promise.all([
    import("../../services/branch.service.js"),
    import("../../services/menu.service.js"),
  ]).then(([branchModule, menuModule]) => ({
    listPublicBranches: branchModule.listPublicBranches,
    listMenu: menuModule.listMenu,
  }));
  let validationSequence = 0;
  const cart = cartState.get();

  const menuHrefForCart = () => ROUTES.menu;
  $("stepper").innerHTML = stepperHtml(0);
  $("continue-link").href = menuHrefForCart();
  $("suggest-section").hidden = true;

  async function loadBranches() {
    const restaurantId = cartState.get().restaurantId;
    if (!restaurantId) { branchesStatus = "error"; render(); return; }
    const { listPublicBranches } = await catalogServices;
    const result = await listPublicBranches(restaurantId);
    if (!active) return;
    branchesStatus = result.ok ? "ready" : "error";
    branches = result.ok ? result.data : [];
    const current = cartState.get();
    if (current.branchId) {
      if (branches.some((branch) => branch.id === current.branchId)) await validateBranch(current.branchId);
      else cartState.set({ ...current, branchId: null, branchName: null, validationStatus: "unvalidated", items: current.items.map((item) => ({ ...item, price: null, currency: null })) });
    }
    render();
  }

  async function validateBranch(branchId) {
    const current = cartState.get();
    if (!branchId || !current.restaurantId || !branches.some((branch) => branch.id === branchId)) {
      showToast("Choose a valid branch for this restaurant.", "error");
      return;
    }
    const sequence = ++validationSequence;
    cartState.set({
      ...current, branchId, branchName: branches.find((branch) => branch.id === branchId)?.name || null,
      validationStatus: "validating", unavailableItems: [],
      items: current.items.map((item) => ({ ...item, price: null, currency: null })),
    });
    const { listMenu } = await catalogServices;
    const result = await listMenu({ restaurantId: current.restaurantId, branchId });
    if (!active || sequence !== validationSequence) return;
    if (!result.ok) {
      cartState.set({ ...cartState.get(), branchId: null, branchName: null, validationStatus: "error" });
      showToast(result.error?.message || "Unable to confirm branch prices. Please try again.", "error");
      return;
    }
    const reconciled = reconcileCartItems(cartState.get().items, result.data, branchId);
    cartState.set({
      ...cartState.get(), items: reconciled.items,
      validationStatus: reconciled.currencyConflict ? "currency-conflict"
        : reconciled.unavailableItems.length ? "invalid" : "validated",
      unavailableItems: reconciled.unavailableItems,
    });
    if (reconciled.unavailableItems.length) showToast(`${reconciled.unavailableItems.length} cart item(s) are unavailable at this branch. Remove them or choose another branch.`, "error");
    else if (reconciled.currencyConflict) showToast("This branch returns multiple currencies. Remove items until the cart uses one currency.", "error");
    else showToast("Branch confirmed. Prices and availability are up to date.");
  }

  function itemHtml(item, state) {
    const modifiers = item.modifiers?.length
      ? `<p class="text-muted text-sm">${item.modifiers.map((modifier) => escapeHtml(modifier.name)).join(", ")}</p>` : "";
    const unavailable = state.unavailableItems.includes(item.dishId);
    const hasPrice = Number.isFinite(Number(item.price)) && item.price !== null;
    const priceLine = hasPrice
      ? `${formatCurrency(item.price, item.currency)} each`
      : (unavailable ? "Unavailable at this branch" : "Price confirmed after branch selection");
    return `<li class="cart-item" data-id="${escapeHtml(item.dishId)}">
      <div class="cart-thumb">${mediaHtml({ name: item.name, image: item.image }, "ramen_dining")}</div>
      <div class="cart-info"><h3>${escapeHtml(item.name)}</h3>${modifiers}<p class="text-muted text-sm">${priceLine}</p></div>
      <div class="qty" role="group" aria-label="Quantity for ${escapeHtml(item.name)}">
        <button type="button" data-qty="-1" aria-label="Decrease quantity" ${item.quantity <= 1 ? "disabled" : ""}><span class="material-icons">remove</span></button>
        <span aria-live="polite">${item.quantity}</span>
        <button type="button" data-qty="1" aria-label="Increase quantity" ${item.quantity >= 99 ? "disabled" : ""}><span class="material-icons">add</span></button>
      </div>
      <strong class="cart-line-total">${hasPrice ? formatCurrency(item.price * item.quantity, item.currency) : "—"}</strong>
      <button class="icon-btn" type="button" data-remove aria-label="Remove ${escapeHtml(item.name)}"><span class="material-icons">delete_outline</span></button>
    </li>`;
  }

  function render() {
    if (!active) return;
    const state = cartState.get();
    const { items, branchId, branchName } = state;
    const root = $("cart-root");
    if (!items.length) {
      root.innerHTML = `<div class="card state-box"><span class="material-icons">shopping_cart</span><h3>Your cart is empty</h3><p>Add dishes from the homepage or menu. You can choose a branch later.</p><a class="btn btn-primary" href="${ROUTES.menu}">Browse Menu</a></div>`;
      return;
    }
    const canCheckout = Boolean(branchId && state.validationStatus === "validated" && items.every((item) => Number.isFinite(Number(item.price)) && item.price !== null && typeof item.currency === "string" && item.currency.length > 0));
    const currency = items.find((item) => item.currency)?.currency || "USD";
    const subtotal = canCheckout ? items.reduce((sum, item) => sum + item.price * item.quantity, 0) : null;
    const unavailable = new Set(state.unavailableItems);
    const branchOptions = branchesStatus === "loading"
      ? `<option value="">Loading branches…</option>`
      : branchesStatus === "error" ? `<option value="">Branches unavailable</option>`
      : branches.length ? `<option value="">Choose a branch</option>${branches.map((branch) => `<option value="${escapeHtml(branch.id)}">${escapeHtml(branch.name)}</option>`).join("")}`
      : `<option value="">No active branches</option>`;
    const statusMessage = state.validationStatus === "validating" ? "Checking branch prices and availability…"
      : state.validationStatus === "validated" ? "All items are available at this branch."
      : state.validationStatus === "invalid" ? `${unavailable.size} item(s) are unavailable at this branch.`
      : state.validationStatus === "currency-conflict" ? "Cart items use different currencies. Remove items until only one currency remains."
      : state.validationStatus === "error" ? "Branch validation failed. Select a branch and try again."
      : "Select a branch to confirm prices and availability. You can still edit your cart before then.";
    root.innerHTML = `<div class="cart-layout">
      <section class="card cart-list" aria-labelledby="dishes-title">
        <div class="cart-list-head"><h2 id="dishes-title">Your Dishes (${items.reduce((n, item) => n + item.quantity, 0)})</h2>
          <button class="link text-sm" type="button" id="clear-cart">Clear Cart</button></div>
        <ul>${items.map((item) => itemHtml(item, state)).join("")}</ul>
      </section>
      <aside class="card summary" aria-labelledby="summary-title">
        <h2 id="summary-title">Restaurant &amp; Branch</h2>
        <p class="text-muted text-sm">${escapeHtml(items[0].restaurantName || state.restaurantId || "Selected restaurant")}</p>
        <label class="field" for="cart-branch-select">Choose a branch
          <select class="input" id="cart-branch-select" ${branchesStatus !== "ready" || !branches.length || state.validationStatus === "validating" ? "disabled" : ""}>
            ${branchOptions}
          </select>
        </label>
        <p class="text-muted text-sm" role="status">${escapeHtml(statusMessage)}</p>
        <h2 style="margin-top:20px">Order Summary</h2>
        <dl class="summary-rows">
          <div><dt>Subtotal</dt><dd>${subtotal === null ? "Confirmed after branch selection" : formatCurrency(subtotal, currency)}</dd></div>
          <div><dt>Fees &amp; final total</dt><dd class="text-muted">Calculated by backend at checkout</dd></div>
        </dl>
        ${checkoutButtonHtml(canCheckout)}
        <a class="btn btn-outline btn-block" href="${ROUTES.menu}" style="margin-top:8px">Add More Dishes</a>
      </aside>
    </div>`;
    const select = $("cart-branch-select");
    if (select) select.value = branchId || "";
  }

  $("cart-root").addEventListener("change", (event) => {
    if (event.target.id === "cart-branch-select") validateBranch(event.target.value);
  });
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
    const current = cartState.get();
    if (!current.branchId || current.validationStatus !== "validated" || current.unavailableItems.length) {
      showToast("Select a branch and validate all cart items before checkout.", "error");
      return;
    }
    if (!authState.get().ready) {
      await new Promise((resolve) => {
        const unsubscribe = authState.subscribe((state) => {
          if (state.ready) { unsubscribe(); resolve(); }
        });
      });
    }
    location.href = authState.get().firebaseUser
      ? checkoutRoute
      : `${ROUTES.login}?redirect=${encodeURIComponent(checkoutRoute)}`;
  }

  const unsubscribe = cartState.subscribe(render);
  render();
  loadBranches();
  return () => { active = false; validationSequence += 1; unsubscribe(); };
}
