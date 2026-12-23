import { escapeHtml } from "../../utils/validators.js";
import { formatCurrency } from "../../utils/format-currency.js";
import { asset } from "../../config/app-config.js";

export const mediaHtml = (item, icon = "restaurant") =>
  item.image
    ? `<div class="media"><img src="${escapeHtml(asset(item.image))}" alt="${escapeHtml(item.name)}" loading="lazy" /></div>`
    : `<div class="media media--empty" role="img" aria-label="${escapeHtml(item.name)}"><span class="material-icons">${icon}</span></div>`;

const rating = (value) => `<span class="rating"><span class="material-icons">star</span>${value.toFixed(1)}</span>`;

export function restaurantCardHtml(r) {
  return `
  <article class="card restaurant-card">
    ${mediaHtml(r)}
    <div class="card-body">
      <div class="card-row"><h3>${escapeHtml(r.name)}</h3>${rating(r.rating)}</div>
      <p class="text-muted text-sm">${escapeHtml(r.cuisine)}</p>
      <div class="card-row card-meta">
        <span><span class="material-icons">schedule</span> ${escapeHtml(r.prepTime)}</span>
        <span class="${r.fee === 0 ? "is-free" : ""}">${r.fee === 0 ? "Free Delivery" : `${formatCurrency(r.fee)} Delivery`}</span>
      </div>
    </div>
  </article>`;
}

export function dishCardHtml(d, currency = "USD") {
  return `
  <article class="card dish-card${d.available ? "" : " is-unavailable"}">
    ${mediaHtml(d, "ramen_dining")}
    <div class="card-body">
      <div class="card-row"><h3>${escapeHtml(d.name)}</h3>${rating(d.rating)}</div>
      <p class="text-muted text-sm dish-desc">${escapeHtml(d.description)}</p>
      <div class="card-row dish-foot">
        <strong class="price">${formatCurrency(d.price, currency)}</strong>
        <button class="btn btn-primary btn-sm" type="button" data-add="${escapeHtml(d.id)}" ${d.available ? "" : "disabled"}>
          <span class="material-icons">add_shopping_cart</span>${d.available ? "Add to Cart" : "Unavailable"}
        </button>
      </div>
    </div>
  </article>`;
}

export const skeletonHtml = (n = 4, type = "dish") => Array.from({ length: n }, () => `
  <div class="card skeleton skeleton--${type}" aria-hidden="true">
    <span class="skeleton-media"></span>
    <span class="skeleton-line skeleton-line--title"></span>
    <span class="skeleton-line skeleton-line--description"></span>
    <span class="skeleton-line skeleton-line--description-short"></span>
    <span class="skeleton-line skeleton-line--footer"></span>
  </div>`).join("");
export const errorHtml = (msg) => `<div class="state-box"><span class="material-icons">error_outline</span><p>${escapeHtml(msg)}</p></div>`;
export const emptyHtml = (title, msg) => `<div class="state-box"><span class="material-icons">search_off</span><h3>${escapeHtml(title)}</h3><p>${escapeHtml(msg)}</p></div>`;
