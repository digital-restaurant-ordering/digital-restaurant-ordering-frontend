import { formatTime } from "../../utils/format-date.js";
import { statusLabel } from "../../utils/order-status.js";
import { escapeHtml as h } from "../../utils/validators.js";
import { asset } from "../../config/app-config.js";
import { findDishByOrderName } from "../../services/mock-data.js";
const LABEL = { placed: "Accept order", accepted: "Start preparing", preparing: "Mark as ready", ready: "Mark as completed" };
const ICON = { placed: "check", accepted: "local_fire_department", preparing: "check_circle", ready: "done_all" };
const STYLE = { placed: "btn-primary", accepted: "btn-primary", preparing: "btn-success", ready: "btn-dark" };

const orderItemHtml = (item) => {
  const image = item.image || findDishByOrderName(item.name)?.image;
  return `
    <li class="ticket-item">
      <div class="ticket-item__media" aria-hidden="true">
        <span class="material-icons ticket-item__placeholder">restaurant</span>
        ${image ? `<img src="${h(asset(image))}" alt="" loading="lazy" data-kds-image />` : ""}
      </div>
      <div class="ticket-item__details">
        <p class="ticket-item__name"><strong>${h(item.qty)}×</strong><span>${h(item.name)}</span></p>
        ${item.mods ? `<small>${h(item.mods)}</small>` : ""}
      </div>
    </li>`;
};

export const orderCardHtml = (o) => `
  <article class="card ticket ticket--${o.status}">
    <header class="ticket-head">
      <div>
        <h3 class="ticket-id">#${h(o.id)}</h3>
        <span class="badge badge--${String(o.status).toLowerCase()}">${h(statusLabel(o.status))}</span>
      </div>
      <span class="timer" data-since="${o.createdAt}" aria-label="Elapsed time"></span>
    </header>
    <p class="text-sm text-muted">${h(o.type)} · Ordered ${formatTime(o.createdAt)}</p>
    <ul>${o.items.map(orderItemHtml).join("")}</ul>
    ${o.note ? `<p class="note"><strong>Special instructions:</strong> ${h(o.note)}</p>` : ""}
    <button type="button" class="btn ${STYLE[o.status]} btn-block kds-action" data-advance="${h(o.id)}"><span class="material-icons" aria-hidden="true">${ICON[o.status]}</span>${LABEL[o.status]}</button>
  </article>`;
