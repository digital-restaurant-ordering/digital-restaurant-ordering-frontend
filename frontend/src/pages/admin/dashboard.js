import { renderSidebar, NAV, icon, pageHref } from "../../components/admin/sidebar.js";
import { showToast } from "../../components/common/toast.js";
import { orderService, orderTotal, NEXT_STATUS } from "../../services/order.service.js";
import { paymentService } from "../../services/payment.service.js";
import { adminService } from "../../services/admin-collections.js";
import { statusLabel } from "../../utils/order-status.js";
import { formatCurrency as money } from "../../utils/format-currency.js";
import { escapeHtml as h } from "../../utils/validators.js";
import { SECTIONS } from "./sections.js";

const $ = (id) => document.getElementById(id);
const view = $("view"), dialog = $("dialog");
const STATUSES = ["placed", "accepted", "preparing", "ready", "completed", "canceled", "refunded"];
const SUMMARY = STATUSES.slice(0, 5);
const sum = (orders) => orders.reduce((s, o) => s + orderTotal(o), 0);
const day = (t) => new Date(t).toLocaleDateString("en-CA");
const card = (title, body, link = "") => `<section class="card pad"><div class="row"><h2>${title}</h2>${link}</div>${body}</section>`;
const table = (heads, rows) => `<div class="table-wrap"><table><thead><tr>${heads.map((x) => `<th>${x}</th>`).join("")}</tr></thead><tbody>${rows.join("") || `<tr class="empty"><td colspan="${heads.length}">Nothing to show.</td></tr>`}</tbody></table></div>`;
const badge = (s) => `<span class="badge badge--${s}">${h(statusLabel(s))}</span>`;
const thumb = (item) => (item?.image ? `<img class="thumb" src="${h(item.image)}" alt="">` : `<span class="thumb">${icon("restaurant")}</span>`);
const orderRows = (list, manage) => list.map((o) => `<tr><td>#${h(o.id)}</td><td>${h(o.customer)}</td><td>${h(o.type)}</td><td>${money(orderTotal(o))}</td><td>${badge(o.status)}</td>
  <td><div class="admin-action-row"><button type="button" class="admin-action" data-view="${h(o.id)}" aria-label="View order #${h(o.id)}" title="View" data-tooltip="View">${icon("visibility")}</button>${manage && NEXT_STATUS[o.status] ? `<button type="button" class="btn btn-outline btn-sm" data-next="${h(o.id)}">Mark ${statusLabel(NEXT_STATUS[o.status]).toLowerCase()}</button>` : ""}</div></td></tr>`);
const HEADS = ["Order", "Customer", "Type", "Total", "Status", "Action"];
const stats = (list) => `<div class="stats">${list.map(([label, value, i]) => `<div class="card pad"><div class="row"><span class="text-muted">${label}</span>${icon(i)}</div><strong>${value}</strong></div>`).join("")}</div>`;
const sold = (orders) => { const t = {}; orders.forEach((o) => o.items.forEach((i) => { t[i.name] ??= { qty: 0, price: i.price, value: 0 }; t[i.name].qty += i.qty; t[i.name].value += i.qty * i.price; })); return Object.entries(t).sort((a, b) => b[1].qty - a[1].qty); };
function chart(orders) {
  const days = [6, 5, 4, 3, 2, 1, 0].map((n) => Date.now() - n * 864e5);
  const values = days.map((d) => sum(orders.filter((o) => day(o.createdAt) === day(d))));
  return `<div class="chart">${days.map((d, i) => `<div><small>$${Math.round(values[i])}</small><i style="height:${(values[i] / Math.max(...values, 1)) * 130}px"></i><span>${new Date(d).toLocaleDateString("en", { weekday: "short" })}</span></div>`).join("")}</div>`;
}

let orders = [], rows = [], query = "", filter = "", from = day(Date.now() - 6 * 864e5), to = day(Date.now()), lastRoute;
const route = () => document.body.dataset.view;
const matches = (x) => JSON.stringify({ ...x, image: "" }).toLowerCase().includes(query.toLowerCase());

