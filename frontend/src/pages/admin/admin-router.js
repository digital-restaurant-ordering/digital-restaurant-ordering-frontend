import { NAV } from "../../components/admin/sidebar.js";

const VIEW_BY_SEGMENT = new Map([
  ["dashboard", "overview"],
  ["dashboard.html", "overview"],
  ...NAV.flatMap(([id]) => {
    const file = id === "overview" ? "dashboard.html" : `${id}.html`;
    return [[id, id], [file, id]];
  }),
]);

const TITLE_BY_VIEW = new Map(NAV.map(([id, label]) => [id, `${label} · Delish`]));

export function resolveAdminView(pathname = "") {
  const clean = String(pathname).split("?")[0].split("#")[0];
  const parts = clean.replace(/\/+$/, "").split("/");
  if (parts.length < 2 || parts.at(-2) !== "admin") return null;
  const segment = parts.pop() || "";
  return VIEW_BY_SEGMENT.get(segment) ?? null;
}

export function getAdminPageTitle(viewId) {
  return TITLE_BY_VIEW.get(viewId) ?? "Admin Dashboard · Delish";
}

export function shouldInterceptAdminLink(link, currentHref) {
  if (!link || link.target || link.hasAttribute("download")) return null;
  let url;
  try {
    url = new URL(link.href, currentHref);
  } catch {
    return null;
  }
  const current = new URL(currentHref);
  if (url.origin !== current.origin) return null;
  const viewId = resolveAdminView(url.pathname);
  if (!viewId) return null;
  if (url.pathname === current.pathname && url.search === current.search && url.hash !== current.hash) {
    return null;
  }
  return { url, viewId };
}

export function bindAdminNavigation({ onNavigate }) {
  const handleClick = (event) => {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const link = event.target.closest("a[href]");
    const match = shouldInterceptAdminLink(link, location.href);
    if (!match) return;
    if (match.url.href === location.href) {
      event.preventDefault();
      return;
    }
    event.preventDefault();
    history.pushState({ adminView: match.viewId }, "", `${match.url.pathname}${match.url.search}${match.url.hash}`);
    onNavigate(match.viewId);
  };

  const handlePopState = () => {
    const viewId = resolveAdminView(location.pathname);
    if (!viewId) {
      location.reload();
      return;
    }
    onNavigate(viewId);
  };

  document.addEventListener("click", handleClick);
  window.addEventListener("popstate", handlePopState);
  return () => {
    document.removeEventListener("click", handleClick);
    window.removeEventListener("popstate", handlePopState);
  };
}
