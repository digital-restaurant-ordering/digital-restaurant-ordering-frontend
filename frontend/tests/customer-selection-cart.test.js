import test from "node:test";
import assert from "node:assert/strict";
import { createMenuBranchController, buildMenuUrl } from "../src/pages/customer/menu-branch-controller.js";
import { dishCardHtml } from "../src/components/customer/cards.js";
import { addToCart, cartState, clearCart, removeItem, reconcileCartItems } from "../src/state/cart.state.js";

const REST_A = "10000000-0000-4000-8000-000000000001";
const BRANCH_A1 = { id: "20000000-0000-4000-8000-000000000001", restaurantId: REST_A, name: "Downtown", address: "1 Main St" };
const BRANCH_A2 = { id: "20000000-0000-4000-8000-000000000002", restaurantId: REST_A, name: "Riverside", address: "2 River Rd" };
const ok = (data) => ({ ok: true, status: 200, data, error: null });

test("auto-selects the single active branch when no branch_id is requested", async () => {
  const menuCalls = [];
  const controller = createMenuBranchController({
    fetchBranches: async () => ok([BRANCH_A1]),
    fetchMenu: async (options) => { menuCalls.push(options); return ok([]); },
  });
  const state = await controller.load({ restaurantId: REST_A, requestedBranchId: "" });
  assert.equal(state.branchId, BRANCH_A1.id);
  assert.equal(menuCalls[0].branchId, BRANCH_A1.id);
});

test("requires explicit selection when multiple active branches exist", async () => {
  const menuCalls = [];
  const controller = createMenuBranchController({
    fetchBranches: async () => ok([BRANCH_A1, BRANCH_A2]),
    fetchMenu: async (options) => { menuCalls.push(options); return ok([]); },
  });
  const state = await controller.load({ restaurantId: REST_A, requestedBranchId: "" });
  assert.equal(state.branchId, null);
  assert.equal(menuCalls[0].branchId, undefined);
});

test("invalid branch_id never silently selects another branch even with one active branch", async () => {
  const menuCalls = [];
  const controller = createMenuBranchController({
    fetchBranches: async () => ok([BRANCH_A1]),
    fetchMenu: async (options) => { menuCalls.push(options); return ok([]); },
  });
  const state = await controller.load({ restaurantId: REST_A, requestedBranchId: "invalid-branch-id" });
  assert.equal(state.branchId, null);
  assert.equal(menuCalls[0].branchId, undefined);
});

test("buildMenuUrl clears invalid or empty restaurant_id and branch_id for URL persistence", () => {
  const withSelection = buildMenuUrl("https://delish.example/src/pages/customer/menu.html", {
    restaurantId: REST_A,
    branchId: BRANCH_A2.id,
    categoryId: "cat-1",
    query: "amok",
  });
  const parsed = new URL(withSelection, "https://delish.example");
  assert.equal(parsed.searchParams.get("restaurant_id"), REST_A);
  assert.equal(parsed.searchParams.get("branch_id"), BRANCH_A2.id);
  assert.equal(parsed.searchParams.get("category_id"), "cat-1");
  assert.equal(parsed.searchParams.get("q"), "amok");

  const cleared = buildMenuUrl(withSelection, { restaurantId: "", branchId: "", categoryId: "", query: "" });
  const parsedCleared = new URL(cleared, "https://delish.example");
  assert.equal(parsedCleared.searchParams.has("restaurant_id"), false);
  assert.equal(parsedCleared.searchParams.has("branch_id"), false);
});

test("dishCardHtml disables Add to Cart and hides branch price when no branch is selected", () => {
  const html = dishCardHtml({
    id: "dish-1",
    name: "Fish Amok",
    description: "Steamed fish",
    categoryName: "Khmer",
    branchId: null,
    price: null,
    currency: "USD",
    available: false,
  });
  assert.match(html, /Select a branch for price/);
  assert.match(html, /Select a branch/);
  assert.match(html, /disabled/);
});

test("cart state preserves restaurantId and branchName and enforces single-branch consistency", () => {
  clearCart();
  const dishA = { id: "d1", name: "Fish Amok", price: 4.5, currency: "USD", available: true };
  assert.equal(
    addToCart(dishA, BRANCH_A1.id, { restaurantId: REST_A, branchName: BRANCH_A1.name }),
    "added",
  );
  assert.equal(cartState.get().branchId, BRANCH_A1.id);
  assert.equal(cartState.get().restaurantId, REST_A);
  assert.equal(cartState.get().branchName, BRANCH_A1.name);

  const dishB = { id: "d2", name: "Lok Lak", price: 5.5, currency: "USD", available: true };
  assert.equal(
    addToCart(dishB, BRANCH_A2.id, { restaurantId: REST_A, branchName: BRANCH_A2.name }),
    "branch-conflict",
  );
  assert.equal(
    addToCart(dishB, BRANCH_A2.id, { replaceIfDifferentBranch: true, restaurantId: REST_A, branchName: BRANCH_A2.name }),
    "added",
  );
  assert.equal(cartState.get().branchId, BRANCH_A2.id);
  assert.equal(cartState.get().branchName, BRANCH_A2.name);
  assert.equal(cartState.get().items.length, 1);

  removeItem("d2");
  assert.equal(cartState.get().branchId, null);
  assert.equal(cartState.get().restaurantId, null);
  assert.equal(cartState.get().branchName, null);
});


