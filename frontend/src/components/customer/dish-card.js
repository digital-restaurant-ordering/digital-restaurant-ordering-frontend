import { escapeHtml } from "../../utils/validators.js";
import { formatCurrency } from "../../utils/format-currency.js";
import { mediaHtml } from "./media.js";

export const dishCardHtml = (d) => `
  <article class="card dish-card">
    ${mediaHtml(d.image, d.name, "media-wide")}
    <div class="card-body">
      <div class="card-title-row">
        <h3>${escapeHtml(d.name)}</h3>
        <span class="rating"><span class="material-icons">star</span>${d.rating.toFixed(1)}</span>
      </div>
      <p class="text-muted text-sm dish-desc">${escapeHtml(d.description)}</p>
      <div class="dish-foot">
        <strong class="price">${formatCurrency(d.price, d.currency)}</strong>
        <button class="btn btn-primary btn-sm" type="button" data-add="${escapeHtml(d.id)}" ${d.available ? "" : "disabled"}>
          <span class="material-icons">add_shopping_cart</span>${d.available ? "Add to Cart" : "Unavailable"}
        </button>
      </div>
    </div>
  </article>`;
