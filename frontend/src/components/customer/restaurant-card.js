import { getRoute } from "../../config/app-config.js";
import { escapeHtml } from "../../utils/validators.js";
import { formatCurrency } from "../../utils/format-currency.js";
import { mediaHtml } from "./media.js";

export const restaurantCardHtml = (r) => {
  const restaurantsRoute = getRoute("restaurants");
  const tag = restaurantsRoute ? "a" : "article";
  const href = restaurantsRoute ? ` href="${restaurantsRoute}?id=${encodeURIComponent(r.id)}"` : "";
  return `
  <${tag} class="card restaurant-card"${href}>
    ${mediaHtml(r.image, r.name, "media-wide")}
    <div class="card-body">
      <div class="card-title-row">
        <h3>${escapeHtml(r.name)}</h3>
        <span class="rating"><span class="material-icons">star</span>${r.rating.toFixed(1)}</span>
      </div>
      <p class="text-muted text-sm">${escapeHtml(r.cuisine)}</p>
      <div class="card-meta">
        <span><span class="material-icons">schedule</span>${escapeHtml(r.etaMinutes)}</span>
        ${r.deliveryFee === 0
          ? '<span class="tag-free">Free Delivery</span>'
          : `<span>${formatCurrency(r.deliveryFee, r.currency)} Delivery</span>`}
      </div>
    </div>
  </${tag}>`;
};
