import { escapeHtml } from "../../utils/validators.js";
import { formatCurrency } from "../../utils/format-currency.js";
import { asset } from "../../config/app-config.js";

export const mediaHtml = (item, icon = "restaurant") =>
  item.image
    ? `<div class="media"><img src="${escapeHtml(asset(item.image))}" alt="${escapeHtml(item.name)}" loading="lazy" /></div>`
    : `<div class="media media--empty" role="img" aria-label="${escapeHtml(item.name)}"><span class="material-icons" aria-hidden="true">${icon}</span></div>`;

const ratingHtml = (value) => (Number.isFinite(value)
  ? `<span class="rating"><span class="material-icons" aria-hidden="true">star</span>${value.toFixed(1)}</span>`
  : "");

const safePrice = (value) => {
  if (value === null || value === undefined || value === "") return null;
  const parsed = typeof value === "number" ? value : Number(String(value).trim());
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
};

export function restaurantCardHtml(r, { href = "" } = {}) {
  const subtitle = r.cuisine || r.description || "";
  const hasMeta = Boolean(r.prepTime) || Number.isFinite(r.fee);
  const metaHtml = hasMeta
    ? `<div class="card-row card-meta">
        ${r.prepTime ? `<span><span class="material-icons" aria-hidden="true">schedule</span> ${escapeHtml(r.prepTime)}</span>` : "<span></span>"}
        ${Number.isFinite(r.fee)
          ? `<span class="${r.fee === 0 ? "is-free" : ""}">${r.fee === 0 ? "Free Delivery" : `${formatCurrency(r.fee)} Delivery`}</span>`
          : ""}
      </div>`
    : "";
  const body = `
    ${mediaHtml(r)}
    <div class="card-body">
      <div class="card-row"><h3>${escapeHtml(r.name)}</h3>${ratingHtml(r.rating)}</div>
      ${subtitle ? `<p class="text-muted text-sm">${escapeHtml(subtitle)}</p>` : ""}
      ${metaHtml}
    </div>`;

  return href
    ? `<a class="card restaurant-card" href="${escapeHtml(href)}">${body}</a>`
    : `<article class="card restaurant-card">${body}</article>`;
}

export function dishCardHtml(d, fallbackCurrency = "USD") {
  const hasBranch = Boolean(d.branchId);
  const price = hasBranch ? safePrice(d.price) : null;
  const currency = d.currency || fallbackCurrency;
  const canOrder = hasBranch && price !== null && d.available === true;
  const priceLabel = price !== null
    ? `<strong class="price">${formatCurrency(price, currency)}</strong>`
    : `<span class="text-muted text-sm">Select a branch for price</span>`;
  const buttonLabel = !hasBranch || price === null
    ? "Add to Cart"
    : canOrder
      ? "Add to Cart"
      : "Unavailable";

  return `
  <article class="card dish-card${hasBranch && price !== null && !d.available ? " is-unavailable" : ""}">
    ${mediaHtml(d, "ramen_dining")}
    <div class="card-body">
      <div class="card-row"><h3>${escapeHtml(d.name)}</h3>${ratingHtml(d.rating)}</div>
      ${d.description ? `<p class="text-muted text-sm dish-desc">${escapeHtml(d.description)}</p>` : ""}
      <div class="card-row dish-foot">
        ${priceLabel}
        <button class="btn btn-primary btn-sm" type="button" data-add="${escapeHtml(d.id)}" ${canOrder ? "" : "disabled"}>
          <span class="material-icons" aria-hidden="true">add_shopping_cart</span>${buttonLabel}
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
export const errorHtml = (msg) => `<div class="state-box"><span class="material-icons" aria-hidden="true">error_outline</span><p>${escapeHtml(msg)}</p></div>`;
export const emptyHtml = (title, msg) => `<div class="state-box"><span class="material-icons" aria-hidden="true">search_off</span><h3>${escapeHtml(title)}</h3><p>${escapeHtml(msg)}</p></div>`;
