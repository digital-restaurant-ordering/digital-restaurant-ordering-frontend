import test from "node:test";
import assert from "node:assert/strict";
import { createMenuBranchController, buildMenuUrl } from "../src/pages/customer/menu-branch-controller.js";
import { dishCardHtml } from "../src/components/customer/cards.js";
import { addToCart, cartState, clearCart, removeItem } from "../src/state/cart.state.js";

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
