import { escapeHtml as h } from "../../utils/validators.js";
import { parseNumericPrice } from "../../services/catalog-client.js";

function resourceMessage(status, errorMessage, emptyMessage) {
  if (status === "loading") return '<p class="text-muted" role="status">Loading…</p>';
  if (status === "error" || status === "unavailable" || status === "forbidden") {
    const unavailableLabel = status === "unavailable" ? "API unavailable. " : "";
    return `<p class="note" role="alert">${unavailableLabel}${h(errorMessage || "This data could not be loaded.")}</p>
      ${status === "forbidden" ? "" : '<button type="button" class="btn btn-outline" data-menu-retry="true">Retry</button>'}`;
  }
  if (status === "needs_branch") {
    return `<p class="note" role="status">${h(errorMessage || "Select an accessible branch to continue.")}</p>`;
  }
  if (status === "empty") return `<p class="text-muted" role="status">${h(emptyMessage)}</p>`;
  return "";
}

function categoryTable(categories, emptyMessage) {
  const rows = categories.map((category) => `
    <tr>
      <td>${h(category.name)}</td>
      <td>${h(category.description || "—")}</td>
      <td><span class="badge">${category.isActive ? "Active" : "Inactive"}</span></td>
    </tr>
  `).join("");
  return `<div class="table-wrap"><table>
    <thead><tr><th>Category</th><th>Description</th><th>Status</th></tr></thead>
    <tbody>${rows || `<tr class="empty"><td colspan="3">${h(emptyMessage)}</td></tr>`}</tbody>
  </table></div>`;
}

function branchPrice(item, branchId) {
  if (item.branchId !== branchId) return "Not configured for this branch";
  if (item.price === null || item.price === undefined) return "Price unavailable";
  return `${item.currency ? `${h(item.currency)} ` : ""}${h(item.price)}`;
}

function branchAvailability(item, branchId) {
  if (item.branchId !== branchId || item.price === null || item.price === undefined) {
    return "Not configured";
  }
  return item.available ? "Available" : "Unavailable";
}

function menuItemTable(items, categories, branchId, canManageMenu, emptyMessage) {
  const categoryNames = new Map(categories.map((category) => [category.id, category.name]));
  const rows = items.map((item) => `
    <tr>
      <td><strong>${h(item.name)}</strong>${item.description ? `<small class="menu-item-description">${h(item.description)}</small>` : ""}</td>
      <td>${h(item.categoryName || categoryNames.get(item.categoryId) || "Category unavailable")}</td>
      <td>${branchPrice(item, branchId)}</td>
      <td>${availabilityBadge(item, branchId)}</td>
      <td><span class="badge">${item.isActive ? "Active" : "Inactive"}</span></td>
      ${canManageMenu ? `<td><button type="button" class="admin-action" data-menu-edit="${h(item.id)}" aria-label="Edit ${h(item.name)}" title="Edit"><span class="material-icons" aria-hidden="true">edit</span></button></td>` : ""}
    </tr>
  `).join("");

  return `<div class="table-wrap"><table>
    <thead><tr><th>Menu item</th><th>Category</th><th>Branch price</th><th>Branch availability</th><th>Item status</th>${canManageMenu ? "<th>Actions</th>" : ""}</tr></thead>
    <tbody>${rows || `<tr class="empty"><td colspan="${canManageMenu ? 6 : 5}">${h(emptyMessage)}</td></tr>`}</tbody>
  </table></div>`;
}

function availabilityBadge(item, branchId) {
  const status = branchAvailability(item, branchId);
  const modifier = status === "Available"
    ? " badge--ready"
    : status === "Unavailable"
      ? " badge--failed"
      : "";
  return `<span class="badge${modifier}">${status}</span>`;
}

