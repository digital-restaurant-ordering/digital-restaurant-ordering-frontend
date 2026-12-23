import { ROUTES } from "../../config/app-config.js";
import { fetchDishes, MOCK_CATEGORIES, MOCK_BRANCH, MOCK_CURRENCY } from "../../services/mock-data.js";
import { dishCardHtml, skeletonHtml, errorHtml, emptyHtml } from "../../components/customer/cards.js";
import { bindAddToCart } from "../../components/customer/add-to-cart.js";

export function initialize() {
  const $ = (id) => document.getElementById(id);
  const grid = $("menu-grid");
  let active = true;
  let dishes = [];
  let category = "All";
  let query = new URLSearchParams(location.search).get("q") || "";
  let cardObserver = null;

  $("view-cart").href = ROUTES.cart;
  $("checkout-link").href = ROUTES.cart;
  $("branch-line").textContent = `${MOCK_BRANCH.name} · Browse handcrafted dishes prepared to order.`;
  $("menu-q").value = query;

  function renderChips() {
    $("chips").innerHTML = ["All", ...MOCK_CATEGORIES]
      .map((item) => `<button class="chip${item === category ? " is-active" : ""}" type="button" data-cat="${item}" aria-pressed="${item === category}">${item}</button>`)
      .join("");
  }

  function renderGrid() {
    cardObserver?.disconnect();
    const normalizedQuery = query.trim().toLowerCase();
    const filtered = dishes.filter((dish) => (category === "All" || dish.category === category)
      && (!normalizedQuery || `${dish.name} ${dish.description}`.toLowerCase().includes(normalizedQuery)));
    grid.innerHTML = filtered.length
      ? filtered.map((dish) => dishCardHtml(dish, MOCK_CURRENCY)).join("")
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

  $("chips").addEventListener("click", (event) => {
    const button = event.target.closest("[data-cat]");
    if (!button) return;
    category = button.dataset.cat;
    renderChips();
    renderGrid();
  });

  $("menu-q").addEventListener("input", (event) => {
    query = event.target.value;
    renderGrid();
  });
  bindAddToCart(grid, (id) => dishes.find((dish) => dish.id === id));

  renderChips();
  grid.innerHTML = skeletonHtml(6, "dish");
  fetchDishes()
    .then((data) => {
      if (!active) return;
      dishes = data;
      renderGrid();
    })
    .catch(() => {
      if (active) grid.innerHTML = errorHtml("We couldn't load the menu. Refresh the page to try again.");
    });

  return () => {
    active = false;
    cardObserver?.disconnect();
  };
}
