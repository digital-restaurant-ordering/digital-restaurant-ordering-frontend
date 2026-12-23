import { ROUTES } from "../../config/app-config.js";
import { fetchFeaturedRestaurants, fetchPopularDishes, MOCK_HERO, MOCK_CURRENCY } from "../../services/mock-data.js";
import { restaurantCardHtml, dishCardHtml, mediaHtml, skeletonHtml, errorHtml } from "../../components/customer/cards.js";
import { bindAddToCart } from "../../components/customer/add-to-cart.js";
import { escapeHtml } from "../../utils/validators.js";
import { navigateCustomer } from "../../router.js";

export function initialize() {
  const $ = (id) => document.getElementById(id);
  let active = true;
  let stepsObserver = null;

  $("all-restaurants-link").href = ROUTES.restaurants;
  $("full-menu-link").href = ROUTES.menu;
  $("promo-link").href = ROUTES.menu;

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

  $("hero-card").innerHTML = `${mediaHtml({ name: MOCK_HERO.title, image: MOCK_HERO.image })}
    <div class="hero-card-foot">
      <div><h3>${escapeHtml(MOCK_HERO.title)}</h3><p>${escapeHtml(MOCK_HERO.subtitle)}</p></div>
      <a class="btn btn-primary btn-sm" href="${ROUTES.menu}">Order Now</a>
    </div>`;

  $("hero-search").addEventListener("submit", (event) => {
    event.preventDefault();
    const query = $("hero-q").value.trim();
    const target = query ? `${ROUTES.menu}?q=${encodeURIComponent(query)}` : ROUTES.menu;
    navigateCustomer(target);
  });

  async function load(gridId, fetcher, render, skeletonType) {
    const grid = $(gridId);
    grid.innerHTML = skeletonHtml(4, skeletonType);
    try {
      const items = await fetcher();
      if (!active) return [];
      grid.innerHTML = items.map(render).join("");
      return items;
    } catch {
      if (active) grid.innerHTML = errorHtml("We couldn't load this section. Refresh the page to try again.");
      return [];
    }
  }

  load("featured-grid", fetchFeaturedRestaurants, restaurantCardHtml, "restaurant");
  load("popular-grid", fetchPopularDishes, (dish) => dishCardHtml(dish, MOCK_CURRENCY), "dish").then((dishes) => {
    if (active) bindAddToCart($("popular-grid"), (id) => dishes.find((dish) => dish.id === id));
  });

  return () => {
    active = false;
    stepsObserver?.disconnect();
  };
}
