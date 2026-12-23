import { LOGO_URL, ROUTES } from "../../config/app-config.js";
export const NAV = [["overview", "Overview", "dashboard"], ["orders", "Orders", "receipt_long"], ["restaurants", "Restaurants", "storefront"], ["branches", "Branches", "location_on"], ["menu", "Menu Management", "restaurant_menu"], ["categories", "Categories", "category"], ["modifiers", "Modifiers", "tune"], ["tables", "Tables", "table_restaurant"], ["staff", "Staff", "group"], ["payments", "Payments", "payments"], ["inventory", "Inventory", "inventory_2"], ["reports", "Reports", "bar_chart"], ["settings", "Settings", "settings"]];
export const pageHref = (id) => (id === "overview" ? "./dashboard.html" : `./${id}.html`);
export const icon = (n) => `<span class="material-icons" aria-hidden="true">${n}</span>`;

export function renderSidebar(root) {
  root.innerHTML = `<button type="button" class="btn btn-outline sidebar-close">${icon("close")}Close</button>
    <a class="admin-brand" href="./dashboard.html"><img src="${LOGO_URL}" alt="" width="36" height="36"><span><b>Delish</b><small>Admin Portal</small></span></a>
    <nav aria-label="Admin">${NAV.map(([id, label, i]) => `<a href="${pageHref(id)}">${icon(i)}${label}</a>`).join("")}</nav>
    <a class="btn btn-dark" href="${ROUTES.kitchen}">${icon("soup_kitchen")}Open Kitchen Display</a>`;
  const toggle = document.getElementById("menu-btn");
  const setOpen = (open) => { root.classList.toggle("is-open", open); toggle.setAttribute("aria-expanded", String(open)); };
  toggle.addEventListener("click", () => setOpen(true));
  document.querySelector(".sidebar-scrim").addEventListener("click", () => setOpen(false));
  document.addEventListener("keydown", (e) => e.key === "Escape" && setOpen(false));
  root.addEventListener("click", (e) => e.target.closest("nav a, .sidebar-close") && setOpen(false));
}
