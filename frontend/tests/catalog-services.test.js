import test from "node:test";
import assert from "node:assert/strict";
import { createApiClient } from "../src/services/api-client.js";
import {
  createCatalogApi,
  normalizeRestaurant,
  normalizeBranch,
  normalizeCategory,
  normalizeMenuItem,
  parseNumericPrice,
} from "../src/services/catalog-client.js";
import { restaurantCardHtml, dishCardHtml } from "../src/components/customer/cards.js";

function makeCatalog(handler) {
  const calls = [];
  const client = createApiClient({
    baseUrl: "http://localhost:5000/api/v1",
    getToken: async () => "test-firebase-token",
    fetchImpl: async (url, options) => {
      calls.push({ url, options });
      return handler(url, options);
    },
  });
  return { catalog: createCatalogApi({ client }), calls };
}

const jsonResponse = (body, status = 200) => ({
  ok: status >= 200 && status < 300,
  status,
  text: async () => JSON.stringify(body),
});

test("parseNumericPrice handles PostgreSQL NUMERIC strings and rejects invalid values", () => {
  assert.equal(parseNumericPrice("18.50"), 18.5);
  assert.equal(parseNumericPrice("0"), 0);
  assert.equal(parseNumericPrice(12.25), 12.25);
  assert.equal(parseNumericPrice(null), null);
  assert.equal(parseNumericPrice(undefined), null);
  assert.equal(parseNumericPrice(""), null);
  assert.equal(parseNumericPrice("abc"), null);
  assert.equal(parseNumericPrice(-5), null);
  assert.equal(parseNumericPrice(NaN), null);
});

test("normalizeRestaurant preserves only real backend fields", () => {
  const result = normalizeRestaurant({
    id: "r-1",
    name: "Osteria Bella",
    description: "Wood-fired kitchen",
    status: "active",
    created_at: "2026-01-01T00:00:00Z",
    updated_at: "2026-01-02T00:00:00Z",
  });
  assert.equal(result.id, "r-1");
  assert.equal(result.name, "Osteria Bella");
  assert.equal(result.description, "Wood-fired kitchen");
  assert.equal(result.image, null);
  assert.equal("rating" in result, false);
  assert.equal("cuisine" in result, false);
  assert.equal("prepTime" in result, false);
  assert.equal("fee" in result, false);
});

test("normalizeCategory maps backend category rows cleanly", () => {
  const cat = normalizeCategory({
    id: "c-1",
    restaurant_id: "r-1",
    name: "Pizza",
    description: null,
    sort_order: 2,
    is_active: true,
  });
  assert.deepEqual(cat, {
    id: "c-1",
    restaurantId: "r-1",
    name: "Pizza",
    description: "",
    sortOrder: 2,
    isActive: true,
  });
});

test("normalizeBranch maps only public branch fields", () => {
  assert.deepEqual(normalizeBranch({
    id: "b-1",
    restaurant_id: "r-1",
    name: "Downtown",
    address: "1 Main St",
    phone: "555-0100",
    status: "active",
  }), {
    id: "b-1",
    restaurantId: "r-1",
    name: "Downtown",
    address: "1 Main St",
  });
  assert.equal(normalizeBranch(null), null);
});

test("normalizeMenuItem gates price, currency, and availability on branch_id", () => {
  const withoutBranch = normalizeMenuItem({
    id: "m-1",
    category_id: "c-1",
    category_name: "Pizza",
    name: "Margherita",
    description: "Classic",
    image_url: "https://example.com/pizza.jpg",
    branch_id: null,
    price: "18.50",
    currency: "USD",
    is_available: true,
    is_active: true,
  });
  assert.equal(withoutBranch.branchId, null);
  assert.equal(withoutBranch.price, null);
  assert.equal(withoutBranch.currency, null);
  assert.equal(withoutBranch.available, false);

  const withBranch = normalizeMenuItem({
    id: "m-2",
    category_id: "c-1",
    category_name: "Pizza",
    name: "Diavola",
    description: "Spicy",
    image_url: null,
    branch_id: "b-1",
    price: "19.75",
    currency: "usd",
    is_available: true,
    is_active: true,
  });
  assert.equal(withBranch.branchId, "b-1");
  assert.equal(withBranch.price, 19.75);
  assert.equal(withBranch.currency, "USD");
  assert.equal(withBranch.available, true);
});

test("listRestaurants and getRestaurant send public requests without Authorization header", async () => {
  const { catalog, calls } = makeCatalog((url) => {
    if (url.endsWith("/restaurants")) {
      return jsonResponse({ success: true, restaurants: [{ id: "r-1", name: "Delish", status: "active" }] });
    }
    return jsonResponse({ success: true, restaurant: { id: "r-1", name: "Delish", status: "active" } });
  });

  const list = await catalog.listRestaurants();
  assert.equal(list.ok, true);
  assert.equal(list.data.length, 1);
  assert.equal(calls[0].url, "http://localhost:5000/api/v1/restaurants");
  assert.equal(calls[0].options.headers.Authorization, undefined);

  const single = await catalog.getRestaurant("r-1");
  assert.equal(single.ok, true);
  assert.equal(single.data.name, "Delish");
  assert.equal(calls[1].url, "http://localhost:5000/api/v1/restaurants/r-1");
});