const VIEWS = {
  async overview() {
    const menu = (await adminService.list("menu")).data;
    const top = sold(orders);
    const max = Math.max(...SUMMARY.map((s) => orders.filter((o) => o.status === s).length), 1);
    return stats([["Total Orders", orders.length, "receipt_long"], ["Total Revenue", money(sum(orders)), "payments"], ["Total Customers", new Set(orders.map((o) => o.customer)).size, "group"], ["Popular Dishes", top.length, "local_fire_department"]])
      + `<div class="split">${card("Sales Overview", chart(orders))}${card("Order Status Summary", SUMMARY.map((s) => { const n = orders.filter((o) => o.status === s).length; return `<div class="row"><span>${statusLabel(s)}</span><span>${n} orders</span></div><progress class="${s}" max="${max}" value="${n}"></progress>`; }).join(""), '<a class="link" href="${pageHref("orders")}">View All</a>')}</div>
      <div class="split">${card("Recent Orders", table(HEADS, orderRows([...orders].sort((a, b) => b.createdAt - a.createdAt).slice(0, 4))), '<a class="link" href="${pageHref("orders")}">Manage Orders</a>')}${card("Popular Food Items", top.slice(0, 4).map(([name, d]) => `<div class="food">${thumb(menu.find((m) => m.name === name))}<span>${h(name)}<small>${d.qty} ordered</small></span><b>${money(d.price)}</b></div>`).join(""), '<a class="link" href="${pageHref("menu")}">Edit Menu</a>')}</div>`;
  },
  orders: () => card("Orders", table(HEADS, orderRows(orders.filter((o) => (!filter || o.status === filter) && matches(o)), true))),
  payments: async () => card("Payment records", table(["Order", "Customer", "Method", "Amount", "Status"], (await paymentService.list()).data.filter((o) => (!filter || o.paid === filter) && matches(o)).map((o) => `<tr><td>#${h(o.id)}</td><td>${h(o.customer)}</td><td>${o.method}</td><td>${money(o.amount)}</td><td>${badge(o.paid)}</td></tr>`))),
  reports() {
    const list = orders.filter((o) => day(o.createdAt) >= from && day(o.createdAt) <= to);
    return `<div class="filters"><label>From <input class="input" type="date" data-date="from" value="${from}"></label><label>To <input class="input" type="date" data-date="to" value="${to}"></label></div>`
      + stats([["Orders", list.length, "receipt_long"], ["Revenue", money(sum(list)), "payments"], ["Average order", money(list.length ? sum(list) / list.length : 0), "analytics"]])
      + card("Popular food", table(["Dish", "Sold", "Sales"], sold(list).map(([n, d]) => `<tr><td>${h(n)}</td><td>${d.qty}</td><td>${money(d.value)}</td></tr>`)));
  },
  async settings() {
    rows = (await adminService.list("settings")).data;
    const fields = [["restaurantName", "Restaurant name"], ["branch", "Branch"], ["currency", "Currency"], ["contactEmail", "Contact email"]];
    return card("Restaurant and branch", `<form id="settings">${fields.map(([k, label]) => `<label class="field">${label}<input class="input" name="${k}" value="${h(rows[0][k])}" required></label>`).join("")}<button class="btn btn-primary">Save settings</button></form>`)
      + card("My account (real backend)", '<p class="text-muted">Loads GET /users/me for the signed-in user.</p><button type="button" class="btn btn-outline" data-account>Load account</button><pre id="account"></pre>');
  },
};

