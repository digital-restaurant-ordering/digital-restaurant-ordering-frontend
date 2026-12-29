import { ROUTES } from "../../config/app-config.js";
import { listRestaurants } from "../../services/restaurant.service.js";
import { listCategories } from "../../services/category.service.js";
import { listMenu } from "../../services/menu.service.js";
import { listPublicBranches } from "../../services/branch.service.js";
import { dishCardHtml, skeletonHtml, errorHtml, emptyHtml } from "../../components/customer/cards.js";
import { bindAddToCart } from "../../components/customer/add-to-cart.js";
import { escapeHtml } from "../../utils/validators.js";
import { buildMenuUrl, createMenuBranchController } from "./menu-branch-controller.js";

export function initialize() {
  const $ = (id) => document.getElementById(id);
  const grid = $("menu-grid");
  const chipsRoot = $("chips");
  const restaurantSelect = $("restaurant-select");
  const branchSelect = $("branch-select");
  const params = new URLSearchParams(location.search);

  let active = true;
  let restaurants = [];
  let restaurantId = params.get("restaurant_id") || "";
  let branchId = params.get("branch_id") || "";
  let categoryId = params.get("category_id") || "";
  let query = params.get("q") || "";
  let restaurantName = "";
  let categories = [];
  let dishes = [];
  let bootstrapController = null;
  let cardObserver = null;
  let branchChangeId = 0;
  let restaurantChangeId = 0;

  const branchCatalog = createMenuBranchController({
    fetchBranches: listPublicBranches,
    fetchMenu: listMenu,
    onStateChange: (state) => {
      branchId = state.branchId || "";
      dishes = state.dishes;
      renderBranchSelect(state);
      updateBranchLine();
      if (state.menuStatus === "loading") grid.innerHTML = skeletonHtml(6, "dish");
      else if (state.menuStatus === "error") grid.innerHTML = errorHtml(state.menuError);
      else if (state.menuStatus === "ready") renderGrid();
    },
  });

  $("view-cart").href = ROUTES.cart;
  $("checkout-link").href = ROUTES.cart;
  $("menu-q").value = query;

  function updateBranchLine() {
    const line = $("branch-line");
    if (!line) return;
    if (!restaurantName) {
      line.textContent = "Browse handcrafted dishes prepared to order.";
      return;
    }
    line.textContent = branchId
      ? `${restaurantName} · Browse handcrafted dishes prepared to order.`
      : `${restaurantName} · Select a branch for branch-specific pricing and availability.`;
  }

  function renderRestaurantSelect(status = "ready") {
    if (!restaurantSelect) return;
    if (status === "loading") {
      restaurantSelect.innerHTML = '<option value="">Loading restaurants…</option>';
      restaurantSelect.disabled = true;
      return;
    }
    if (status === "error") {
      restaurantSelect.innerHTML = '<option value="">Restaurants unavailable</option>';
      restaurantSelect.disabled = true;
      return;
    }
    if (!restaurants.length) {
      restaurantSelect.innerHTML = '<option value="">No active restaurants</option>';
      restaurantSelect.disabled = true;
      return;
    }
    restaurantSelect.innerHTML = `<option value="">Select a restaurant</option>${restaurants.map((r) =>
      `<option value="${escapeHtml(r.id)}">${escapeHtml(r.name)}</option>`).join("")}`;
    restaurantSelect.disabled = false;
    restaurantSelect.value = restaurantId || "";
  }

  function renderBranchSelect(state = branchCatalog.getState()) {
    if (!branchSelect) return;
    let options;
    if (!restaurantId) {
      options = '<option value="">Select a restaurant first</option>';
      branchSelect.disabled = true;
    } else if (state.branchesStatus === "loading" || state.branchesStatus === "idle") {
      options = '<option value="">Loading branches…</option>';
      branchSelect.disabled = true;
    } else if (state.branchesStatus === "error") {
      options = '<option value="">Branches unavailable</option>';
      branchSelect.disabled = true;
    } else if (!state.branches.length) {
      options = '<option value="">No active branches</option>';
      branchSelect.disabled = true;
    } else {
      options = `<option value="">Select a branch</option>${state.branches.map((branch) =>
        `<option value="${escapeHtml(branch.id)}">${escapeHtml(branch.name)}</option>`).join("")}`;
      branchSelect.disabled = false;
    }
    branchSelect.innerHTML = options;
    branchSelect.value = restaurantId ? (state.branchId || "") : "";
  }

  function syncMenuUrl({ replace = false } = {}) {
    const target = buildMenuUrl(location.href, { restaurantId, branchId, categoryId, query });
    if (target === `${location.pathname}${location.search}${location.hash}`) return;
    history[replace ? "replaceState" : "pushState"]({ ...history.state, customerRoute: true }, "", target);
  }

  function renderChips() {
    const allChip = `<button class="chip${categoryId === "" ? " is-active" : ""}" type="button" data-cat="" aria-pressed="${categoryId === ""}">All</button>`;
    const categoryChips = categories.map((cat) => {
      const selected = cat.id === categoryId;
      return `<button class="chip${selected ? " is-active" : ""}" type="button" data-cat="${escapeHtml(cat.id)}" aria-pressed="${selected}">${escapeHtml(cat.name)}</button>`;
    }).join("");
    chipsRoot.innerHTML = allChip + categoryChips;
  }

  function renderGrid() {
    cardObserver?.disconnect();
    const normalizedQuery = query.trim().toLowerCase();
    const filtered = dishes.filter((dish) => (!normalizedQuery
      || `${dish.name} ${dish.description} ${dish.categoryName}`.toLowerCase().includes(normalizedQuery)));
    grid.innerHTML = filtered.length
      ? filtered.map((dish) => dishCardHtml(dish)).join("")
      : emptyHtml("No dishes found", "Try another category or a different search.");
    observeDishCards();
  }

  function observeDishCards() {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches || !("IntersectionObserver" in window)) return;
    const cards = [...grid.querySelectorAll(".dish-card")];
    if (!cards.length) return;
    cardObserver = new IntersectionObserver((entries, observer) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        entry.target.classList.add("is-visible");
        observer.unobserve(entry.target);
      });
    }, { threshold: 0.08, rootMargin: "0px 0px -4% 0px" });
    cards.forEach((card, index) => {
      card.classList.add("menu-card-entering");
      card.style.setProperty("--menu-card-delay", `${Math.min(index, 5) * 55}ms`);
      cardObserver.observe(card);
    });
  }

  async function loadDishes() {
    if (!restaurantId) return;
    await branchCatalog.loadMenu({ restaurantId, categoryId });
  }

  async function loadRestaurantCatalog({ requestedBranchId = "", signal } = {}) {
    const selected = restaurants.find((r) => r.id === restaurantId) || null;
    if (!selected) {
      restaurantId = "";
      branchId = "";
      restaurantName = "";
      categories = [];
      dishes = [];
      renderChips();
      renderBranchSelect();
      updateBranchLine();
      grid.innerHTML = emptyHtml("Select a restaurant", "Choose an active restaurant above to view its branches and menu.");
      return;
    }

    restaurantId = selected.id;
    restaurantName = selected.name;
    updateBranchLine();

    const catResult = await listCategories(restaurantId, { signal });
    if (!active || catResult.aborted || signal?.aborted) return;
    categories = catResult.ok ? catResult.data : [];
    if (categoryId && !categories.some((c) => c.id === categoryId)) categoryId = "";
    renderChips();

    const state = await branchCatalog.load({ restaurantId, requestedBranchId, categoryId });
    if (!active || signal?.aborted) return;
    if (requestedBranchId !== (state.branchId || "")) syncMenuUrl({ replace: true });
  }

  async function loadInitialCatalog() {
    bootstrapController?.abort();
    bootstrapController = new AbortController();
    const { signal } = bootstrapController;
    renderRestaurantSelect("loading");
    grid.innerHTML = skeletonHtml(6, "dish");

    const restResult = await listRestaurants({ signal });
    if (!active || restResult.aborted || signal.aborted) return;

    if (!restResult.ok) {
      renderRestaurantSelect("error");
      grid.innerHTML = errorHtml(restResult.error?.message || "We couldn't load restaurants. Refresh the page to try again.");
      return;
    }

    restaurants = restResult.data;
    if (!restaurants.length) {
      renderRestaurantSelect("ready");
      renderChips();
      grid.innerHTML = emptyHtml("No restaurants available", "Check back soon for partner kitchens.");
      return;
    }

    const hadRequestedRestaurant = Boolean(restaurantId);
    const matched = restaurantId ? restaurants.find((r) => r.id === restaurantId) : null;
    if (!matched) {
      restaurantId = "";
      branchId = "";
      categoryId = "";
      renderRestaurantSelect("ready");
      renderBranchSelect();
      renderChips();
      updateBranchLine();
      if (hadRequestedRestaurant) syncMenuUrl({ replace: true });
      grid.innerHTML = hadRequestedRestaurant
        ? emptyHtml("Restaurant not found", "The requested restaurant is unavailable. Choose an active restaurant above.")
        : emptyHtml("Select a restaurant", "Choose an active restaurant above to view its branches and menu.");
      return;
    }

    renderRestaurantSelect("ready");
    await loadRestaurantCatalog({ requestedBranchId: branchId, signal });
  }

  chipsRoot.addEventListener("click", (event) => {
    const button = event.target.closest("[data-cat]");
    if (!button || !restaurantId) return;
    const nextCategoryId = button.dataset.cat;
    if (nextCategoryId === categoryId) return;
    categoryId = nextCategoryId;
    renderChips();
    loadDishes();
  });

  restaurantSelect?.addEventListener("change", async () => {
    const nextRestaurantId = restaurantSelect.value;
    if (nextRestaurantId && !restaurants.some((r) => r.id === nextRestaurantId)) {
      restaurantSelect.value = restaurantId;
      return;
    }
    const changeId = ++restaurantChangeId;
    bootstrapController?.abort();
    bootstrapController = new AbortController();
    restaurantId = nextRestaurantId;
    branchId = "";
    categoryId = "";
    syncMenuUrl();
    await loadRestaurantCatalog({ requestedBranchId: "", signal: bootstrapController.signal });
    if (changeId !== restaurantChangeId || !active) return;
  });

  branchSelect?.addEventListener("change", async () => {
    const nextBranchId = branchSelect.value;
    if (nextBranchId && !branchCatalog.getState().branches.some((branch) => branch.id === nextBranchId)) {
      branchSelect.value = branchId;
      return;
    }
    const changeId = ++branchChangeId;
    branchId = nextBranchId;
    syncMenuUrl();
    const selected = await branchCatalog.selectBranch(branchId, { restaurantId, categoryId });
    if (changeId !== branchChangeId || !active) return;
    if (!selected) syncMenuUrl({ replace: true });
  });

  $("menu-q").addEventListener("input", (event) => {
    query = event.target.value;
    renderGrid();
  });

  bindAddToCart(grid, (id) => {
    const found = dishes.find((dish) => dish.id === id);
    if (!found) return null;
    const branch = branchCatalog.getState().branches.find((b) => b.id === found.branchId);
    return { ...found, restaurantId, branchName: branch?.name ?? null };
  });

  renderChips();
  renderBranchSelect();
  updateBranchLine();
  loadInitialCatalog();

  return () => {
    active = false;
    branchChangeId += 1;
    bootstrapController?.abort();
    branchCatalog.destroy();
    cardObserver?.disconnect();
  };
}
