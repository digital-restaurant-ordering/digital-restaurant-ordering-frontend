import test from "node:test";
import assert from "node:assert/strict";
import { createMenuBranchController } from "../src/pages/customer/menu-branch-controller.js";
import { dishCardHtml } from "../src/components/customer/cards.js";
import { addToCart, cartState, clearCart, getCartCount } from "../src/state/cart.state.js";

const REST_A = "10000000-0000-4000-8000-000000000001";
const BRANCH_A1 = { id: "20000000-0000-4000-8000-000000000001", restaurantId: REST_A, name: "Boeung Keng Kang", address: "St 63" };
const BRANCH_A2 = { id: "20000000-0000-4000-8000-000000000002", restaurantId: REST_A, name: "Toul Kork", address: "St 315" };
const ok = (data) => ({ ok: true, status: 200, data, error: null });

test("homepage catalog loads branch-specific pricing and availability and adds to shared cart", async () => {
  clearCart();
  const controller = createMenuBranchController({
    fetchBranches: async () => ok([BRANCH_A1, BRANCH_A2]),
    fetchMenu: async ({ branchId }) => {
      if (!branchId) return ok([{ id: "dish-1", name: "Fish Amok", branchId: null, price: null, currency: "USD", available: false }]);
      if (branchId === BRANCH_A1.id) {
        return ok([{ id: "dish-1", name: "Fish Amok", branchId: BRANCH_A1.id, price: 4.00, currency: "USD", available: true }]);
      }
      return ok([{ id: "dish-1", name: "Fish Amok", branchId: BRANCH_A2.id, price: 18000, currency: "KHR", available: false }]);
    },
  });

  // 1. Multiple branches: no branch selected -> price hidden, Add to Cart disabled
  const initialState = await controller.load({ restaurantId: REST_A, requestedBranchId: "" });
  assert.equal(initialState.branchId, null);
  const branchlessHtml = dishCardHtml(initialState.dishes[0]);
  assert.match(branchlessHtml, /Select a branch for price/);
  assert.match(branchlessHtml, /disabled/);

  // 2. Select Branch A1 -> branch-specific USD price, Add to Cart enabled and adds to cartState
  const selected = await controller.selectBranch(BRANCH_A1.id, { restaurantId: REST_A });
  assert.equal(selected, true);
  const dishA1 = controller.getState().dishes[0];
  const a1Html = dishCardHtml(dishA1);
  assert.match(a1Html, /\$4\.00/);
  assert.doesNotMatch(a1Html, /disabled/);

  assert.equal(addToCart(dishA1, BRANCH_A1.id, { restaurantId: REST_A, branchName: BRANCH_A1.name }), "added");
  assert.equal(getCartCount(), 1);
  assert.equal(cartState.get().branchId, BRANCH_A1.id);
  assert.equal(cartState.get().restaurantId, REST_A);
  assert.equal(cartState.get().branchName, BRANCH_A1.name);

  // 3. Switch to Branch A2 -> branch-specific KHR price and unavailable status
  await controller.selectBranch(BRANCH_A2.id, { restaurantId: REST_A });
  const dishA2 = controller.getState().dishes[0];
  const a2Html = dishCardHtml(dishA2);
  assert.match(a2Html, /KHR\s*18,000/);
  assert.match(a2Html, /Unavailable/);
  assert.match(a2Html, /disabled/);
  assert.equal(addToCart(dishA2, BRANCH_A2.id, { restaurantId: REST_A, branchName: BRANCH_A2.name }), "unavailable");

  // 4. Adding an available item from Branch A2 triggers branch-conflict instead of mixing branches
  const dishA2Available = { id: "dish-2", name: "Lok Lak", branchId: BRANCH_A2.id, price: 5.50, currency: "USD", available: true };
  assert.equal(
    addToCart(dishA2Available, BRANCH_A2.id, { restaurantId: REST_A, branchName: BRANCH_A2.name }),
    "branch-conflict",
  );
  assert.equal(cartState.get().branchId, BRANCH_A1.id);
  assert.equal(cartState.get().items.length, 1);

  clearCart();
});
