import { initLoginPage } from "./login.js";
import { initRegisterPage } from "./register.js";

const authRoutes = new Map([
  ["login.html", { title: "Log in · Delish Restaurant", initialize: initLoginPage }],
  ["register.html", { title: "Create account · Delish Restaurant", initialize: initRegisterPage }],
]);

let navigationId = 0;

function normalizeAuthPath(pathname) {
  const lastSegment = pathname.split("/").pop();
  return lastSegment.endsWith(".html")
    ? lastSegment
    : `${lastSegment}.html`;
}

function routeFor(url) {
  return authRoutes.get(normalizeAuthPath(url.pathname));
}

function isAuthUrl(url) {
  return url.origin === location.origin && Boolean(routeFor(url));
}

async function loadAuthPage(url, { updateHistory = true } = {}) {
  const currentNavigationId = ++navigationId;
  const response = await fetch(url.href, { headers: { Accept: "text/html" } });
  if (!response.ok) throw new Error(`Could not load ${url.pathname} (${response.status}).`);

  const html = await response.text();
  const nextDocument = new DOMParser().parseFromString(html, "text/html");
  const nextShell = nextDocument.querySelector(".auth-shell");
  const nextRoute = routeFor(url);
  if (!nextShell || !nextRoute) throw new Error(`The auth page at ${url.pathname} is incomplete.`);
  if (currentNavigationId !== navigationId) return;

  const replacePage = () => {
    const currentShell = document.querySelector(".auth-shell");
    currentShell.replaceWith(nextShell);
    document.title = nextDocument.title || nextRoute.title;
    if (updateHistory) history.pushState({ authPage: true }, "", `${url.pathname}${url.search}${url.hash}`);
    nextRoute.initialize();
    window.scrollTo(0, 0);

    if (url.hash) {
      const target = document.getElementById(decodeURIComponent(url.hash.slice(1)));
      target?.focus({ preventScroll: true });
      target?.scrollIntoView({ block: "center" });
    }
  };

  const currentShell = document.querySelector(".auth-shell");
  currentShell.classList.remove("auth-shell--entering");
  currentShell.classList.add("auth-shell--leaving");
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  await new Promise((resolve) => window.setTimeout(resolve, reducedMotion ? 0 : 160));
  if (currentNavigationId !== navigationId) return;

  replacePage();
  const enteringShell = document.querySelector(".auth-shell");
  enteringShell.classList.add("auth-shell--entering");
  if (reducedMotion) {
    enteringShell.classList.remove("auth-shell--entering");
  } else {
    enteringShell.addEventListener("animationend", (event) => {
      if (event.target === enteringShell && event.animationName === "auth-shell-enter") {
        enteringShell.classList.remove("auth-shell--entering");
      }
    }, { once: true });
  }
}

function authUrlFromLink(link) {
  const url = new URL(link.href, location.href);
  if (!isAuthUrl(url)) return null;
  const redirect = new URL(location.href).searchParams.get("redirect");
  if (redirect && !url.searchParams.has("redirect")) url.searchParams.set("redirect", redirect);
  return url;
}

document.addEventListener("click", (event) => {
  if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  const link = event.target.closest("a[href]");
  if (!link || link.target || link.hasAttribute("download")) return;

  const url = authUrlFromLink(link);
  if (!url || url.pathname === location.pathname) return;

  event.preventDefault();
  loadAuthPage(url).catch((error) => {
    console.error("Could not switch auth pages without reloading:", error);
    location.assign(url.href);
  });
});

window.addEventListener("popstate", () => {
  const url = new URL(location.href);
  if (!isAuthUrl(url)) {
    location.reload();
    return;
  }
  loadAuthPage(url, { updateHistory: false }).catch((error) => {
    console.error("Could not restore the auth page from browser history:", error);
    location.reload();
  });
});

routeFor(new URL(location.href))?.initialize();
