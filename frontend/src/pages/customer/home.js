import { getRoute, ROUTES } from "../../config/app-config.js";
import { listRestaurants } from "../../services/restaurant.service.js";
import { listPublicBranches } from "../../services/branch.service.js";
import { listMenu } from "../../services/menu.service.js";
import { restaurantCardHtml, dishCardHtml, mediaHtml, skeletonHtml, errorHtml, emptyHtml } from "../../components/customer/cards.js";
import { bindAddToCart } from "../../components/customer/add-to-cart.js";
import { showToast } from "../../components/common/toast.js";
import { cartState } from "../../state/cart.state.js";
import { escapeHtml } from "../../utils/validators.js";
import { navigateCustomer } from "../../router.js";
import { createMenuBranchController } from "./menu-branch-controller.js";

export function initialize() {
  const $ = (id) => document.getElementById(id);
  const controller = new AbortController();
  const restaurantSelect = $("home-restaurant-select");
  const branchSelect = $("home-branch-select");
  const popularGrid = $("popular-grid");
  let active = true;
  let stepsObserver = null;
  let restaurants = [];
  let selectedRestaurantId = "";
  let popularDishes = [];

  const restaurantsRoute = getRoute("restaurants");
  const allRestaurantsLink = $("all-restaurants-link");
  if (restaurantsRoute) allRestaurantsLink.href = restaurantsRoute;
  else allRestaurantsLink.hidden = true;
  $("full-menu-link").href = ROUTES.menu;
  $("promo-link").href = ROUTES.menu;

  const menuHrefFor = (restaurantId = "", query = "", branchId = "") => {
    const params = new URLSearchParams();
    if (restaurantId) params.set("restaurant_id", restaurantId);
    if (branchId) params.set("branch_id", branchId);
    if (query) params.set("q", query);
    const qs = params.toString();
    return qs ? `${ROUTES.menu}?${qs}` : ROUTES.menu;
  };

  function updateBranchLine(state) {
    const line = $("home-branch-line");
    if (!line) return;
    if (!selectedRestaurantId) {
      line.textContent = "Choose a restaurant and branch to view live pricing and add dishes to your cart.";
      return;
    }
    const restaurantName = restaurants.find((r) => r.id === selectedRestaurantId)?.name ?? "";
    line.textContent = state?.branchId
      ? `${restaurantName} · Live branch pricing and availability.`
      : `${restaurantName} · Select a branch for pricing before adding dishes to your cart.`;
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
    restaurantSelect.value = selectedRestaurantId;
  }

  function renderBranchSelect(state) {
    if (!branchSelect) return;
    if (!selectedRestaurantId) {
      branchSelect.innerHTML = '<option value="">Select a restaurant first</option>';
      branchSelect.disabled = true;
      return;
    }
    if (state.branchesStatus === "loading" || state.branchesStatus === "idle") {
      branchSelect.innerHTML = '<option value="">Loading branches…</option>';
      branchSelect.disabled = true;
      return;
    }
    if (state.branchesStatus === "error") {
      branchSelect.innerHTML = '<option value="">Branches unavailable</option>';
      branchSelect.disabled = true;
      return;
    }
    if (!state.branches.length) {
      branchSelect.innerHTML = '<option value="">No active branches</option>';
      branchSelect.disabled = true;
      return;
    }
    branchSelect.innerHTML = `<option value="">Select a branch</option>${state.branches.map((b) =>
      `<option value="${escapeHtml(b.id)}">${escapeHtml(b.name)}</option>`).join("")}`;
    branchSelect.disabled = false;
    branchSelect.value = state.branchId || "";
  }

  const branchCatalog = createMenuBranchController({
    fetchBranches: listPublicBranches,
    fetchMenu: listMenu,
    onStateChange: (state) => {
      if (!active) return;
      renderBranchSelect(state);
      updateBranchLine(state);
      $("full-menu-link").href = menuHrefFor(selectedRestaurantId, "", state.branchId || "");
      $("promo-link").href = menuHrefFor(selectedRestaurantId, "", state.branchId || "");
      popularDishes = state.dishes;
      if (!selectedRestaurantId) {
        popularGrid.innerHTML = emptyHtml("Select a restaurant to explore dishes", "Choose a restaurant above to browse its branches and add dishes to your cart.");
      } else if (state.menuStatus === "loading") {
        popularGrid.innerHTML = skeletonHtml(4, "dish");
      } else if (state.menuStatus === "error") {
        popularGrid.innerHTML = errorHtml(state.menuError);
      } else if (state.menuStatus === "ready") {
        const list = popularDishes.slice(0, 8);
        popularGrid.innerHTML = list.length
          ? list.map((dish) => dishCardHtml(dish)).join("")
          : emptyHtml("No dishes yet", "This restaurant hasn't published any menu items yet.");
      }
    },
  });

  const renderHero = (restaurant) => {
    const title = restaurant?.name || "Freshly Prepared Kitchens";
    const subtitle = restaurant?.description || "Browse partner menus and explore dishes crafted to order.";
    const href = menuHrefFor(restaurant?.id || "");
    $("hero-card").innerHTML = `${mediaHtml({ name: title, image: restaurant?.image ?? null })}
      <div class="hero-card-foot">
        <div><h3>${escapeHtml(title)}</h3><p>${escapeHtml(subtitle)}</p></div>
        <a class="btn btn-primary btn-sm" href="${escapeHtml(href)}">Order Now</a>
      </div>`;
  };

  const howSteps = $("how-steps");
  if (howSteps && "IntersectionObserver" in window && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    howSteps.classList.add("steps-reveal");
    stepsObserver = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      howSteps.classList.add("is-visible");
      stepsObserver.disconnect();
    }, { threshold: 0.2 });
    stepsObserver.observe(howSteps);
  }

  $("hero-search").addEventListener("submit", (event) => {
    event.preventDefault();
    const query = $("hero-q").value.trim();
    navigateCustomer(menuHrefFor(selectedRestaurantId, query, branchCatalog.getState().branchId || ""));
  });

  bindAddToCart(popularGrid, (id) => {
    const found = popularDishes.find((dish) => dish.id === id);
    if (!found) return null;
    const branch = branchCatalog.getState().branches.find((b) => b.id === found.branchId);
    return { ...found, restaurantId: selectedRestaurantId, branchName: branch?.name ?? null };
  });

  popularGrid.addEventListener("click", (event) => {
    if (!event.target.closest(".dish-foot")) return;
    if (!selectedRestaurantId) {
      showToast("Select a restaurant and branch first to add dishes to your cart.", "error");
      restaurantSelect?.focus();
      return;
    }
    if (!branchCatalog.getState().branchId) {
      showToast("Select a branch for pricing before adding this dish.", "error");
      branchSelect?.focus();
    }
  });

  restaurantSelect?.addEventListener("change", async () => {
    const nextId = restaurantSelect.value;
    if (nextId && !restaurants.some((r) => r.id === nextId)) {
      restaurantSelect.value = selectedRestaurantId;
      return;
    }
    const cart = cartState.get();
    if (nextId && cart.items.length && cart.restaurantId && cart.restaurantId !== nextId) {
      showToast("Your cart has items from another branch. Adding a dish here will prompt to start a new cart.");
    }
    selectedRestaurantId = nextId;
    if (!selectedRestaurantId) {
      popularDishes = [];
      renderBranchSelect(branchCatalog.getState());
      updateBranchLine(null);
      $("full-menu-link").href = ROUTES.menu;
      $("promo-link").href = ROUTES.menu;
      popularGrid.innerHTML = emptyHtml("Select a restaurant to explore dishes", "Choose a restaurant above to browse its branches and add dishes to your cart.");
      return;
    }
    await branchCatalog.load({ restaurantId: selectedRestaurantId, requestedBranchId: "" });
  });

  branchSelect?.addEventListener("change", async () => {
    const nextBranchId = branchSelect.value;
    if (nextBranchId && !branchCatalog.getState().branches.some((b) => b.id === nextBranchId)) {
      branchSelect.value = branchCatalog.getState().branchId || "";
      return;
    }
    const cart = cartState.get();
    if (nextBranchId && cart.items.length && cart.branchId && cart.branchId !== nextBranchId) {
      showToast("Your cart has items from another branch. Adding a dish here will prompt to start a new cart.");
    }
    await branchCatalog.selectBranch(nextBranchId, { restaurantId: selectedRestaurantId });
  });

  async function loadCatalog() {
    const featuredGrid = $("featured-grid");
    featuredGrid.innerHTML = skeletonHtml(4, "restaurant");
    popularGrid.innerHTML = emptyHtml("Select a restaurant to explore dishes", "Choose a restaurant above to browse its branches and add dishes to your cart.");
    renderRestaurantSelect("loading");
    renderBranchSelect(branchCatalog.getState());
    renderHero(null);

    const restResult = await listRestaurants({ signal: controller.signal });
    if (!active || restResult.aborted) return;

    if (!restResult.ok) {
      renderRestaurantSelect("error");
      featuredGrid.innerHTML = errorHtml(restResult.error?.message || "We couldn't load restaurants. Refresh the page to try again.");
      return;
    }

    restaurants = restResult.data;
    renderRestaurantSelect("ready");
    if (!restaurants.length) {
      featuredGrid.innerHTML = emptyHtml("No restaurants available", "Check back soon for partner kitchens.");
      return;
    }

    featuredGrid.innerHTML = restaurants
      .map((r) => restaurantCardHtml(r, { href: menuHrefFor(r.id) }))
      .join("");
  }

  loadCatalog();

  return () => {
    active = false;
    controller.abort();
    branchCatalog.destroy();
    stepsObserver?.disconnect();
  };
}
