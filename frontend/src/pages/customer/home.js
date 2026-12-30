import { getRoute, ROUTES } from "../../config/app-config.js";
import { listRestaurants } from "../../services/restaurant.service.js";
import { listMenu } from "../../services/menu.service.js";
import { restaurantCardHtml, dishCardHtml, mediaHtml, skeletonHtml, errorHtml, emptyHtml } from "../../components/customer/cards.js";
import { bindAddToCart } from "../../components/customer/add-to-cart.js";
import { escapeHtml } from "../../utils/validators.js";
import { navigateCustomer } from "../../router.js";

export function initialize() {
  const $ = (id) => document.getElementById(id);
  const controller = new AbortController();
  let active = true;
  let stepsObserver = null;
  let restaurants = [];
  let dishes = [];
  const featuredGrid = $("featured-grid");
  const popularGrid = $("popular-grid");

  const restaurantsRoute = getRoute("restaurants");
  const allRestaurantsLink = $("all-restaurants-link");
  if (restaurantsRoute) allRestaurantsLink.href = restaurantsRoute;
  else allRestaurantsLink.hidden = true;
  $("full-menu-link").href = ROUTES.menu;

  const renderHero = (restaurant) => {
    const title = restaurant?.name || "Freshly Prepared Kitchens";
    const subtitle = restaurant?.description || "Browse partner menus and explore dishes crafted to order.";
    $("hero-card").innerHTML = `${mediaHtml({ name: title, image: restaurant?.image ?? null })}
      <div class="hero-card-foot"><div><h3>${escapeHtml(title)}</h3><p>${escapeHtml(subtitle)}</p></div>
      <a class="btn btn-primary btn-sm" href="${ROUTES.menu}">Explore Menu</a></div>`;
  };

  if ("IntersectionObserver" in window && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    const howSteps = $("how-steps");
    if (howSteps) {
      howSteps.classList.add("steps-reveal");
      stepsObserver = new IntersectionObserver(([entry]) => {
        if (!entry.isIntersecting) return;
        howSteps.classList.add("is-visible");
        stepsObserver.disconnect();
      }, { threshold: 0.2 });
      stepsObserver.observe(howSteps);
    }
  }

  $("hero-search").addEventListener("submit", (event) => {
    event.preventDefault();
    const query = $("hero-q").value.trim();
    const target = query ? `${ROUTES.menu}?q=${encodeURIComponent(query)}` : ROUTES.menu;
    navigateCustomer(target);
  });

  bindAddToCart(popularGrid, (id) => dishes.find((dish) => dish.id === id) || null);

  async function loadCatalog() {
    featuredGrid.innerHTML = skeletonHtml(4, "restaurant");
    popularGrid.innerHTML = skeletonHtml(4, "dish");
    renderHero(null);
    const restaurantsResult = await listRestaurants({ signal: controller.signal });
    if (!active || restaurantsResult.aborted) return;
    if (!restaurantsResult.ok) {
      featuredGrid.innerHTML = errorHtml(restaurantsResult.error?.message || "We couldn't load restaurants.");
      popularGrid.innerHTML = errorHtml("Food catalog is temporarily unavailable.");
      return;
    }
    restaurants = restaurantsResult.data;
    if (!restaurants.length) {
      featuredGrid.innerHTML = emptyHtml("No restaurants available", "Check back soon for partner kitchens.");
      popularGrid.innerHTML = emptyHtml("No dishes available", "Food will appear here when restaurants publish their menus.");
      return;
    }
    featuredGrid.innerHTML = restaurants.map((restaurant) => restaurantCardHtml(restaurant, {
      href: `${ROUTES.menu}?restaurant_id=${encodeURIComponent(restaurant.id)}`,
    })).join("");
    renderHero(restaurants[0]);

    const results = await Promise.all(restaurants.map(async (restaurant) => {
      const result = await listMenu({ restaurantId: restaurant.id, signal: controller.signal });
      if (!result.ok) return { ok: false, dishes: [] };
      return { ok: true, dishes: result.data.map((dish) => ({
        ...dish, restaurantId: restaurant.id, restaurantName: restaurant.name,
        branchId: null, price: null, currency: null, available: false,
      })) };
    }));
    if (!active || controller.signal.aborted) return;
    dishes = results.flatMap((result) => result.dishes).filter((dish) => dish.id && dish.name && dish.isActive !== false);
    const failures = results.filter((result) => !result.ok).length;
    popularGrid.innerHTML = dishes.length
      ? dishes.slice(0, 8).map((dish) => dishCardHtml(dish, "USD", { allowBranchlessAdd: true })).join("")
      : failures === restaurants.length
        ? errorHtml("Food catalogs are temporarily unavailable. Please try again later.")
        : emptyHtml("No dishes available", "Partner restaurants have not published menu items yet.");
  }

  loadCatalog();
  return () => {
    active = false;
    controller.abort();
    stepsObserver?.disconnect();
  };
}
