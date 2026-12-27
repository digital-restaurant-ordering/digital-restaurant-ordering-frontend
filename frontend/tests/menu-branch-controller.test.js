import test from "node:test";
import assert from "node:assert/strict";
import { createMenuBranchController, buildMenuUrl } from "../src/pages/customer/menu-branch-controller.js";
import { dishCardHtml } from "../src/components/customer/cards.js";

const RESTAURANT = "10000000-0000-4000-8000-000000000001";
const BRANCH_A = { id: "20000000-0000-4000-8000-000000000001", restaurantId: RESTAURANT, name: "Downtown", address: "1 Main St" };
const BRANCH_B = { id: "20000000-0000-4000-8000-000000000002", restaurantId: RESTAURANT, name: "Riverside", address: "2 River Rd" };
const ok = (data) => ({ ok: true, status: 200, data, error: null });

test("loads branches, validates the URL selection, and loads the branch menu", async () => {
  const states = [];
  const menuCalls = [];
  const controller = createMenuBranchController({
    fetchBranches: async (restaurantId, options) => {
      assert.equal(restaurantId, RESTAURANT);
      assert.ok(options.signal instanceof AbortSignal);
      return ok([BRANCH_A, BRANCH_B]);
    },
    fetchMenu: async (options) => { menuCalls.push(options); return ok([]); },
    onStateChange: (state) => states.push(state),
  });

  const state = await controller.load({ restaurantId: RESTAURANT, requestedBranchId: BRANCH_B.id, categoryId: "cat-1" });
  assert.equal(states[0].branchesStatus, "loading");
  assert.equal(state.branchesStatus, "ready");
  assert.equal(state.branchId, BRANCH_B.id);
  assert.deepEqual(state.branches, [BRANCH_A, BRANCH_B]);
  assert.equal(menuCalls[0].branchId, BRANCH_B.id);
  assert.equal(menuCalls[0].categoryId, "cat-1");
});

test("rejects an invalid URL branch and requests the branchless menu", async () => {
  const menuCalls = [];
  const controller = createMenuBranchController({
    fetchBranches: async () => ok([BRANCH_A]),
    fetchMenu: async (options) => { menuCalls.push(options); return ok([]); },
  });
  const state = await controller.load({ restaurantId: RESTAURANT, requestedBranchId: "inactive-or-foreign" });
  assert.equal(state.branchId, null);
  assert.equal(menuCalls[0].branchId, undefined);
});

test("selection reloads menu with the selected branch and rejects branches outside the fetched list", async () => {
  const menuCalls = [];
  const controller = createMenuBranchController({
    fetchBranches: async () => ok([BRANCH_A, BRANCH_B]),
    fetchMenu: async (options) => { menuCalls.push(options); return ok([]); },
  });
  await controller.load({ restaurantId: RESTAURANT });
  assert.equal(await controller.selectBranch(BRANCH_A.id, { restaurantId: RESTAURANT, categoryId: "cat-2" }), true);
  assert.equal(menuCalls.at(-1).branchId, BRANCH_A.id);
  assert.equal(menuCalls.at(-1).categoryId, "cat-2");
  assert.equal(await controller.selectBranch("unknown", { restaurantId: RESTAURANT }), false);
  assert.equal(controller.getState().branchId, BRANCH_A.id);
});

test("a branch that became inactive is cleared before its menu is loaded", async () => {
  let branchFetches = 0;
  const menuCalls = [];
  const controller = createMenuBranchController({
    fetchBranches: async () => {
      branchFetches += 1;
      return ok(branchFetches === 1 ? [BRANCH_A] : []);
    },
    fetchMenu: async (options) => { menuCalls.push(options); return ok([]); },
  });
  await controller.load({ restaurantId: RESTAURANT });
  const selected = await controller.selectBranch(BRANCH_A.id, { restaurantId: RESTAURANT });
  assert.equal(selected, false);
  assert.equal(controller.getState().branchId, null);
  assert.equal(menuCalls.at(-1).branchId, undefined);
});

