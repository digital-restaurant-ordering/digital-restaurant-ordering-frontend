import { PUBLIC_CONFIG } from "../../public-config.js";

export const LOGO_URL = "/public/logos/logo.png";

export const APP_CONFIG = Object.freeze({
  apiBaseUrl: PUBLIC_CONFIG.apiBaseUrl,
});

export const ROUTES = Object.freeze({
  API_BASE_URL: PUBLIC_CONFIG.apiBaseUrl,
  home: "/index.html",
  menu: "/src/pages/customer/menu.html",
  about: "/src/pages/customer/about.html",
  contact: "/src/pages/customer/contact.html",
  cart: "/src/pages/customer/cart.html",
  checkout: "/src/pages/customer/checkout.html",
  account: "/src/pages/customer/account.html",
  notifications: "/src/pages/customer/notifications.html",
  login: "/src/pages/auth/login.html",
  register: "/src/pages/auth/register.html",
  kitchen: "/src/pages/kitchen/kitchen.html",
  admin: "/src/pages/admin/dashboard.html",

  firebase: PUBLIC_CONFIG.firebase,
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