test("branchless dishes can be added to the cart with no fabricated price", () => {
  clearCart();
  const dish = {
    id: "d3", name: "Amok", description: "Fish curry", image: null,
    restaurantId: REST_A, restaurantName: "Delish Kitchen",
    branchId: null, price: null, currency: null, available: false, isActive: true,
  };
  assert.equal(addToCart(dish, null, { restaurantId: REST_A }), "added");
  const state = cartState.get();
  assert.equal(state.branchId, null);
  assert.equal(state.restaurantId, REST_A);
  assert.equal(state.items[0].price, null);
  assert.equal(state.items[0].currency, null);
  assert.equal(state.validationStatus, "unvalidated");
  clearCart();
});

test("cart rejects dishes from another restaurant unless the customer confirms a new cart", () => {
  clearCart();
  const dishA = { id: "a", name: "Dish A", restaurantId: REST_A, available: false };
  const restaurantB = "10000000-0000-4000-8000-000000000002";
  addToCart(dishA, null, { restaurantId: REST_A });
  assert.equal(addToCart({ id: "b", name: "Dish B", restaurantId: restaurantB }, null, { restaurantId: restaurantB }), "restaurant-conflict");
  assert.equal(cartState.get().items.length, 1);
  assert.equal(addToCart({ id: "b", name: "Dish B", restaurantId: restaurantB }, null, {
    restaurantId: restaurantB, replaceIfDifferentRestaurant: true,
  }), "added");
  assert.equal(cartState.get().restaurantId, restaurantB);
  assert.equal(cartState.get().items.length, 1);
  clearCart();
});


test("branch reconciliation uses only matching-branch menu rows and real prices", () => {
  const branchItems = [
    { id: "d1", branchId: BRANCH_A1.id, price: 4.25, currency: "usd", available: true },
    { id: "d2", branchId: BRANCH_A1.id, price: null, currency: null, available: false },
    { id: "d3", branchId: BRANCH_A2.id, price: 99, currency: "USD", available: true },
  ];
  const cartItems = [
    { dishId: "d1", name: "Fish Amok", quantity: 2, price: null, currency: null },
    { dishId: "d2", name: "Lok Lak", quantity: 1, price: null, currency: null },
    { dishId: "missing", name: "Missing", quantity: 1, price: null, currency: null },
    { dishId: "d3", name: "Wrong branch", quantity: 1, price: null, currency: null },
  ];
  const result = reconcileCartItems(cartItems, branchItems, BRANCH_A1.id);
  assert.equal(result.items[0].price, 4.25);
  assert.equal(result.items[0].currency, "USD");
  assert.deepEqual(result.unavailableItems, ["d2", "missing", "d3"]);
  assert.equal(result.items[1].price, null);
  assert.equal(result.items[3].price, null);
});


test("reconciliation blocks mixed currencies instead of summing them as one total", () => {
  const result = reconcileCartItems([
    { dishId: "d1", name: "Dish 1", quantity: 1 },
    { dishId: "d2", name: "Dish 2", quantity: 1 },
  ], [
    { id: "d1", branchId: BRANCH_A1.id, price: 4, currency: "USD", available: true },
    { id: "d2", branchId: BRANCH_A1.id, price: 16000, currency: "KHR", available: true },
  ], BRANCH_A1.id);
  assert.equal(result.currencyConflict, true);
  assert.deepEqual(result.unavailableItems, []);
});


test("removing an unavailable item restores checkout eligibility when the remaining cart is valid", () => {
  clearCart();
  cartState.set({
    restaurantId: REST_A, branchId: BRANCH_A1.id, branchName: "Downtown",
    validationStatus: "invalid", unavailableItems: ["bad-item"],
    items: [
      { dishId: "good-item", name: "Good", quantity: 1, price: 4, currency: "USD" },
      { dishId: "bad-item", name: "Unavailable", quantity: 1, price: null, currency: null },
    ],
  });
  removeItem("bad-item");
  assert.equal(cartState.get().validationStatus, "validated");
  assert.deepEqual(cartState.get().unavailableItems, []);
  clearCart();
});


test("branch-specific add rejects a second currency instead of mixing cart totals", () => {
  clearCart();
  const first = { id: "usd-item", name: "USD item", price: 4, currency: "USD", available: true };
  const second = { id: "khr-item", name: "KHR item", price: 16000, currency: "KHR", available: true };
  assert.equal(addToCart(first, BRANCH_A1.id, { restaurantId: REST_A }), "added");
  assert.equal(addToCart(second, BRANCH_A1.id, { restaurantId: REST_A }), "currency-conflict");
  assert.equal(cartState.get().items.length, 1);
  clearCart();
});
