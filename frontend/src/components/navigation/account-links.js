import { getRoute } from "../../config/app-config.js";

const ACCOUNT_LINKS = [
  ["profile", "person", "My Profile"],
  ["orders", "receipt_long", "My Orders"],
];

export function accountLinksHtml() {
  return ACCOUNT_LINKS.map(([routeName, icon, label]) => {
    const route = getRoute(routeName);
    return route ? `<a href="${route}"><span class="material-icons">${icon}</span>${label}</a>` : "";
  }).join("");
}
