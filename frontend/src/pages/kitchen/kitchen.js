import { kitchenService } from "../../services/kitchen.service.js";
import { orderCardHtml } from "../../components/kitchen/order-card.js";
import { showToast } from "../../components/common/toast.js";
import { ROUTES } from "../../config/app-config.js";

const $ = (id) => document.getElementById(id);
const COLUMNS = { incoming: ["Incoming", ["placed", "accepted"]], preparing: ["Preparing", ["preparing"]], ready: ["Ready", ["ready"]] };

function tick() {
  $("clock").textContent = new Date().toLocaleTimeString();
  document.querySelectorAll("[data-since]").forEach((el) => {
    const s = Math.floor((Date.now() - el.dataset.since) / 1000);
    el.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
  });
}

async function render() {
  const { data } = await kitchenService.list();
  $("board").innerHTML = Object.values(COLUMNS).map(([title, statuses]) => {
    const list = data.filter((o) => statuses.includes(o.status)).sort((a, b) => a.createdAt - b.createdAt);
    return `<section><h2>${title} (${list.length})</h2>${list.map(orderCardHtml).join("") || '<p class="text-muted">No orders here.</p>'}</section>`;
  }).join("");
  tick();
}

$("board").addEventListener("error", (event) => {
  if (event.target instanceof HTMLImageElement && event.target.hasAttribute("data-kds-image")) {
    event.target.remove();
  }
}, true);

$("board").addEventListener("click", async (e) => {
  const button = e.target.closest("[data-advance]");
  if (!button) return;
  button.disabled = true;
  const result = await kitchenService.advance(button.dataset.advance);
  showToast(result.ok ? `#${result.data.id} is now ${result.data.status}` : result.error.message, result.ok ? "success" : "error");
  await render();
  document.querySelector(`[data-advance="${button.dataset.advance}"]`)?.closest(".ticket").classList.add("is-moved");
});
$("reset").addEventListener("click", async () => { await kitchenService.reset(); render(); });
$("admin-link").href = ROUTES.admin;
kitchenService.onChange(render);
setInterval(tick, 1000);
render();