test("selection immediately aborts Branch A menu while Branch B revalidation is pending", async () => {
  let finishBranchBValidation;
  let finishBranchAMenu;
  let finishBranchBMenu;
  let branchFetches = 0;
  let branchAMenuSignal;
  const renderedStates = [];
  const controller = createMenuBranchController({
    fetchBranches: async () => {
      branchFetches += 1;
      if (branchFetches === 1) return ok([BRANCH_A, BRANCH_B]);
      return new Promise((resolve) => { finishBranchBValidation = resolve; });
    },
    fetchMenu: (options) => {
      if (options.branchId === BRANCH_A.id) {
        branchAMenuSignal = options.signal;
        return new Promise((resolve) => { finishBranchAMenu = resolve; });
      }
      if (options.branchId === BRANCH_B.id) {
        return new Promise((resolve) => { finishBranchBMenu = resolve; });
      }
      return Promise.resolve(ok([]));
    },
    onStateChange: (state) => renderedStates.push({
      menuStatus: state.menuStatus,
      branchId: state.branchId,
      dishes: state.dishes.map((dish) => dish.id),
      menuError: state.menuError,
    }),
  });

  const initialLoad = controller.load({ restaurantId: RESTAURANT, requestedBranchId: BRANCH_A.id });
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(controller.getState().menuStatus, "loading");

  let revalidationComplete = false;
  const branchBSelection = controller.selectBranch(BRANCH_B.id, { restaurantId: RESTAURANT });
  const branchBValidationPromise = new Promise((resolve) => { finishBranchBValidation = resolve; });
  branchBValidationPromise.then(() => { revalidationComplete = true; });
  assert.equal(branchAMenuSignal.aborted, true);

  finishBranchAMenu(ok([{ id: "branch-a-stale", branchId: BRANCH_A.id, price: 9, available: true }]));
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(revalidationComplete, false);
  assert.equal(controller.getState().menuStatus, "loading");
  assert.deepEqual(controller.getState().dishes, []);
  assert.equal(controller.getState().menuError, null);
  assert.equal(renderedStates.some((entry) => entry.dishes.includes("branch-a-stale")), false);

  finishBranchBValidation(ok([BRANCH_A, BRANCH_B]));
  await new Promise((resolve) => setImmediate(resolve));
  finishBranchBMenu(ok([{ id: "branch-b-current", branchId: BRANCH_B.id, price: 7, available: true }]));
  await branchBSelection;
  await initialLoad;
  assert.equal(controller.getState().branchId, BRANCH_B.id);
  assert.deepEqual(controller.getState().dishes.map((dish) => dish.id), ["branch-b-current"]);
  assert.equal(renderedStates.some((entry) => entry.dishes.includes("branch-a-stale")), false);
});

test("an older menu error cannot replace Branch B loading or ready state", async () => {
  let finishOldMenu;
  let finishBranchBValidation;
  let calls = 0;
  const controller = createMenuBranchController({
    fetchBranches: async () => {
      calls += 1;
      return calls === 1
        ? ok([BRANCH_A, BRANCH_B])
        : new Promise((resolve) => { finishBranchBValidation = resolve; });
    },
    fetchMenu: (options) => options.branchId === BRANCH_A.id
      ? new Promise((resolve, reject) => { finishOldMenu = () => reject(new Error("old branch menu failed")); })
      : Promise.resolve(ok([{ id: "branch-b-current", branchId: BRANCH_B.id, price: 7, available: true }])),
  });
  const initialLoad = controller.load({ restaurantId: RESTAURANT, requestedBranchId: BRANCH_A.id });
  await new Promise((resolve) => setImmediate(resolve));
  const selection = controller.selectBranch(BRANCH_B.id, { restaurantId: RESTAURANT });
  finishOldMenu();
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(controller.getState().menuStatus, "loading");
  assert.equal(controller.getState().menuError, null);
  finishBranchBValidation(ok([BRANCH_A, BRANCH_B]));
  await selection;
  await initialLoad;
  assert.equal(controller.getState().menuStatus, "ready");
  assert.equal(controller.getState().menuError, null);
  assert.equal(controller.getState().dishes[0].id, "branch-b-current");
});

test("failed branch revalidation safely clears the selection and loads an unpriced menu", async () => {
  let branchFetches = 0;
  const menuCalls = [];
  const controller = createMenuBranchController({
    fetchBranches: async () => {
      branchFetches += 1;
      return branchFetches === 1
        ? ok([BRANCH_A])
        : { ok: false, status: 503, error: { message: "Branch check failed." } };
    },
    fetchMenu: async (options) => { menuCalls.push(options); return ok([]); },
  });
  await controller.load({ restaurantId: RESTAURANT });
  const selected = await controller.selectBranch(BRANCH_A.id, { restaurantId: RESTAURANT });
  assert.equal(selected, false);
  assert.equal(controller.getState().branchesStatus, "error");
  assert.equal(controller.getState().branchId, null);
  assert.equal(menuCalls.at(-1).branchId, undefined);
});

