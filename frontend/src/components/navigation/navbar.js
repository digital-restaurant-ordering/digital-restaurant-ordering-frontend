import { ROUTES } from "../../config/app-config.js";
import { authState, isCurrentFirebaseUser } from "../../state/auth.state.js";
import { cartState, getCartCount } from "../../state/cart.state.js";
import { userService } from "../../services/user.service.js";
import { getCustomerRole, getCustomerUser } from "../../state/identity-context.js";
import { escapeHtml } from "../../utils/validators.js";
import { mountUserAvatarImage } from "../common/user-avatar.js";
import { brandHtml } from "../common/brand.js";
import { showToast } from "../common/toast.js";

const LINKS = [
  { label: "Home", href: ROUTES.home },
  { label: "Menu", href: ROUTES.menu },
  { label: "About Us", href: ROUTES.about },
  { label: "Contact", href: ROUTES.contact },
  { label: "Notifications", href: ROUTES.notifications },
];
const HOME_PAGE_ALIAS = new URL("../../pages/customer/home.html", import.meta.url).pathname;
let navbarRoot = null;
let closeAccountMenu = () => {};
let identityRequestUid = null;

function normalizedPath(path) {
  const resolved = path.endsWith("/") ? `${path}index.html` : path;
  return resolved === HOME_PAGE_ALIAS ? ROUTES.home : resolved;
}

export function updateNavbarRoute(path = location.pathname) {
  if (!navbarRoot) return;
  const currentPath = normalizedPath(path);
  navbarRoot.querySelector(".navbar")?.classList.remove("is-open");
  navbarRoot.querySelector("#nav-toggle")?.setAttribute("aria-expanded", "false");
  closeAccountMenu();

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
  const accountLink = navbarRoot.querySelector(".account-link");
  if (accountLink) {
    const active = currentPath === ROUTES.account;
    if (active) accountLink.setAttribute("aria-current", "page");
    else accountLink.removeAttribute("aria-current");
  }
}

async function loadCustomerIdentity(uid) {
  authState.set({ profileStatus: "loading", membershipsStatus: "loading" });
  try {
    const [profileResult, membershipResult] = await Promise.all([
      userService.getMe(),
      userService.getMemberships(),
    ]);
    if (!isCurrentFirebaseUser(uid)) return;

    const profile = profileResult?.ok && profileResult.data?.user
      && typeof profileResult.data.user === "object"
      ? profileResult.data.user
      : null;
    const memberships = membershipResult?.ok && Array.isArray(membershipResult.data?.memberships)
      ? membershipResult.data.memberships
      : null;
    if (!profile) console.error("Could not load the customer profile.", profileResult?.error);
    if (!memberships) console.error("Could not load customer memberships.", membershipResult?.error);
    authState.set({
      profile,
      memberships: memberships || [],
      profileStatus: profile ? "success" : "error",
      membershipsStatus: memberships ? "success" : "error",
    });
  } catch (error) {
    if (!isCurrentFirebaseUser(uid)) return;
    console.error("Could not load customer identity.", error);
    authState.set({
      profile: null,
      memberships: [],
      profileStatus: "error",
      membershipsStatus: "error",
    });
  }
}

function actionsHtml(state, path) {
  const { firebaseUser, ready } = state;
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
  const user = getCustomerUser(state);
  const role = getCustomerRole(state);
  const identityFailed = state.profileStatus === "error" || state.membershipsStatus === "error";
  const roleHtml = identityFailed
    ? ""
    : role
      ? `<span class="account-role-badge">${escapeHtml(role)}</span>`
      : '<span class="account-role-skeleton" aria-hidden="true"></span>';
  return `${cart}
    <div class="menu-wrap">
      <button class="avatar-btn" id="account-btn" aria-haspopup="true" aria-expanded="false" aria-label="Account menu for ${escapeHtml(user.displayName)}">
        <span class="avatar"><span class="avatar-initials">${escapeHtml(user.initials)}</span></span>
        <span class="material-icons">expand_more</span>
      </button>
      <div class="dropdown account-dropdown" id="account-menu" aria-labelledby="account-btn" hidden>
        <div class="account-dropdown-summary">
          <span class="avatar"><span class="avatar-initials">${escapeHtml(user.initials)}</span></span>
          <div class="account-dropdown-details">
            <span class="account-name" title="${escapeHtml(user.displayName)}">${escapeHtml(user.displayName)}</span>
            <span class="account-email" title="${escapeHtml(user.email)}">${escapeHtml(user.email)}</span>
            ${roleHtml}
          </div>
        </div>
        <div class="account-dropdown-divider" role="separator"></div>
        <a class="account-link" href="${ROUTES.account}"${path === ROUTES.account ? ' aria-current="page"' : ""}>
          <span class="material-icons">person</span>My Account
        </a>
      </div>
    </div>`;
}

export function renderNavbar(root) {
  navbarRoot = root;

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
    const user = getCustomerUser(authState.get());
    root.querySelectorAll(".avatar").forEach((avatar) => {
      mountUserAvatarImage(avatar, user.avatarUrl, user.displayName);
    });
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
      const setAccountMenuOpen = (open, returnFocus = false) => {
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
          if (returnFocus) btn.focus();
          return;
        }

        menu.inert = true;
        menu.classList.add("is-closing");
        closeTimer = window.setTimeout(() => {
          if (!menu.classList.contains("is-closing")) return;
          menu.hidden = true;
          menu.inert = false;
          menu.classList.remove("is-closing");
          if (returnFocus) btn.focus();
        }, 300);
      };

      closeAccountMenu = (returnFocus = false) => setAccountMenuOpen(false, returnFocus);
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        setAccountMenuOpen(btn.getAttribute("aria-expanded") !== "true");
      });
    }
  };

  document.addEventListener("click", (event) => {
    const menuWrap = navbarRoot?.querySelector(".menu-wrap");
    if (menuWrap && !menuWrap.contains(event.target)) closeAccountMenu();
  });
  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    const menu = navbarRoot?.querySelector("#account-menu");
    if (!menu || menu.hidden) return;
    closeAccountMenu(true);
  });

  const handleAuthState = (state) => {
    render();
    const uid = state.ready ? state.firebaseUser?.uid || null : null;
    if (uid === identityRequestUid) return;
    identityRequestUid = uid;
    if (uid) void loadCustomerIdentity(uid);
  };
  authState.subscribe(handleAuthState);
  cartState.subscribe(render);
  handleAuthState(authState.get());
}