async function crud(name) {
  const { fields } = SECTIONS[name];
  rows = (await adminService.list(name)).data;
  const low = name === "inventory" ? rows.filter((x) => Number(x.stock) <= Number(x.minimum)) : [];
  const cell = (x, [k, , type]) => (type === "file" ? thumb(x) : type === "number" && k === "price" ? money(Number(x[k])) : h(String(x[k] ?? "")));
  return (low.length ? `<p class="note">${icon("warning")} Low stock: ${h(low.map((x) => x.name).join(", "))}</p>` : "")
    + card("All records", table([...fields.map((f) => f[1].split(",")[0]), "Actions"], rows.filter(matches).map((x) => {
      if (name === "menu") {
        return `<tr>${fields.map((f) => `<td>${cell(x, f)}</td>`).join("")}<td><div class="admin-action-row"><button type="button" class="admin-action" data-menu-view="${x.id}" aria-label="View ${h(x.name)}" title="View" data-tooltip="View">${icon("visibility")}</button><button type="button" class="admin-action" data-edit="${x.id}" aria-label="Edit ${h(x.name)}" title="Edit" data-tooltip="Edit">${icon("edit")}</button><button type="button" class="admin-action admin-action--delete" data-delete="${x.id}" aria-label="Delete ${h(x.name)}" title="Delete" data-tooltip="Delete">${icon("delete")}</button></div></td></tr>`;
      }
      return `<tr>${fields.map((f) => `<td>${cell(x, f)}</td>`).join("")}<td><div class="admin-action-row"><button type="button" class="admin-action" data-record-view="${x.id}" aria-label="View ${h(x.name)}" title="View" data-tooltip="View">${icon("visibility")}</button><button type="button" class="admin-action" data-edit="${x.id}" aria-label="Edit ${h(x.name)}" title="Edit" data-tooltip="Edit">${icon("edit")}</button><button type="button" class="admin-action admin-action--delete" data-delete="${x.id}" aria-label="Delete ${h(x.name)}" title="Delete" data-tooltip="Delete">${icon("delete")}</button></div></td></tr>`;
    })));
}

async function draw() {
  const name = route();
  try { $("body").innerHTML = SECTIONS[name] ? await crud(name) : await VIEWS[name](); }
  catch { $("body").innerHTML = '<p class="note">Couldn’t load this section. Reload the page.</p>'; }
}

async function render() {
  const name = route();
  if (name !== lastRoute) { query = filter = ""; lastRoute = name; dialog.close(); }
  $("title").textContent = NAV.find(([id]) => id === name)[1];
  document.querySelectorAll(".sidebar nav a").forEach((a) => a.classList.toggle("is-active", a.getAttribute("href") === pageHref(name)));
  const options = { orders: STATUSES, payments: ["Paid", "Pending"] }[name];
  view.innerHTML = `<div class="filters">${options || SECTIONS[name] ? '<input class="input" type="search" id="search" placeholder="Search" aria-label="Search">' : ""}
    ${options ? `<select class="input" id="filter" aria-label="Status"><option value="">All statuses</option>${options.map((s) => `<option value="${s}">${statusLabel(s)}</option>`).join("")}</select>` : ""}
    ${SECTIONS[name] ? `<button type="button" class="btn btn-primary" data-edit="new">${icon("add")}Add ${SECTIONS[name].one}</button>` : ""}</div><div id="body"><p class="text-muted">Loading…</p></div>`;
  orders = (await orderService.list()).data;
  await draw();
}

async function openForm(name, item) {
  if (name === "menu") return openMenuForm(item);
  const inputs = await Promise.all(SECTIONS[name].fields.map(async ([k, label, type = "text", opts]) => {
    const value = item[k] ?? "";
    if (opts?.from) opts = (await adminService.list(opts.from)).data.map((x) => x.name);
    if (type === "checks") return `<fieldset><legend>${label}</legend>${opts.map((o) => `<label class="checkbox"><input type="checkbox" name="${k}" value="${o}" ${value.includes(o) ? "checked" : ""}>${o}</label>`).join("")}</fieldset>`;
    const control = type === "select" ? `<select class="input" name="${k}" required>${opts.map((o) => `<option ${o === value ? "selected" : ""}>${h(o)}</option>`).join("")}</select>`
      : type === "textarea" ? `<textarea class="input" name="${k}" rows="4" required>${h(value)}</textarea>`
      : type === "file" ? `<input class="input" type="file" name="${k}" accept="image/*">`
      : `<input class="input" name="${k}" type="${type === "optional" ? "text" : type}" ${type === "number" ? 'min="0" step="0.01"' : ""} value="${h(String(value))}" ${type === "optional" ? "" : "required"}>`;
    return `<label class="field">${label}${control}</label>`;
  }));
  dialog.innerHTML = `<form id="record"><h2>${item.id ? "Edit" : "Add"} ${SECTIONS[name].one}</h2>${inputs.join("")}<div class="row"><button type="button" class="btn btn-outline" data-close>Cancel</button><button class="btn btn-primary">Save</button></div></form>`;
  dialog.showModal();
  $("record").onsubmit = async (e) => {
    e.preventDefault();
    const form = new FormData(e.target), next = { ...item };
    for (const [k, , type] of SECTIONS[name].fields) {
      if (type === "checks") next[k] = form.getAll(k);
      else if (type !== "file") next[k] = String(form.get(k)).trim();
      else if (form.get(k).size) {
        try {
          const bitmap = await createImageBitmap(form.get(k));
          const canvas = Object.assign(document.createElement("canvas"), { width: 240, height: 240 });
          const side = Math.min(bitmap.width, bitmap.height);
          canvas.getContext("2d").drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, 240, 240);
          next[k] = canvas.toDataURL("image/jpeg", 0.8);
        } catch { return showToast("That file isn't a readable image.", "error"); }
      }
    }
    done(await adminService.save(name, next), "Saved (demo)");
  };
}
function done(result, message) {
  showToast(result.ok ? message : result.error.message, result.ok ? "success" : "error");
  if (result.ok) { dialog.close(); draw(); }
}

