import { ROUTES } from "../../config/app-config.js";
import { listRestaurants } from "../../services/restaurant.service.js";
import { listMenu } from "../../services/menu.service.js";
import { listPublicBranches } from "../../services/branch.service.js";
import { restaurantCardHtml, dishCardHtml, skeletonHtml, errorHtml, emptyHtml } from "../../components/customer/cards.js";
import { bindAddToCart } from "../../components/customer/add-to-cart.js";
import { escapeHtml } from "../../utils/validators.js";

export function initialize() {
  const $ = (id) => document.getElementById(id);
  const grid = $("menu-grid");
  const restaurantResults = $("restaurant-results");
  const chipsRoot = $("chips");
  const restaurantSelect = $("restaurant-select");
  const branchSelect = $("branch-select");
  const params = new URLSearchParams(location.search);
  let active = true;
  let restaurants = [];
  let branchesByRestaurant = new Map();
  let dishes = [];
  let restaurantId = params.get("restaurant_id") || "";
  let branchId = params.get("branch_id") || "";
  let categoryId = params.get("category_id") || "";
  let query = params.get("q") || "";
  let requestId = 0;
  let categoryNames = [];
  let catalogFailureCount = 0;

  $("view-cart").href = ROUTES.cart;
  $("checkout-link").href = ROUTES.cart;
  $("menu-q").value = query;

  function syncUrl({ replace = false } = {}) {
    const url = new URL(location.href);
    for (const [key, value] of [["restaurant_id", restaurantId], ["branch_id", branchId], ["category_id", categoryId], ["q", query.trim()]]) {
      if (value) url.searchParams.set(key, value); else url.searchParams.delete(key);
    }
    const target = `${url.pathname}${url.search}${url.hash}`;
    if (target !== `${location.pathname}${location.search}${location.hash}`) {
      history[replace ? "replaceState" : "pushState"]({ ...history.state, customerRoute: true }, "", target);
    }
  }

  function renderSelectors() {
    restaurantSelect.innerHTML = `<option value="">All restaurants</option>${restaurants.map((r) => `<option value="${escapeHtml(r.id)}">${escapeHtml(r.name)}</option>`).join("")}`;
    restaurantSelect.disabled = !restaurants.length;
    restaurantSelect.value = restaurantId;
    const branches = branchesByRestaurant.get(restaurantId) || [];
    branchSelect.innerHTML = `<option value="">All branches / price later</option>${branches.map((b) => `<option value="${escapeHtml(b.id)}">${escapeHtml(b.name)}</option>`).join("")}`;
    branchSelect.disabled = !restaurantId || !branches.length;
    branchSelect.value = branchId;
  }

  function renderCategories() {
    const names = [...new Set(dishes.map((dish) => dish.categoryName).filter(Boolean))].sort((a,b) => a.localeCompare(b));
    categoryNames = names;
    const choices = ["", ...names];
    chipsRoot.innerHTML = choices.map((name) => `<button class="chip${categoryId === name ? " is-active" : ""}" type="button" data-cat="${escapeHtml(name)}" aria-pressed="${categoryId === name}">${escapeHtml(name || "All")}</button>`).join("");
  }

  function renderSearchResults(q) {
    if (!restaurantResults) return;
    if (!q) { restaurantResults.hidden = true; restaurantResults.innerHTML = ""; return; }
    const matches = restaurants.filter((restaurant) => {
      const branches = branchesByRestaurant.get(restaurant.id) || [];
      return restaurant.name.toLowerCase().includes(q) || branches.some((branch) => branch.name.toLowerCase().includes(q));
    });
    restaurantResults.hidden = !matches.length;
    restaurantResults.innerHTML = matches.map((restaurant) => {
      const branches = branchesByRestaurant.get(restaurant.id) || [];
      const matchingBranches = branches.filter((branch) => branch.name.toLowerCase().includes(q));
      const branchLinks = matchingBranches.map((branch) => {
        const params = new URLSearchParams({ restaurant_id: restaurant.id, branch_id: branch.id, q: query.trim() });
        return `<a class="btn btn-outline btn-sm" href="${ROUTES.menu}?${params}">View ${escapeHtml(branch.name)} menu</a>`;
      }).join("");
      return `<article class="card restaurant-search-result">
        <div class="card-body"><h3>${escapeHtml(restaurant.name)}</h3>
          ${restaurant.description ? `<p class="text-muted text-sm">${escapeHtml(restaurant.description)}</p>` : ""}
          <div class="row" style="gap:8px;flex-wrap:wrap">
            <a class="btn btn-primary btn-sm" href="${ROUTES.menu}?restaurant_id=${encodeURIComponent(restaurant.id)}">View restaurant menu</a>
            ${branchLinks}
          </div>
        </div>
      </article>`;
    }).join("");
  }

  function renderGrid() {
    if (!active) return;
    const q = query.trim().toLowerCase();
    renderSearchResults(q);
    const selectedRestaurant = restaurants.find((r) => r.id === restaurantId);
    const filtered = dishes.filter((dish) => {
      const matchesCategory = !categoryId || dish.categoryName === categoryId || dish.categoryId === categoryId;
      const haystack = [dish.name, dish.description, dish.categoryName, dish.restaurantName, ...(dish.branchNames || [])].join(" ").toLowerCase();
      return (!restaurantId || dish.restaurantId === restaurantId)
        && matchesCategory && (!q || haystack.includes(q));
    });
    grid.innerHTML = filtered.length
      ? filtered.map((dish) => dishCardHtml(dish, "USD", { allowBranchlessAdd: true })).join("")
      : catalogFailureCount > 0 && catalogFailureCount === restaurants.length
        ? errorHtml("Food catalogs are temporarily unavailable. Please try again later.")
        : emptyHtml("No matching dishes", selectedRestaurant
          ? "Try another keyword or category, or choose a different branch."
          : "Try another food, restaurant, branch, or category search.");
  }

  function setStatus(message) {
    const line = $("branch-line");
    if (!line) return;
    line.textContent = message;
  }

  async function loadCatalog() {
    const id = ++requestId;
    grid.innerHTML = skeletonHtml(6, "dish");
    setStatus("Browse dishes from all partner restaurants. Prices and availability are confirmed after branch selection.");
    const result = await listRestaurants();
    if (!active || id !== requestId) return;
    if (!result.ok) {
      grid.innerHTML = errorHtml(result.error?.message || "We couldn't load restaurants.");
      return;
    }
    restaurants = result.data;
    if (!restaurants.length) {
      renderSelectors();
      grid.innerHTML = emptyHtml("No restaurants available", "Check back soon for partner kitchens.");
      return;
    }
    const [menus, branchResults] = await Promise.all([
      Promise.all(restaurants.map(async (restaurant) => {
        const menu = await listMenu({ restaurantId: restaurant.id });
        if (!menu.ok) return { ok: false, dishes: [] };
        return { ok: true, dishes: menu.data.map((dish) => ({
          ...dish, restaurantId: restaurant.id, restaurantName: restaurant.name,
          branchId: null, price: null, currency: null, available: false,
        })) };
      })),
      Promise.all(restaurants.map((restaurant) => listPublicBranches(restaurant.id))),
    ]);
    if (!active || id !== requestId) return;
    restaurants.forEach((restaurant, index) => {
      branchesByRestaurant.set(restaurant.id, branchResults[index]?.ok ? branchResults[index].data : []);
    });
    catalogFailureCount = menus.filter((result) => !result.ok).length;
    dishes = menus.flatMap((result) => result.dishes).filter((dish) => dish.id && dish.name);
    dishes = dishes.map((dish) => ({
      ...dish,
      branchNames: (branchesByRestaurant.get(dish.restaurantId) || []).map((branch) => branch.name),
    }));
    if (restaurantId && !restaurants.some((restaurant) => restaurant.id === restaurantId)) {
      restaurantId = ""; branchId = ""; syncUrl({ replace: true });
    }
    renderSelectors();
    if (restaurantId) {
      const branches = branchesByRestaurant.get(restaurantId) || [];
      if (branchId && !branches.some((branch) => branch.id === branchId)) {
        branchId = ""; syncUrl({ replace: true });
      }
      await loadSelectedBranchMenu(id);
    }
    renderCategories();
    renderGrid();
  }

  async function loadSelectedBranchMenu(parentRequestId = requestId) {
    if (!restaurantId) return;
    const selectedRestaurant = restaurants.find((restaurant) => restaurant.id === restaurantId);
    if (!selectedRestaurant) return;
    const currentId = ++requestId;
    grid.innerHTML = skeletonHtml(6, "dish");
    const result = await listMenu({ restaurantId, ...(branchId ? { branchId } : {}) });
    if (!active || currentId !== requestId) return;
    if (!result.ok) {
      grid.innerHTML = errorHtml(result.error?.message || "We couldn't load this menu.");
      return;
    }
    dishes = result.data.map((dish) => ({
      ...dish, restaurantId, restaurantName: selectedRestaurant.name,
      branchNames: (branchesByRestaurant.get(restaurantId) || []).map((branch) => branch.name),
    }));
    catalogFailureCount = 0;
    setStatus(branchId
      ? `${selectedRestaurant.name} · Prices and availability are confirmed for the selected branch.`
      : `${selectedRestaurant.name} · Browse dishes now; choose a branch in your cart to confirm prices and availability.`);
    renderCategories();
    renderGrid();
  }

  restaurantSelect.addEventListener("change", async () => {
    restaurantId = restaurantSelect.value;
    branchId = "";
    categoryId = "";
    syncUrl();
    renderSelectors();
    if (restaurantId) await loadSelectedBranchMenu();
    else await loadCatalog();
  });

  branchSelect.addEventListener("change", async () => {
    branchId = branchSelect.value;
    syncUrl();
    if (restaurantId) await loadSelectedBranchMenu();
  });

  chipsRoot.addEventListener("click", (event) => {
    const button = event.target.closest("[data-cat]");
    if (!button) return;
    categoryId = button.dataset.cat || "";
    syncUrl();
    renderCategories();
    renderGrid();
  });

  $("menu-q").addEventListener("input", (event) => {
    query = event.target.value;
    syncUrl({ replace: true });
    renderGrid();
  });

  bindAddToCart(grid, (id) => dishes.find((dish) => dish.id === id) || null);
  loadCatalog();

  return () => { active = false; requestId += 1; };
}
