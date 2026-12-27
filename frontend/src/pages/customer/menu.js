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
  const branchSelect = $("branch-select");
  const params = new URLSearchParams(location.search);

  let active = true;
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

  function renderBranchSelect(state = branchCatalog.getState()) {
    if (!branchSelect) return;
    let options;
    if (state.branchesStatus === "loading" || state.branchesStatus === "idle") {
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
    branchSelect.value = state.branchId || "";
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

  async function loadInitialCatalog() {
    bootstrapController?.abort();
    bootstrapController = new AbortController();
    const { signal } = bootstrapController;
    grid.innerHTML = skeletonHtml(6, "dish");

    const restResult = await listRestaurants({ signal });
    if (!active || restResult.aborted || signal.aborted) return;

    if (!restResult.ok) {
      grid.innerHTML = errorHtml(restResult.error?.message || "We couldn't load restaurants. Refresh the page to try again.");
      return;
    }

    const restaurants = restResult.data;
    if (!restaurants.length) {
      renderChips();
      grid.innerHTML = emptyHtml("No restaurants available", "Check back soon for partner kitchens.");
      return;
    }

    const selected = (restaurantId && restaurants.find((r) => r.id === restaurantId)) || restaurants[0];
    restaurantId = selected.id;
    restaurantName = selected.name;
    updateBranchLine();

    const catResult = await listCategories(restaurantId, { signal });
    if (!active || catResult.aborted || signal.aborted) return;
    categories = catResult.ok ? catResult.data : [];
    if (categoryId && !categories.some((c) => c.id === categoryId)) categoryId = "";
    renderChips();

    const requestedBranch = branchId;
    const state = await branchCatalog.load({ restaurantId, requestedBranchId: requestedBranch, categoryId });
    if (!active) return;
    if (requestedBranch !== (state.branchId || "")) syncMenuUrl({ replace: true });
  }

  chipsRoot.addEventListener("click", (event) => {
    const button = event.target.closest("[data-cat]");
    if (!button) return;
    const nextCategoryId = button.dataset.cat;
    if (nextCategoryId === categoryId) return;
    categoryId = nextCategoryId;
    renderChips();
    loadDishes();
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

  bindAddToCart(grid, (id) => dishes.find((dish) => dish.id === id));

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
