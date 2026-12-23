// Central app settings. Development API base URL is defined in the README.
export const APP_CONFIG = Object.freeze({
  appName: "Delish Restaurant",
  apiBaseUrl: "http://localhost:5000/api/v1",
  defaultCurrency: "USD", // USD or KHR; never mix currencies in one calculation
});

// Project root, derived from this file's location (src/config/), so the app works
// whether it is served from "/" or from a subfolder such as "/frontend/".
const ROOT = new URL("../../", import.meta.url);
const route = (path) => new URL(path, ROOT).pathname;

/** URL for a file under the project root, e.g. asset("public/images/hero.jpg"). */
export const asset = route;

// Customer routes. Pages marked "pending" are not built yet.
export const ROUTES = Object.freeze({
  home: route("index.html"),
  restaurants: route("src/pages/customer/restaurants.html"), // pending
  restaurants: route("src/pages/customer/restaurants.html"), // pending
  menu: route("src/pages/customer/menu.html"),
  about: route("src/pages/customer/about.html"),
  contact: route("src/pages/customer/contact.html"),
  cart: route("src/pages/customer/cart.html"),
  checkout: route("src/pages/customer/checkout.html"), // pending
  profile: route("src/pages/customer/profile.html"), // pending
  orders: route("src/pages/customer/my-orders.html"), // pending
  login: route("src/pages/auth/login.html"),
  register: route("src/pages/auth/register.html"), // pending (Phase 2)
  forgotPassword: route("src/pages/auth/forgot-password.html"), // pending (Phase 2)
  admin: route("src/pages/admin/dashboard.html"),
  kitchen: route("src/pages/kitchen/kitchen.html"),
});

export const LOGO_URL = route("public/logos/logo.png");
