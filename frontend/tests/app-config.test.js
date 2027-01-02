import test from "node:test";
import assert from "node:assert/strict";
import { access } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { APP_CONFIG, getRoute, LOGO_URL, ROUTES, asset } from "../src/config/app-config.js";
import { PUBLIC_CONFIG } from "../public-config.js";
import { firebaseConfig, isFirebaseConfigured } from "../src/config/firebase-config.js";
import { restaurantCardHtml } from "../src/components/customer/restaurant-card.js";
import { checkoutButtonHtml } from "../src/pages/customer/cart.js";
import { NAV, pageHref } from "../src/components/admin/sidebar.js";

test("APP_CONFIG exposes the existing public API URL without changing compatibility exports", () => {
  assert.equal(APP_CONFIG.apiBaseUrl, PUBLIC_CONFIG.apiBaseUrl);
  assert.equal(ROUTES.API_BASE_URL, PUBLIC_CONFIG.apiBaseUrl);
  assert.equal(LOGO_URL, "/public/logos/logo.png");
  assert.deepEqual(firebaseConfig, ROUTES.firebase);
  assert.deepEqual(ROUTES.firebase, PUBLIC_CONFIG.firebase);
  assert.equal(isFirebaseConfigured, true);
});

test("configured browser routes point to existing documents under the static root", async (t) => {
  const documentRoot = fileURLToPath(new URL("..", import.meta.url));
  const routeFiles = {
    home: "index.html",
    menu: "src/pages/customer/menu.html",
    about: "src/pages/customer/about.html",
    contact: "src/pages/customer/contact.html",
    cart: "src/pages/customer/cart.html",
    account: "src/pages/customer/account.html",
    notifications: "src/pages/customer/notifications.html",
    login: "src/pages/auth/login.html",
    register: "src/pages/auth/register.html",
    kitchen: "src/pages/kitchen/kitchen.html",
    admin: "src/pages/admin/dashboard.html",
  };

  for (const [name, file] of Object.entries(routeFiles)) {
    await t.test(name, async () => {
      assert.equal(ROUTES[name], `/${file}`);
      await access(resolve(documentRoot, file));
    });
  }
});

test("admin sidebar links resolve to existing pages beside the dashboard", async (t) => {
  const documentRoot = fileURLToPath(new URL("..", import.meta.url));
  for (const [id] of NAV) {
    await t.test(id, async () => {
      const href = pageHref(id);
      assert.equal(href, `./${id === "overview" ? "dashboard" : id}.html`);
      await access(resolve(documentRoot, "src/pages/admin", href.slice(2)));
    });
  }
});

test("logo URL resolves to the existing logo file under the static root", async () => {
  const documentRoot = fileURLToPath(new URL("..", import.meta.url));
  assert.equal(LOGO_URL, "/public/logos/logo.png");
  await access(resolve(documentRoot, LOGO_URL.slice(1)));
});

test("unavailable customer destinations are omitted instead of producing undefined URLs", () => {
  for (const route of ["profile", "orders", "restaurants"]) {
    assert.equal(getRoute(route), null);
  }
  assert.equal(getRoute("checkout"), "/src/pages/customer/checkout.html");
  assert.equal(getRoute("account"), "/src/pages/customer/account.html");
  const checkout = checkoutButtonHtml();
  assert.match(checkout, /\sdisabled\s/);
  assert.doesNotMatch(checkout, /undefined/);
  assert.doesNotMatch(checkoutButtonHtml(true), /\sdisabled\s/);

  const card = restaurantCardHtml({
    id: "r1", name: "Cafe", cuisine: "Khmer", rating: 4.5,
    etaMinutes: "20 min", deliveryFee: 0, currency: "USD", image: null,
  });
  assert.match(card, /^\s*<article\b/);
  assert.doesNotMatch(card, /href="(?:undefined|null)/);
});

test("asset preserves absolute HTTP, HTTPS, and data URLs", () => {
  assert.equal(asset("https://images.example/dish.jpg?size=large"), "https://images.example/dish.jpg?size=large");
  assert.equal(asset("http://images.example/dish.jpg"), "http://images.example/dish.jpg");
  assert.equal(asset("data:image/png;base64,AA=="), "data:image/png;base64,AA==");
});

test("asset resolves local image paths at the frontend static root", () => {
  assert.equal(asset("public/images/dish.jpg"), "/public/images/dish.jpg");
  assert.equal(asset("/public/images/dish.jpg"), "/public/images/dish.jpg");
  assert.equal(asset("/images/dish.jpg"), "/public/images/dish.jpg");
  assert.equal(asset("images/dish.jpg"), "/public/images/dish.jpg");
  assert.equal(asset("/frontend/public/images/dish.jpg"), "/public/images/dish.jpg");
  assert.equal(asset(LOGO_URL), "/public/logos/logo.png");
});

test("asset returns an empty string for absent or blank values", () => {
  assert.equal(asset(null), "");
  assert.equal(asset(undefined), "");
  assert.equal(asset(""), "");
  assert.equal(asset("   "), "");
});
