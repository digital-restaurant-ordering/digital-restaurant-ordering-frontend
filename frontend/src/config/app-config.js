import { PUBLIC_CONFIG } from "../../public-config.js";

export const LOGO_URL = "/public/logos/logo.png";

export const APP_CONFIG = Object.freeze({
  apiBaseUrl: PUBLIC_CONFIG.apiBaseUrl,
});

export const ROUTES = Object.freeze({
  API_BASE_URL: "http://localhost:5000/api/v1",
  home: "/index.html",
  menu: "/src/pages/customer/menu.html",
  about: "/src/pages/customer/about.html",
  contact: "/src/pages/customer/contact.html",
  cart: "/src/pages/customer/cart.html",
  checkout: "/src/pages/customer/checkout.html",
  login: "/src/pages/auth/login.html",
  register: "/src/pages/auth/register.html",
  kitchen: "/src/pages/kitchen/kitchen.html",
  admin: "/src/pages/admin/dashboard.html",

  firebase: Object.freeze({
    apiKey: "AIzaSyB6F3Wd9hUcn9xfeC8h3bogMn2cg42vWN0",
    authDomain: "restaurant-digital-order.firebaseapp.com",
    projectId: "restaurant-digital-order",
    storageBucket: "restaurant-digital-order.firebasestorage.app",
    messagingSenderId: "669143200804",
    appId: "1:669143200804:web:c29f64e66666fc71fe94b1",
  }),
});

/** Return a defined local page route, or null when that page is unavailable. */
export function getRoute(name) {
  const path = ROUTES[name];
  return typeof path === "string" && path.startsWith("/") && !path.startsWith("//")
    ? path
    : null;
}

/** Resolve an image reference against the frontend's static serving root. */
export function asset(value) {
  if (typeof value !== "string") return "";
  const path = value.trim();
  if (!path) return "";
  if (/^data:/i.test(path)) return path;

  try {
    const url = new URL(path);
    if (url.protocol === "http:" || url.protocol === "https:") return path;
  } catch {
    // Local paths are resolved below.
  }

  const normalized = path.replace(/\\/g, "/").replace(/^(?:\.\/)+/, "");
  const rootRelative = normalized.replace(/^\/?frontend\//i, "/");
  if (/^\/?(?:public\/)?images\//i.test(rootRelative)) {
    return `/public/images/${rootRelative.replace(/^\/?(?:public\/)?images\//i, "")}`;
  }
  return rootRelative.startsWith("/") ? rootRelative : `/${rootRelative}`;
}
