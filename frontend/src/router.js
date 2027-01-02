import { ROUTES } from "./config/app-config.js";
import { updateNavbarRoute } from "./components/navigation/navbar.js";

const HOME_PAGE_ALIAS = new URL("./pages/customer/home.html", import.meta.url).pathname;
const homePage = {
  navPath: ROUTES.home,
  load: () => import("./pages/customer/home.js"),
};
const routes = new Map([
  [ROUTES.home, homePage],
  [HOME_PAGE_ALIAS, homePage],
  [ROUTES.about, { navPath: ROUTES.about, load: () => import("./pages/customer/about.js") }],
  [ROUTES.menu, { navPath: ROUTES.menu, load: () => import("./pages/customer/menu.js") }],
  [ROUTES.contact, { navPath: ROUTES.contact, load: () => import("./pages/customer/contact.js") }],
  [ROUTES.cart, { navPath: ROUTES.cart, load: () => import("./pages/customer/cart.js") }],
  [ROUTES.checkout, { navPath: ROUTES.cart, load: () => import("./pages/customer/checkout.js") }],
  [ROUTES.account, { navPath: ROUTES.account, load: () => import("./pages/customer/account.js") }],
  [ROUTES.notifications, { navPath: ROUTES.notifications, load: () => import("./pages/customer/notifications.js") }],
]);

let pageCleanup = null;
let navigationId = 0;
let started = false;

function routeFor(pathname) {
  const normalized = pathname.endsWith("/")
    ? `${pathname}index.html`
    : pathname;

  const page = routes.get(normalized);

  if (page) return page;

  // Support extensionless customer routes.
  return routes.get(`${normalized}.html`) || null;
}

function setScrollPosition(top) {
  const root = document.documentElement;
  const behavior = root.style.scrollBehavior;
  root.style.scrollBehavior = "auto";
  window.scrollTo(0, top);
  root.style.scrollBehavior = behavior;
}

function animateCustomerMain(main) {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return null;
  main.classList.add("customer-main-entering");
  main.addEventListener("animationend", (event) => {
    if (event.target === main && event.animationName === "customer-main-enter") {
      main.classList.remove("customer-main-entering");
    }
  }, { once: true });

  if (!("IntersectionObserver" in window)) return null;
  const sections = [...main.querySelectorAll(":scope > .container > *, :scope > .band")];
  if (!sections.length) return null;
  const observer = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      entry.target.classList.add("is-visible");
      observer.unobserve(entry.target);
    });
  }, { threshold: 0.01, rootMargin: "0px 0px -5% 0px" });
  sections.forEach((section) => {
    section.classList.add("customer-scroll-reveal");
    observer.observe(section);
  });
  return () => {
    observer.disconnect();
    sections.forEach((section) => section.classList.remove("customer-scroll-reveal", "is-visible"));
  };
}

function updatePage(url, main, title, page, module, scrollY) {
  const currentMain = document.querySelector(".customer-site main");
  if (!currentMain) throw new Error("The current customer page has no main element.");

  pageCleanup?.();
  pageCleanup = null;
  currentMain.replaceWith(main);
  document.title = title;
  const moduleCleanup = module.initialize() || null;
  updateNavbarRoute(page.navPath);

  if (url.hash) {
    let id = url.hash.slice(1);
    try { id = decodeURIComponent(id); } catch { /* Keep the literal hash when malformed. */ }
    document.getElementById(id)?.scrollIntoView();
  } else {
    setScrollPosition(scrollY);
  }

  const animationCleanup = animateCustomerMain(main);
  pageCleanup = () => {
    moduleCleanup?.();
    animationCleanup?.();
  };
}

async function loadRoute(url, { historyMode = "push", scrollY = 0 } = {}) {
  const page = routeFor(url.pathname);
  if (!page) return false;

  const currentNavigationId = ++navigationId;
  const [response, module] = await Promise.all([
    fetch(url.href, { headers: { Accept: "text/html" } }),
    page.load(),
  ]);
  if (!response.ok) throw new Error(`Could not load ${url.pathname} (${response.status}).`);

  const nextDocument = new DOMParser().parseFromString(await response.text(), "text/html");
  const nextMain = nextDocument.querySelector(".customer-site main");
  if (!nextMain) throw new Error(`The customer page at ${url.pathname} has no main element.`);
  if (currentNavigationId !== navigationId) return true;

  if (historyMode === "push") {
    history.replaceState({ ...history.state, scrollY: window.scrollY }, "", location.href);
    history.pushState({ customerRoute: true, scrollY: 0 }, "", `${url.pathname}${url.search}${url.hash}`);
  }

  updatePage(url, nextMain, nextDocument.title, page, module, scrollY);
  return true;
}

function customerUrl(link) {
  const url = new URL(link.href, location.href);
  return url.origin === location.origin && routeFor(url.pathname) ? url : null;
}

function navigateTo(url) {
  if (url.href === location.href) return Promise.resolve();
  return loadRoute(url).catch((error) => {
    console.error("Customer page navigation failed; loading the requested page directly.", error);
    location.assign(url.href);
  });
}

function handleClick(event) {
  if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  const link = event.target.closest("a[href]");
  if (!link || link.target || link.hasAttribute("download")) return;

  const url = customerUrl(link);
  if (!url || (url.pathname === location.pathname && url.search === location.search && url.hash !== location.hash)) return;

  event.preventDefault();
  navigateTo(url);
}

function handlePopState(event) {
  const url = new URL(location.href);
  if (!routeFor(url.pathname)) {
    location.reload();
    return;
  }
  loadRoute(url, { historyMode: "none", scrollY: event.state?.scrollY || 0 }).catch((error) => {
    console.error("Could not restore the customer page from browser history.", error);
    location.reload();
  });
}

export function navigateCustomer(target) {
  const url = new URL(target, location.href);
  if (url.origin !== location.origin || !routeFor(url.pathname)) {
    location.assign(url.href);
    return Promise.resolve();
  }
  return navigateTo(url);
}

export async function startCustomerRouter() {
  if (started) return;
  started = true;
  if ("scrollRestoration" in history) history.scrollRestoration = "manual";
  document.addEventListener("click", handleClick);
  window.addEventListener("popstate", handlePopState);

  const page = routeFor(location.pathname);
  if (!page) return;
  const initialPath = location.pathname;
  const initialNavigationId = navigationId;
  const module = await page.load();
  if (initialPath !== location.pathname || initialNavigationId !== navigationId) return;
  const moduleCleanup = module.initialize() || null;
  updateNavbarRoute(page.navPath);
  const main = document.querySelector(".customer-site main");
  const animationCleanup = main ? animateCustomerMain(main) : null;
  pageCleanup = () => {
    moduleCleanup?.();
    animationCleanup?.();
  };
}
