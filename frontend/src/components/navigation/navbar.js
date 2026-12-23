import { ROUTES } from "../../config/app-config.js";
import { authState } from "../../state/auth.state.js";
import { cartState, getCartCount } from "../../state/cart.state.js";
import { logout } from "../../services/auth.service.js";
import { escapeHtml } from "../../utils/validators.js";
import { brandHtml } from "../common/brand.js";
import { showToast } from "../common/toast.js";

const LINKS = [
  { label: "Home", href: ROUTES.home },
  { label: "Menu", href: ROUTES.menu },
  { label: "About Us", href: ROUTES.about },
  { label: "Contact", href: ROUTES.contact },
];
const HOME_PAGE_ALIAS = new URL("../../pages/customer/home.html", import.meta.url).pathname;
let navbarRoot = null;

function normalizedPath(path) {
  const resolved = path.endsWith("/") ? `${path}index.html` : path;
  return resolved === HOME_PAGE_ALIAS ? ROUTES.home : resolved;
}

export function updateNavbarRoute(path = location.pathname) {
  if (!navbarRoot) return;
  const currentPath = normalizedPath(path);
  navbarRoot.querySelector(".navbar")?.classList.remove("is-open");
  navbarRoot.querySelector("#nav-toggle")?.setAttribute("aria-expanded", "false");

  navbarRoot.querySelectorAll(".nav-link").forEach((link) => {
    const active = new URL(link.href, location.href).pathname === currentPath;
    link.classList.toggle("is-active", active);
    if (active) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  });

  const cartLink = navbarRoot.querySelector(".cart-btn");
  if (cartLink) {
    const active = currentPath === ROUTES.cart;
    cartLink.classList.toggle("is-active", active);
    if (active) cartLink.setAttribute("aria-current", "page");
    else cartLink.removeAttribute("aria-current");
  }
}

const initialsOf = (user) => {
  const source = (user.displayName || user.email || "?").trim();
  const parts = source.split(/[\s@.]+/).filter(Boolean);
  return ((parts[0]?.[0] || "?") + (parts[1]?.[0] || "")).toUpperCase();
};

function actionsHtml({ firebaseUser, ready }, path) {
  const count = getCartCount();
  const isCartPage = path === ROUTES.cart;
  const cart = `
    <a class="cart-btn${isCartPage ? " is-active" : ""}" href="${ROUTES.cart}" aria-label="Shopping Cart, ${count} items"${isCartPage ? ' aria-current="page"' : ""}>
      <span class="material-icons">shopping_cart</span>
      ${count > 0 ? `<span class="cart-badge">${count}</span>` : ""}
    </a>`;

  if (!ready) return cart; // avoid flashing Login/Sign Up before Firebase reports state
  if (!firebaseUser) {
    return `${cart}
      <a class="btn btn-outline" href="${ROUTES.login}">Login</a>
      <a class="btn btn-primary" href="${ROUTES.register}">Sign Up</a>`;
  }
  return `${cart}
    <div class="menu-wrap">
      <button class="avatar-btn" id="account-btn" aria-haspopup="true" aria-expanded="false" aria-label="Account menu">
        <span class="avatar">${escapeHtml(initialsOf(firebaseUser))}</span>
        <span class="material-icons">expand_more</span>
      </button>
      <div class="dropdown" id="account-menu" hidden>
        <a href="${ROUTES.profile}"><span class="material-icons">person</span>My Profile</a>
        <a href="${ROUTES.orders}"><span class="material-icons">receipt_long</span>My Orders</a>
        <button type="button" id="logout-btn"><span class="material-icons">logout</span>Sign Out</button>
      </div>
    </div>`;
}

export function renderNavbar(root) {
  navbarRoot = root;
  let closeAccountMenu = () => {};

  const render = () => {
    const path = normalizedPath(location.pathname);
    root.innerHTML = `
    <header class="navbar">
      <div class="container navbar-inner">
        ${brandHtml(ROUTES.home, "Delish")}
        <nav class="nav-links" id="nav-links" aria-label="Main">
          ${LINKS.map((l) => `<a class="nav-link${path === l.href ? " is-active" : ""}" href="${l.href}"${path === l.href ? ' aria-current="page"' : ""}>${l.label}</a>`).join("")}
        </nav>
        <div class="nav-actions">${actionsHtml(authState.get(), path)}</div>
        <button class="nav-toggle" id="nav-toggle" aria-label="Toggle menu" aria-expanded="false"><span class="material-icons">menu</span></button>
      </div>
    </header>`;
    bind();
    updateNavbarRoute(path);
  };

  const bind = () => {
    closeAccountMenu = () => {};
    const header = root.querySelector(".navbar");
    const toggle = root.querySelector("#nav-toggle");
    toggle.addEventListener("click", () => {
      const open = header.classList.toggle("is-open");
      toggle.setAttribute("aria-expanded", String(open));
    });

    const btn = root.querySelector("#account-btn");
    const menu = root.querySelector("#account-menu");
    if (btn) {
      let closeTimer;
      const setAccountMenuOpen = (open) => {
        window.clearTimeout(closeTimer);
        btn.setAttribute("aria-expanded", String(open));

        if (open) {
          menu.hidden = false;
          menu.inert = false;
          menu.classList.remove("is-closing");
          return;
        }

        if (menu.hidden) return;
        if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
          menu.hidden = true;
          menu.inert = false;
          menu.classList.remove("is-closing");
          return;
        }

        menu.inert = true;
        menu.classList.add("is-closing");
        closeTimer = window.setTimeout(() => {
          if (!menu.classList.contains("is-closing")) return;
          menu.hidden = true;
          menu.inert = false;
          menu.classList.remove("is-closing");
        }, 300);
      };

      closeAccountMenu = () => setAccountMenuOpen(false);
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        setAccountMenuOpen(btn.getAttribute("aria-expanded") !== "true");
      });
      root.querySelector("#logout-btn").addEventListener("click", async () => {
        await logout();
        showToast("You're signed out.");
        location.href = ROUTES.home;
      });
    }
  };

  document.addEventListener("click", () => {
    const menu = navbarRoot.querySelector("#account-menu");
    if (menu) closeAccountMenu();
  });

  authState.subscribe(render);
  cartState.subscribe(render);
  render();
}
