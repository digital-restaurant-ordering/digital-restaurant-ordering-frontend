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
  let activeRestaurantId = "";
  let popularDishes = [];

  const restaurantsRoute = getRoute("restaurants");
  const allRestaurantsLink = $("all-restaurants-link");
  if (restaurantsRoute) allRestaurantsLink.href = restaurantsRoute;
  else allRestaurantsLink.hidden = true;
  $("full-menu-link").href = ROUTES.menu;
  $("promo-link").href = ROUTES.menu;

  const menuHrefFor = (restaurantId, query = "") => {
    const params = new URLSearchParams();
    if (restaurantId) params.set("restaurant_id", restaurantId);
    if (query) params.set("q", query);
    const qs = params.toString();
    return qs ? `${ROUTES.menu}?${qs}` : ROUTES.menu;
  };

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
    navigateCustomer(menuHrefFor(activeRestaurantId, query));
  });

  bindAddToCart($("popular-grid"), (id) => popularDishes.find((dish) => dish.id === id));

  async function loadCatalog() {
    const featuredGrid = $("featured-grid");
    const popularGrid = $("popular-grid");
    featuredGrid.innerHTML = skeletonHtml(4, "restaurant");
    popularGrid.innerHTML = skeletonHtml(4, "dish");
    renderHero(null);

    const restResult = await listRestaurants({ signal: controller.signal });
    if (!active || restResult.aborted) return;

    if (!restResult.ok) {
      featuredGrid.innerHTML = errorHtml(restResult.error?.message || "We couldn't load restaurants. Refresh the page to try again.");
      popularGrid.innerHTML = errorHtml("We couldn't load dishes right now.");
      return;
    }

    const restaurants = restResult.data;
    if (!restaurants.length) {
      featuredGrid.innerHTML = emptyHtml("No restaurants available", "Check back soon for partner kitchens.");
      popularGrid.innerHTML = emptyHtml("No dishes available", "Dishes will appear here once a restaurant publishes its menu.");
      return;
    }

    const featured = restaurants[0];
    activeRestaurantId = featured.id;
    renderHero(featured);
    $("full-menu-link").href = menuHrefFor(featured.id);
    $("promo-link").href = menuHrefFor(featured.id);

    featuredGrid.innerHTML = restaurants
      .map((r) => restaurantCardHtml(r, { href: menuHrefFor(r.id) }))
      .join("");

    const menuResult = await listMenu({ restaurantId: featured.id, signal: controller.signal });
    if (!active || menuResult.aborted) return;

    if (!menuResult.ok) {
      popularGrid.innerHTML = errorHtml(menuResult.error?.message || "We couldn't load dishes right now.");
      return;
    }

    popularDishes = menuResult.data.slice(0, 4);
    popularGrid.innerHTML = popularDishes.length
      ? popularDishes.map((dish) => dishCardHtml(dish)).join("")
      : emptyHtml("No dishes yet", "This restaurant hasn't published any menu items yet.");
  }

  loadCatalog();

  return () => {
    active = false;
    controller.abort();
    stepsObserver?.disconnect();
  };
}
