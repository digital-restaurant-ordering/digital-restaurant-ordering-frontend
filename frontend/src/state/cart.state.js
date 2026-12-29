import { createStore } from "./app.state.js";
import { storage } from "../utils/storage.js";

// One cart belongs to one restaurant branch and one currency.
// Item totals/subtotal are display helpers only; the backend returns the final order total.
const KEY = "delish.cart";
const MAX_QTY = 99;
export const cartState = createStore(storage.get(KEY, { branchId: null, restaurantId: null, branchName: null, items: [] }));
cartState.subscribe((s) => storage.set(KEY, s));

export const getCartCount = () => cartState.get().items.reduce((n, i) => n + (i.quantity || 1), 0);

/** Returns "added", "branch-conflict", "currency-conflict" or "unavailable". */
export function addToCart(dish, branchId, { replaceIfDifferentBranch = false, restaurantId = null, branchName = null } = {}) {
  if (!dish.available) return "unavailable";
  const state = cartState.get();
  let { branchId: current, items } = state;
  let nextRestaurantId = state.restaurantId ?? null;
  let nextBranchName = state.branchName ?? null;
  if (current && current !== branchId && items.length) {
    if (!replaceIfDifferentBranch) return "branch-conflict";
    items = [];
    nextRestaurantId = null;
    nextBranchName = null;
  }
  if (items.length && (items[0].currency ?? dish.currency) !== dish.currency) return "currency-conflict";
  const existing = items.find((i) => i.dishId === dish.id);
  items = existing
    ? items.map((i) => (i === existing ? { ...i, quantity: Math.min(MAX_QTY, i.quantity + 1) } : i))
    : [...items, { dishId: dish.id, name: dish.name, price: dish.price, currency: dish.currency, image: dish.image ?? null, modifiers: [], quantity: 1 }];
  cartState.set({
    branchId,
    restaurantId: restaurantId ?? dish.restaurantId ?? nextRestaurantId,
    branchName: branchName ?? dish.branchName ?? nextBranchName,
    items,
  });
  return "added";
}

export function setQuantity(dishId, quantity) {
  const q = Math.max(1, Math.min(MAX_QTY, quantity));
  cartState.set({ items: cartState.get().items.map((i) => (i.dishId === dishId ? { ...i, quantity: q } : i)) });
}

export function removeItem(dishId) {
  const state = cartState.get();
  const items = state.items.filter((i) => i.dishId !== dishId);
  cartState.set({
    items,
    branchId: items.length ? state.branchId : null,
    restaurantId: items.length ? (state.restaurantId ?? null) : null,
    branchName: items.length ? (state.branchName ?? null) : null,
  });
}

export const clearCart = () => cartState.set({ items: [], branchId: null, restaurantId: null, branchName: null });
