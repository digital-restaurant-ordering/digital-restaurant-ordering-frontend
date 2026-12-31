import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  createMenuManagementController,
} from "../src/pages/admin/menu-management-controller.js";
import {
  renderMenuManagementHtml,
  renderMenuItemFormHtml,
  validateMenuItemForm,
} from "../src/pages/admin/menu-management-view.js";

const branches = [
  { id: "branch-a", name: "Downtown" },
  { id: "branch-b", name: "Riverside" },
];

test("Menu page does not claim its data is a demo", () => {
  const page = readFileSync(new URL("../src/pages/admin/menu.html", import.meta.url), "utf8");
  assert.match(page, /<span class="badge">Menu API<\/span>/);
  assert.doesNotMatch(page, /Demo data/);
});

test("loads categories for the selected restaurant and menu items for the selected accessible branch", async () => {
  const calls = [];
  const controller = createMenuManagementController({
    fetchCategories: async (restaurantId, options) => {
      calls.push({ type: "categories", restaurantId, options });
      return { ok: true, data: [{ id: "category-a", restaurantId, name: "Mains" }] };
    },
    fetchMenu: async (options) => {
      calls.push({ type: "menu", ...options });
      return { ok: true, data: [{ id: "item-a", branchId: options.branchId, name: "Curry" }] };
    },
  });

  const state = await controller.load({
    restaurantId: "restaurant-a",
    branchId: "branch-a",
    accessibleBranches: branches,
  });

  assert.equal(state.status, "ready");
  assert.equal(state.categories[0].name, "Mains");
  assert.equal(state.items[0].name, "Curry");
  assert.equal(calls.find((call) => call.type === "categories").restaurantId, "restaurant-a");
  assert.equal(calls.find((call) => call.type === "menu").restaurantId, "restaurant-a");
  assert.equal(calls.find((call) => call.type === "menu").branchId, "branch-a");
});

test("does not fetch branch menu data without a branch or for an unauthorized branch", async () => {
  const calls = [];
  const controller = createMenuManagementController({
    fetchCategories: async () => {
      calls.push("categories");
      return { ok: true, data: [] };
    },
    fetchMenu: async () => {
      calls.push("menu");
      return { ok: true, data: [] };
    },
  });

  const noBranch = await controller.load({ restaurantId: "restaurant-a" });
  assert.equal(noBranch.itemsStatus, "needs_branch");
  assert.deepEqual(calls, ["categories"]);

  calls.length = 0;
  const forbidden = await controller.load({
    restaurantId: "restaurant-a",
    branchId: "foreign-branch",
    accessibleBranches: branches,
  });
  assert.equal(forbidden.status, "forbidden");
  assert.deepEqual(calls, []);
});

test("surfaces API errors, unavailable endpoints, and allows retry", async () => {
  let menuAttempts = 0;
  const controller = createMenuManagementController({
    fetchCategories: async () => ({ ok: false, status: 501, error: { message: "Category API unavailable" } }),
    fetchMenu: async () => {
      menuAttempts += 1;
      return menuAttempts === 1
        ? { ok: false, status: 503, error: { message: "Menu service unavailable" } }
        : { ok: true, data: [{ id: "item-a", branchId: "branch-a" }] };
    },
  });

  const failed = await controller.load({
    restaurantId: "restaurant-a",
    branchId: "branch-a",
    accessibleBranches: branches,
  });
  assert.equal(failed.categoriesStatus, "unavailable");
  assert.equal(failed.itemsStatus, "error");
  assert.equal(failed.itemsError, "Menu service unavailable");

  const retried = await controller.load({
    restaurantId: "restaurant-a",
    branchId: "branch-a",
    accessibleBranches: branches,
  });
  assert.equal(retried.itemsStatus, "ready");
  assert.equal(retried.items.length, 1);
});

test("ignores stale menu responses after switching branches", async () => {
  let finishBranchA;
  const controller = createMenuManagementController({
    fetchCategories: async () => ({ ok: true, data: [] }),
    fetchMenu: ({ branchId }) => branchId === "branch-a"
      ? new Promise((resolve) => { finishBranchA = resolve; })
      : Promise.resolve({ ok: true, data: [{ id: "item-b", branchId }] }),
  });

  const branchARequest = controller.load({
    restaurantId: "restaurant-a",
    branchId: "branch-a",
    accessibleBranches: branches,
  });
  const branchBState = await controller.load({
    restaurantId: "restaurant-a",
    branchId: "branch-b",
    accessibleBranches: branches,
  });
  finishBranchA({ ok: true, data: [{ id: "item-a", branchId: "branch-a" }] });
  await branchARequest;

  assert.equal(branchBState.branchId, "branch-b");
  assert.equal(controller.getState().branchId, "branch-b");
  assert.deepEqual(controller.getState().items.map((item) => item.id), ["item-b"]);
});