test("listPublicBranches sends an unauthenticated request and normalizes branches", async () => {
  const { catalog, calls } = makeCatalog(() => jsonResponse({
    success: true,
    branches: [{ id: "b-1", restaurant_id: "r-1", name: "Downtown", address: "1 Main St" }],
  }));

  const controller = new AbortController();
  const result = await catalog.listPublicBranches("r-1", { signal: controller.signal });

  assert.equal(result.ok, true);
  assert.deepEqual(result.data, [
    { id: "b-1", restaurantId: "r-1", name: "Downtown", address: "1 Main St" },
  ]);
  assert.equal(calls[0].url, "http://localhost:5000/api/v1/restaurants/r-1/public-branches");
  assert.equal(calls[0].options.headers.Authorization, undefined);
  assert.equal(calls[0].options.signal, controller.signal);
});

test("listPublicBranches handles empty lists, invalid IDs, 404s, and network failures", async () => {
  const empty = makeCatalog(() => jsonResponse({ success: true, branches: [] }));
  const emptyResult = await empty.catalog.listPublicBranches("r-1");
  assert.equal(emptyResult.ok, true);
  assert.deepEqual(emptyResult.data, []);

  const invalid = makeCatalog(() => jsonResponse({ success: false, message: "A valid restaurant id is required." }, 400));
  const invalidResult = await invalid.catalog.listPublicBranches("not-a-uuid");
  assert.equal(invalidResult.ok, false);
  assert.equal(invalidResult.status, 400);
  assert.equal(invalidResult.error.message, "A valid restaurant id is required.");
  assert.equal(invalid.calls[0].url, "http://localhost:5000/api/v1/restaurants/not-a-uuid/public-branches");

  const missing = makeCatalog(() => jsonResponse({ success: false, message: "Restaurant not found." }, 404));
  const missingResult = await missing.catalog.listPublicBranches("r-missing");
  assert.equal(missingResult.ok, false);
  assert.equal(missingResult.status, 404);
  assert.equal(missingResult.error.message, "Restaurant not found.");

  const unavailable = makeCatalog(() => { throw new Error("network unavailable"); });
  const networkResult = await unavailable.catalog.listPublicBranches("r-1");
  assert.equal(networkResult.ok, false);
  assert.equal(networkResult.status, 0);
  assert.match(networkResult.error.message, /Can't reach the server/);
});

test("listCategories passes restaurant_id query param and returns normalized categories", async () => {
  const { catalog, calls } = makeCatalog(() => jsonResponse({
    success: true,
    categories: [{ id: "c-1", restaurant_id: "r-1", name: "Drinks", sort_order: 1, is_active: true }],
  }));

  const result = await catalog.listCategories("r-1");
  assert.equal(result.ok, true);
  assert.equal(calls[0].url, "http://localhost:5000/api/v1/categories?restaurant_id=r-1");
  assert.equal(calls[0].options.headers.Authorization, "Bearer test-firebase-token");
  assert.equal(result.data[0].name, "Drinks");
});

test("listMenu and getMenuItem forward query params, AbortSignal, and propagate API errors", async () => {
  const { catalog, calls } = makeCatalog((url) => {
    if (url.includes("/menu/m-99")) {
      return jsonResponse({ success: false, message: "Menu item not found." }, 404);
    }
    return jsonResponse({
      success: true,
      items: [{
        id: "m-1",
        category_id: "c-1",
        category_name: "Pasta",
        name: "Truffle Pasta",
        branch_id: "b-1",
        price: "22.00",
        currency: "USD",
        is_available: true,
        is_active: true,
      }],
    });
  });

  const controller = new AbortController();
  const list = await catalog.listMenu({ restaurantId: "r-1", branchId: "b-1", categoryId: "c-1", signal: controller.signal });
  assert.equal(list.ok, true);
  assert.equal(calls[0].url, "http://localhost:5000/api/v1/menu?restaurant_id=r-1&branch_id=b-1&category_id=c-1");
  assert.equal(calls[0].options.signal, controller.signal);
  assert.equal(list.data[0].price, 22);

  const missing = await catalog.getMenuItem("m-99", { branchId: "b-1" });
  assert.equal(missing.ok, false);
  assert.equal(missing.status, 404);
  assert.equal(missing.error.message, "Menu item not found.");
});

test("restaurantCardHtml omits absent optional fields and escapes text", () => {
  const html = restaurantCardHtml({ id: "r-1", name: "<Bella>", description: "Wood-fired" }, { href: "/menu.html?restaurant_id=r-1" });
  assert.match(html, /&lt;Bella&gt;/);
  assert.match(html, /Wood-fired/);
  assert.doesNotMatch(html, /rating/);
  assert.doesNotMatch(html, /Free Delivery/);
  assert.doesNotMatch(html, /schedule/);
  assert.match(html, /href="\/menu\.html\?restaurant_id=r-1"/);
});

test("dishCardHtml disables Add to Cart and prompts for branch when price is absent", () => {
  const noBranch = dishCardHtml({ id: "m-1", name: "Margherita", description: "Fresh basil", branchId: null, price: null, available: false });
  assert.match(noBranch, /Select a branch for price/);
  assert.match(noBranch, /disabled/);
  assert.doesNotMatch(noBranch, /\$0\.00/);
  assert.doesNotMatch(noBranch, /rating/);

  const available = dishCardHtml({ id: "m-2", name: "Tiramisu", description: "", branchId: "b-1", price: 10.5, currency: "USD", available: true });
  assert.match(available, /\$10\.50/);
  assert.doesNotMatch(available, /disabled/);

  const unavailable = dishCardHtml({ id: "m-3", name: "Sold Out", description: "", branchId: "b-1", price: 12, currency: "USD", available: false });
  assert.match(unavailable, /\$12\.00/);
  assert.match(unavailable, /Unavailable/);
  assert.match(unavailable, /disabled/);
});
