import { createStore } from "./app.state.js";
import { storage } from "../utils/storage.js";

const KEY = "delish.cart";
const MAX_QTY = 99;
const initial = storage.get(KEY, { branchId: null, restaurantId: null, branchName: null, items: [] });
export const cartState = createStore({
  branchId: null, restaurantId: null, branchName: null, validationStatus: "unvalidated",
  unavailableItems: [], items: [],
  ...(initial && typeof initial === "object" ? initial : {}),
});
cartState.subscribe((state) => storage.set(KEY, state));

export const getCartCount = () => cartState.get().items.reduce((n, item) => n + (item.quantity || 1), 0);

/** Add a dish before or after branch selection. A cart is intentionally limited to one restaurant. */
export function addToCart(dish, branchId = null, {
  replaceIfDifferentBranch = false, replaceIfDifferentRestaurant = false,
  restaurantId = null, branchName = null,
} = {}) {
  if (!dish || typeof dish.id !== "string" || !dish.id.trim()) return "invalid";
  if (branchId && (!dish.available || !Number.isFinite(Number(dish.price)))) return "unavailable";
  const state = cartState.get();
  let items = state.items;
  const nextRestaurantId = restaurantId ?? dish.restaurantId ?? null;
  if (items.length && state.restaurantId && nextRestaurantId && state.restaurantId !== nextRestaurantId) {
    if (!replaceIfDifferentRestaurant) return "restaurant-conflict";
    items = [];
  }
  if (branchId && state.branchId && state.branchId !== branchId && items.length) {
    if (!replaceIfDifferentBranch) return "branch-conflict";
    items = [];
  }
  if (branchId && state.branchId === branchId && items.length && state.validationStatus === "validated") {
    const currentCurrency = items.find((item) => item.currency)?.currency;
    const nextCurrency = typeof dish.currency === "string" ? dish.currency.toUpperCase() : null;
    if (currentCurrency && nextCurrency && currentCurrency !== nextCurrency) return "currency-conflict";
  }
  const existing = items.find((item) => item.dishId === dish.id);
  const previousCount = items.length;
  items = existing
    ? items.map((item) => item === existing ? { ...item, quantity: Math.min(MAX_QTY, item.quantity + 1) } : item)
    : [...items, {
        dishId: dish.id, restaurantId: nextRestaurantId, restaurantName: dish.restaurantName ?? null, name: dish.name,
        description: dish.description ?? "", image: dish.image ?? null,
        price: branchId ? Number(dish.price) : null,
        currency: branchId ? (dish.currency ?? null) : null,
        modifiers: Array.isArray(dish.modifiers) ? dish.modifiers : [], quantity: 1,
      }];
  const branchChanged = Boolean(branchId && state.branchId && state.branchId !== branchId);
  const needsValidation = !branchId || branchChanged || (Boolean(branchId) && previousCount > 0 && !state.branchId);
  if (needsValidation) items = items.map((item) => ({ ...item, price: null, currency: null }));
  cartState.set({
    items,
    restaurantId: nextRestaurantId ?? state.restaurantId ?? null,
    branchId: needsValidation ? (branchChanged ? branchId : null) : (branchId ?? state.branchId ?? null),
    branchName: needsValidation ? (branchChanged ? (branchName ?? null) : null) : (branchName ?? state.branchName ?? null),
    validationStatus: needsValidation ? "unvalidated" : "validated",
    unavailableItems: [],
  });
  return "added";
}


/** Reconcile stored cart rows against the selected branch's authoritative menu response. */
export function reconcileCartItems(items, menuItems, branchId) {
  const menuById = new Map((Array.isArray(menuItems) ? menuItems : [])
    .filter((dish) => dish?.branchId === branchId)
    .map((dish) => [dish.id, dish]));
  const unavailableItems = [];
  const nextItems = items.map((item) => {
    const dish = menuById.get(item.dishId);
    const price = dish ? Number(dish.price) : NaN;
    const currency = typeof dish?.currency === "string" ? dish.currency.trim().toUpperCase() : "";
    if (!dish || dish.available !== true || !Number.isFinite(price) || price < 0 || !currency) {
      unavailableItems.push(item.dishId);
      return { ...item, price: null, currency: null };
    }
    return { ...item, price, currency };
  });
  const currencies = new Set(nextItems.filter((item) => item.price !== null).map((item) => item.currency).filter(Boolean));
  return { items: nextItems, unavailableItems, currencyConflict: unavailableItems.length === 0 && currencies.size > 1 };
}

export function setQuantity(dishId, quantity) {
  const q = Number(quantity);
  if (!Number.isSafeInteger(q) || q < 1 || q > MAX_QTY) return false;
  cartState.set({ items: cartState.get().items.map((item) => item.dishId === dishId ? { ...item, quantity: q } : item) });
  return true;
}

export function removeItem(dishId) {
  const state = cartState.get();
  const items = state.items.filter((item) => item.dishId !== dishId);
  const unavailableItems = items.length ? state.unavailableItems.filter((id) => items.some((item) => item.dishId === id)) : [];
  const remainingValidated = items.length > 0 && items.every((item) =>
    item.price !== null && Number.isFinite(Number(item.price)) && typeof item.currency === "string" && item.currency.length > 0);
  const remainingCurrencies = new Set(items.map((item) => item.currency).filter(Boolean));
  let validationStatus = state.validationStatus;
  if (!items.length) validationStatus = "unvalidated";
  else if (["invalid", "currency-conflict"].includes(state.validationStatus) && unavailableItems.length === 0 && remainingValidated) {
    validationStatus = remainingCurrencies.size > 1 ? "currency-conflict" : "validated";
  }
  cartState.set({
    items,
    branchId: items.length ? state.branchId : null,
    restaurantId: items.length ? state.restaurantId : null,
    branchName: items.length ? state.branchName : null,
    validationStatus,
    unavailableItems,
  });
}

export const clearCart = () => cartState.set({
  items: [], branchId: null, restaurantId: null, branchName: null,
  validationStatus: "unvalidated", unavailableItems: [],
});