test("renders escaped categories, branch-specific price and availability, and hides other-branch data", () => {
  const html = renderMenuManagementHtml({
    restaurantName: "Resto",
    branchName: "Downtown",
    canManageMenu: true,
    state: {
      branchId: "branch-a",
      categoriesStatus: "ready",
      categories: [{ id: "category-a", name: "<Mains>", description: "Meals", isActive: true }],
      itemsStatus: "ready",
      items: [
        {
          id: "item-a",
          branchId: "branch-a",
          categoryId: "category-a",
          categoryName: "Mains",
          name: "<Curry>",
          description: "Spicy",
          price: 12.5,
          currency: "USD",
          available: true,
          isActive: true,
        },
        { id: "item-b", branchId: "branch-b", name: "Other branch dish", price: 99, currency: "USD" },
      ],
    },
  });

  assert.match(html, /Restaurant: Resto · Branch: Downtown/);
  assert.match(html, /&lt;Mains&gt;/);
  assert.match(html, /&lt;Curry&gt;/);
  assert.match(html, /USD 12\.5/);
  assert.match(html, />Available</);
  assert.match(html, /data-menu-edit="item-a"/);
  assert.doesNotMatch(html, /Other branch dish|USD 99/);
});

test("does not render item-management actions without the established Admin scope", () => {
  const html = renderMenuManagementHtml({
    canManageMenu: false,
    state: {
      branchId: "branch-a",
      categoriesStatus: "ready",
      categories: [{ id: "category-a", name: "Mains" }],
      itemsStatus: "ready",
      items: [{ id: "item-a", branchId: "branch-a", name: "Curry", price: 12, currency: "USD" }],
    },
  });
  assert.doesNotMatch(html, /data-menu-create|data-menu-edit/);
});

test("renders retry, empty, unavailable, and branch-selection states", () => {
  const errorHtml = renderMenuManagementHtml({
    state: {
      categoriesStatus: "unavailable",
      categoriesError: "Categories unavailable",
      itemsStatus: "error",
      itemsError: "Menu load failed",
    },
  });
  assert.match(errorHtml, /API unavailable/);
  assert.match(errorHtml, /Categories unavailable/);
  assert.match(errorHtml, /Menu load failed/);
  assert.equal((errorHtml.match(/data-menu-retry="true"/g) || []).length, 2);

  const noBranch = renderMenuManagementHtml({
    state: { categoriesStatus: "empty", itemsStatus: "needs_branch", itemsError: "Select a branch" },
  });
  assert.match(noBranch, /No menu categories are available/);
  assert.match(noBranch, /Select a branch/);
});

test("search distinguishes unmatched results from a genuinely empty API response", () => {
  const html = renderMenuManagementHtml({
    query: "missing",
    state: {
      branchId: "branch-a",
      categoriesStatus: "ready",
      categories: [{ id: "category-a", name: "Mains" }],
      itemsStatus: "ready",
      items: [{ id: "item-a", branchId: "branch-a", name: "Curry", price: 12, currency: "USD" }],
    },
  });
  assert.match(html, /No categories match your search/);
  assert.match(html, /No menu items match your search/);
});

test("create and edit forms are UI-only and validate name, category, and non-negative price", () => {
  const categories = [{ id: "category-a", name: "Mains" }];
  const createHtml = renderMenuItemFormHtml({ categories, branchName: "Downtown" });
  const editHtml = renderMenuItemFormHtml({
    categories,
    branchName: "Downtown",
    currency: "USD",
    item: {
      id: "item-a",
      branchId: "branch-a",
      name: "Curry",
      categoryId: "category-a",
      price: 12.5,
      currency: "USD",
      available: true,
    },
  });
  assert.match(createHtml, /Create menu item/);
  assert.match(editHtml, /Edit menu item/);
  assert.match(editHtml, /value="12\.5"/);
  assert.match(editHtml, /Availability at Downtown/);
  assert.match(createHtml, /no request will be sent/i);
  assert.match(createHtml, /Validate details/);
  assert.doesNotMatch(createHtml, /action="https?:|\/api\//);

  assert.deepEqual(validateMenuItemForm({ name: "", categoryId: "", price: "", categories }), {
    name: "Enter a menu item name.",
    categoryId: "Choose a category from this restaurant.",
    price: "Enter a valid non-negative branch price.",
    available: "Choose whether this item is available at the selected branch.",
  });
  assert.notDeepEqual(validateMenuItemForm({
    name: "Curry", categoryId: "wrong", price: "12", available: "true", categories,
  }), {});
  assert.notDeepEqual(validateMenuItemForm({
    name: "Curry", categoryId: "category-a", price: "-1", available: "true", categories,
  }), {});
  assert.deepEqual(validateMenuItemForm({
    name: "Curry", categoryId: "category-a", price: "0", available: "false", categories,
  }), {});
});