export function renderMenuManagementHtml({
  state = {},
  restaurantName = "",
  branchName = "",
  canManageMenu = false,
  query = "",
} = {}) {
  const categories = (state.categories || []).filter((category) =>
    JSON.stringify(category).toLowerCase().includes(query.toLowerCase()),
  );
  const items = (state.items || []).filter((item) =>
    (!item.branchId || item.branchId === state.branchId) &&
    JSON.stringify(item).toLowerCase().includes(query.toLowerCase()),
  );
  const canCreate = canManageMenu && Boolean(state.branchId) &&
    state.categoriesStatus === "ready" && (state.categories || []).length > 0;

  const categoriesContent = state.categoriesStatus === "ready"
    ? categoryTable(
      categories,
      query ? "No categories match your search." : "No menu categories are available for this restaurant.",
    )
    : resourceMessage(
      state.categoriesStatus,
      state.categoriesError,
      "No menu categories are available for this restaurant.",
    );
  const itemsContent = state.itemsStatus === "ready"
    ? menuItemTable(
      items,
      state.categories || [],
      state.branchId,
      canManageMenu,
      query ? "No menu items match your search." : "No menu items are available for this branch.",
    )
    : resourceMessage(
      state.itemsStatus,
      state.itemsError,
      "No menu items are available for this branch.",
    );

  return `
    <section class="card pad menu-management">
      <div class="menu-management-head">
        <div>
          <h2>Menu Management</h2>
          <p class="text-muted text-sm">Restaurant: ${h(restaurantName || "Not selected")} · Branch: ${h(branchName || "Not selected")}</p>
        </div>
        ${canCreate ? '<button type="button" class="btn btn-primary" data-menu-create="true">Create menu item</button>' : ""}
      </div>
      <section class="menu-management-section" aria-labelledby="menu-categories-heading">
        <h3 id="menu-categories-heading">Categories</h3>
        ${categoriesContent}
      </section>
      <section class="menu-management-section" aria-labelledby="menu-items-heading">
        <h3 id="menu-items-heading">Menu items</h3>
        ${itemsContent}
      </section>
      <p class="note menu-management-note" role="note">Create/edit preview controls are shown only to restaurant-wide Admins while write permissions remain unconfirmed. Menu item mutation APIs are not confirmed; forms will not submit requests. Prices and availability are read from the selected branch's catalog response.</p>
    </section>
  `;
}

export function validateMenuItemForm({
  name = "",
  categoryId = "",
  price = "",
  available = "",
  categories = [],
} = {}) {
  const errors = {};
  if (!String(name).trim()) errors.name = "Enter a menu item name.";
  if (!categories.some((category) => String(category.id) === String(categoryId))) {
    errors.categoryId = "Choose a category from this restaurant.";
  }
  if (parseNumericPrice(String(price).trim()) === null) {
    errors.price = "Enter a valid non-negative branch price.";
  }
  if (!["true", "false"].includes(String(available))) {
    errors.available = "Choose whether this item is available at the selected branch.";
  }
  return errors;
}

export function renderMenuItemFormHtml({
  item = null,
  categories = [],
  branchName = "",
  currency = "",
} = {}) {
  const editing = Boolean(item);
  const selectedBranchItem = item?.branchId && item.price !== null && item.price !== undefined
    ? item
    : null;
  return `
    <div class="menu-management-dialog-content">
      <h2>${editing ? "Edit menu item" : "Create menu item"}</h2>
      <p class="text-muted text-sm">Restaurant and category scope are fixed to the selected restaurant. Branch: <strong>${h(branchName)}</strong></p>
      <p class="note menu-management-note" role="note">This UI-only form validates item details and branch price/availability. Saving is unavailable until a confirmed API contract and write permissions exist; no request will be sent.</p>
      <form id="menu-management-form" novalidate>
        <label class="field" for="menu-item-name">Name
          <input class="input" id="menu-item-name" name="name" value="${h(item?.name || "")}" required aria-describedby="menu-item-name-error">
          <span class="field-error" id="menu-item-name-error" aria-live="polite"></span>
        </label>
        <label class="field" for="menu-item-category">Category
          <select class="input" id="menu-item-category" name="categoryId" required aria-describedby="menu-item-category-error">
            <option value="">Select a category</option>
            ${categories.map((category) => `<option value="${h(category.id)}" ${String(category.id) === String(item?.categoryId) ? "selected" : ""}>${h(category.name)}</option>`).join("")}
          </select>
          <span class="field-error" id="menu-item-category-error" aria-live="polite"></span>
        </label>
        <label class="field" for="menu-item-price">Price at ${h(branchName)}${currency ? ` (${h(currency)})` : " (currency assigned by backend)"}
          <input class="input" id="menu-item-price" name="price" type="number" min="0" step="any" value="${selectedBranchItem?.price ?? ""}" required aria-describedby="menu-item-price-error">
          <span class="field-error" id="menu-item-price-error" aria-live="polite"></span>
        </label>
        <label class="field" for="menu-item-availability">Availability at ${h(branchName)}
          <select class="input" id="menu-item-availability" name="available" required aria-describedby="menu-item-availability-error">
            <option value="" ${selectedBranchItem ? "" : "selected"} disabled>Select availability</option>
            <option value="true" ${selectedBranchItem?.available ? "selected" : ""}>Available</option>
            <option value="false" ${selectedBranchItem && !selectedBranchItem.available ? "selected" : ""}>Unavailable</option>
          </select>
          <span class="field-error" id="menu-item-availability-error" aria-live="polite"></span>
        </label>
        <p id="menu-management-form-status" class="text-muted text-sm" role="status" aria-live="polite"></p>
        <div class="menu-management-dialog-actions">
          <button type="button" class="btn btn-outline" data-close>Cancel</button>
          <button type="submit" class="btn btn-primary">Validate details</button>
        </div>
      </form>
    </div>
  `;
}