function openMenuView(item) {
  dialog.innerHTML = `<h2>${h(item.name)}</h2>${item.image ? `<img class="menu-form-preview" src="${h(item.image)}" alt="${h(item.name)}">` : ""}
    <div class="menu-view-details"><p><span class="text-muted">Category</span><b>${h(item.category)}</b></p><p><span class="text-muted">Price</span><b>${money(Number(item.price))}</b></p><p><span class="text-muted">Available</span><b>${h(item.available)}</b></p></div>
    <button type="button" class="btn btn-outline" data-close>Close</button>`;
  dialog.showModal();
}

function openRecordView(item) {
  const fields = SECTIONS[route()].fields;
  dialog.innerHTML = `<h2>${h(item.name)}</h2><div class="menu-view-details">${fields.map(([key, label]) => `<p><span class="text-muted">${h(label.split(",")[0])}</span><b>${h(Array.isArray(item[key]) ? item[key].join(", ") : String(item[key] ?? ""))}</b></p>`).join("")}</div>
    <button type="button" class="btn btn-outline" data-close>Close</button>`;
  dialog.showModal();
}

const imageUrlValid = (url) => {
  try {
    const parsed = new URL(url);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch { return false; }
};

function preloadImage(url) {
  return new Promise((resolve) => {
    const image = new Image();
    image.onload = () => resolve(true);
    image.onerror = () => resolve(false);
    image.src = url;
  });
}

async function fileToDataUrl(file) {
  const bitmap = await createImageBitmap(file);
  const maxSide = 1200;
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d").drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  const mime = ["image/jpeg", "image/png", "image/webp"].includes(file.type) ? file.type : "image/jpeg";
  return canvas.toDataURL(mime, 0.86);
}

async function openMenuForm(item = {}) {
  const isExisting = Boolean(item.id);
  const existingImage = String(item.image ?? "");
  const existingUrl = /^https?:\/\//i.test(existingImage);
  dialog.innerHTML = `<form id="record"><h2>${isExisting ? "Edit" : "Add"} food item</h2>
    <label class="field">Name<input class="input" name="name" value="${h(String(item.name ?? ""))}" required></label>
    <label class="field">Category<select class="input" name="category" required></select></label>
    <label class="field">Price (USD)<input class="input" name="price" type="number" min="0" step="0.01" value="${h(String(item.price ?? ""))}" required></label>
    <label class="field">Available<select class="input" name="available" required><option ${item.available !== "No" ? "selected" : ""}>Yes</option><option ${item.available === "No" ? "selected" : ""}>No</option></select></label>
    <fieldset class="menu-image-field"><legend>Image</legend>
      <div class="menu-image-tabs" role="tablist" aria-label="Image source">
        <button type="button" role="tab" class="menu-image-tab ${existingUrl ? "" : "is-active"}" data-image-tab="upload" aria-selected="${existingUrl ? "false" : "true"}">Upload File</button>
        <button type="button" role="tab" class="menu-image-tab ${existingUrl ? "is-active" : ""}" data-image-tab="url" aria-selected="${existingUrl ? "true" : "false"}">Image URL</button>
      </div>
      <div class="menu-image-panel ${existingUrl ? "" : "is-active"}" data-image-panel="upload"><label class="field">Select image<input class="input" id="menu-image-file" type="file" accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"></label></div>
      <div class="menu-image-panel ${existingUrl ? "is-active" : ""}" data-image-panel="url"><label class="field">Image URL<input class="input" id="menu-image-url" type="url" placeholder="https://example.com/image.jpg" value="${existingUrl ? h(existingImage) : ""}"></label></div>
      <p class="menu-image-error" id="menu-image-error" role="alert"></p>
      <div class="menu-image-preview-wrap">${existingImage ? `<img class="menu-form-preview" id="menu-image-preview" src="${h(existingImage)}" alt="Food item preview"><button type="button" class="menu-preview-remove" id="menu-preview-remove" aria-label="Remove image" title="Remove image">${icon("close")}</button>` : `<img class="menu-form-preview" id="menu-image-preview" alt="Food item preview" hidden>`}</div>
    </fieldset>
    <div class="row"><button type="button" class="btn btn-outline" data-close>Cancel</button><button class="btn btn-primary">Save</button></div></form>`;

  const categories = (await adminService.list("categories")).data;
  const categorySelect = dialog.querySelector('[name="category"]');
  categorySelect.innerHTML = categories.map((category) => `<option ${category.name === item.category ? "selected" : ""}>${h(category.name)}</option>`).join("");
  dialog.showModal();

  let mode = existingUrl ? "url" : "upload";
  let uploadedFile = null;
  let previewImage = existingImage;
  let previewObjectUrl = "";
  let urlCheckTimer = null;
  const preview = $("menu-image-preview");
  const error = $("menu-image-error");
  const urlInput = $("menu-image-url");

  dialog.querySelectorAll("[data-image-tab]").forEach((tab) => tab.addEventListener("click", () => {
    mode = tab.dataset.imageTab;
    dialog.querySelectorAll("[data-image-tab]").forEach((x) => { x.classList.toggle("is-active", x === tab); x.setAttribute("aria-selected", String(x === tab)); });
    dialog.querySelectorAll("[data-image-panel]").forEach((panel) => panel.classList.toggle("is-active", panel.dataset.imagePanel === mode));
  }));

  $("menu-image-file").addEventListener("change", (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const allowed = ["image/jpeg", "image/png", "image/webp"].includes(file.type);
    if (!allowed) { e.target.value = ""; uploadedFile = null; error.textContent = "Please select a JPG, PNG, or WebP image."; return; }
    error.textContent = "";
    uploadedFile = file;
    if (previewObjectUrl) URL.revokeObjectURL(previewObjectUrl);
    previewObjectUrl = URL.createObjectURL(file);
    preview.src = previewObjectUrl;
    preview.hidden = false;
  });

  const checkUrl = () => {
    clearTimeout(urlCheckTimer);
    const url = urlInput.value.trim();
    if (!url) { error.textContent = ""; return; }
    if (!imageUrlValid(url)) { error.textContent = "Enter a valid HTTP or HTTPS image URL."; preview.hidden = Boolean(existingImage); if (!existingImage) preview.removeAttribute("src"); return; }
    urlCheckTimer = setTimeout(async () => {
      const valid = await preloadImage(url);
      if (urlInput.value.trim() !== url) return;
      if (valid) { error.textContent = ""; preview.src = url; preview.hidden = false; previewImage = url; }
      else { error.textContent = "This URL could not load as an image."; preview.hidden = true; }
    }, 350);
  };
  urlInput.addEventListener("input", checkUrl);

  const removePreview = $("menu-preview-remove");
  removePreview?.addEventListener("click", () => {
    previewImage = "";
    uploadedFile = null;
    $("menu-image-file").value = "";
    urlInput.value = "";
    preview.removeAttribute("src");
    preview.hidden = true;
  });

  $("record").onsubmit = async (e) => {
    e.preventDefault();
    const next = { ...item };
    const form = new FormData(e.target);
    next.name = String(form.get("name")).trim();
    next.category = String(form.get("category")).trim();
    next.price = String(form.get("price")).trim();
    next.available = String(form.get("available")).trim();

    try {
      if (mode === "upload") {
        if (uploadedFile) next.image = await fileToDataUrl(uploadedFile);
        else if (!previewImage) next.image = "";
        else next.image = existingImage;
      } else {
        const url = urlInput.value.trim();
        if (url) {
          if (!imageUrlValid(url)) { error.textContent = "Enter a valid HTTP or HTTPS image URL."; return; }
          if (!(await preloadImage(url))) { error.textContent = "This URL could not load as an image."; return; }
          next.image = url;
        } else if (!previewImage) next.image = "";
        else next.image = existingImage;
      }
    } catch { return showToast("That file isn't a readable image.", "error"); }
    done(await adminService.save("menu", next), "Saved (demo)");
  };
}

document.querySelector("main").addEventListener("click", async (e) => {
  const d = e.target.closest("button")?.dataset;
  if (!d) return;
  const name = route();
  if (d.menuView) openMenuView(rows.find((x) => x.id === Number(d.menuView)));
  if (d.recordView) openRecordView(rows.find((x) => x.id === Number(d.recordView)));
  if (d.edit) openForm(name, rows.find((x) => x.id === Number(d.edit)) ?? {});
  if (d.delete) {
    const item = rows.find((x) => x.id === Number(d.delete));
    const [other, field] = SECTIONS[name].usedBy ?? [];
    if (other && (await adminService.list(other)).data.some((x) => x[field] === item.name)) return showToast(`${item.name} is still used in ${other}.`, "error");
    dialog.innerHTML = `<h2>Delete ${h(item.name)}?</h2><p>This can't be undone.</p><div class="row"><button type="button" class="btn btn-outline" data-close>Cancel</button><button type="button" class="btn btn-primary" id="confirm">Delete</button></div>`;
    dialog.showModal();
    $("confirm").onclick = async () => done(await adminService.remove(name, item.id), "Deleted (demo)");
  }
  if (d.next) {
    const result = await orderService.advance(d.next);
    showToast(result.ok ? "Status updated (demo)" : result.error.message, result.ok ? "success" : "error");
    orders = (await orderService.list()).data; draw();
  }
  if (d.view) {
    const o = orders.find((x) => x.id === d.view);
    dialog.innerHTML = `<h2>#${h(o.id)}</h2><p>${h(o.customer)}, ${h(o.type)}</p><ul>${o.items.map((i) => `<li>${i.qty}× ${h(i.name)} ${h(i.mods)}</li>`).join("")}</ul><p>${h(o.note)}</p><p><b>Total ${money(orderTotal(o))}</b></p><button type="button" class="btn btn-outline" data-close>Close</button>`;
    dialog.showModal();
  }
  if ("account" in d) {
    const out = $("account"); out.textContent = "Loading…";
    try {
      const { userService } = await import("../../services/user.service.js");
      const result = await userService.getMe();
      out.textContent = result.ok ? JSON.stringify(result.data, null, 2) : result.error.message;
    } catch { out.textContent = "Couldn't load your account. Check the Firebase config and sign in."; }
  }
});
dialog.addEventListener("click", (e) => e.target.closest("[data-close]") && dialog.close());
view.addEventListener("input", (e) => {
  const t = e.target;
  if (t.id === "search") { query = t.value; draw(); }
  if (t.id === "filter") { filter = t.value; draw(); }
  if (t.dataset.date) { if (t.dataset.date === "from") from = t.value; else to = t.value; draw(); }
});
view.addEventListener("submit", async (e) => {
  e.preventDefault();
  done(await adminService.save("settings", { id: 1, ...Object.fromEntries(new FormData(e.target)) }), "Settings saved (demo)");
});
renderSidebar($("sidebar-root"));
orderService.onChange(async () => { orders = (await orderService.list()).data; draw(); });
render();