test("synchronizes branch selection while preserving restaurant, category, search, and other URL parameters", () => {
  const next = buildMenuUrl("https://delish.example/menu.html?restaurant_id=old&category_id=cat-9&q=spicy&campaign=spring#top", {
    restaurantId: RESTAURANT,
    branchId: BRANCH_A.id,
    categoryId: "cat-2",
    query: "  noodle ",
  });
  const url = new URL(next, "https://delish.example");
  assert.equal(url.searchParams.get("restaurant_id"), RESTAURANT);
  assert.equal(url.searchParams.get("branch_id"), BRANCH_A.id);
  assert.equal(url.searchParams.get("category_id"), "cat-2");
  assert.equal(url.searchParams.get("q"), "noodle");
  assert.equal(url.searchParams.get("campaign"), "spring");
  assert.equal(url.hash, "#top");

  const cleared = new URL(buildMenuUrl(next, { restaurantId: RESTAURANT, branchId: "", categoryId: "cat-2", query: "noodle" }), "https://delish.example");
  assert.equal(cleared.searchParams.has("branch_id"), false);
});

test("empty branch lists and branch API failures leave menu items unpriced and unavailable", async () => {
  const menuCalls = [];
  const emptyBranches = createMenuBranchController({
    fetchBranches: async () => ok([]),
    fetchMenu: async (options) => { menuCalls.push(options); return ok([{ id: "item-1", branchId: null, price: null, available: false }]); },
  });
  const emptyState = await emptyBranches.load({ restaurantId: RESTAURANT });
  assert.equal(emptyState.branchesStatus, "ready");
  assert.deepEqual(emptyState.branches, []);
  assert.equal(emptyState.branchId, null);
  assert.equal(menuCalls[0].branchId, undefined);
  const unavailableHtml = dishCardHtml(emptyState.dishes[0]);
  assert.match(unavailableHtml, /Select a branch for price/);
  assert.match(unavailableHtml, /disabled/);

  const failedBranches = createMenuBranchController({
    fetchBranches: async () => ({ ok: false, status: 503, error: { message: "Branches unavailable." } }),
    fetchMenu: async () => ok([]),
  });
  const failedState = await failedBranches.load({ restaurantId: RESTAURANT });
  assert.equal(failedState.branchesStatus, "error");
  assert.equal(failedState.branchId, null);
  assert.equal(failedState.branchError, "Branches unavailable.");
});

test("menu API failures are surfaced without retaining old branch dishes", async () => {
  let requests = 0;
  const controller = createMenuBranchController({
    fetchBranches: async () => ok([BRANCH_A]),
    fetchMenu: async () => {
      requests += 1;
      return requests === 1
        ? ok([{ id: "old-item", branchId: BRANCH_A.id, price: 5, available: true }])
        : { ok: false, status: 503, error: { message: "Menu unavailable." } };
    },
  });
  await controller.load({ restaurantId: RESTAURANT, requestedBranchId: BRANCH_A.id });
  const selected = await controller.selectBranch(BRANCH_A.id, { restaurantId: RESTAURANT });
  assert.equal(selected, true);
  assert.equal(controller.getState().menuStatus, "error");
  assert.equal(controller.getState().menuError, "Menu unavailable.");
  assert.deepEqual(controller.getState().dishes, []);
});

test("rapid branch switching prevents an older menu response from overwriting the latest choice", async () => {
  const pending = new Map();
  const controller = createMenuBranchController({
    fetchBranches: async () => ok([BRANCH_A, BRANCH_B]),
    fetchMenu: (options) => new Promise((resolve) => pending.set(options.branchId || "none", resolve)),
  });
  const initial = controller.load({ restaurantId: RESTAURANT });
  await new Promise((resolve) => setImmediate(resolve));
  const first = controller.selectBranch(BRANCH_A.id, { restaurantId: RESTAURANT });
  await new Promise((resolve) => setImmediate(resolve));
  const latest = controller.selectBranch(BRANCH_B.id, { restaurantId: RESTAURANT });
  await new Promise((resolve) => setImmediate(resolve));
  pending.get(BRANCH_B.id)(ok([{ id: "latest", branchId: BRANCH_B.id, price: 5, available: true }]));
  await latest;
  pending.get(BRANCH_A.id)(ok([{ id: "stale", branchId: BRANCH_A.id, price: 1, available: true }]));
  await first;
  pending.get("none")(ok([]));
  await initial;
  assert.equal(controller.getState().branchId, BRANCH_B.id);
  assert.equal(controller.getState().dishes[0].id, "latest");
});
