import { api } from "./api.service.js";
export * from "./mock/orders.store.js";

export function getBranchDashboardSummary(branchId, { restaurantId, signal } = {}) {
  const params = new URLSearchParams();
  if (restaurantId) params.set("restaurant_id", restaurantId);
  const query = params.toString();
  return api.get(`/orders/branch/${encodeURIComponent(branchId)}/summary${query ? `?${query}` : ""}`, { signal });
}

export function getRestaurantDashboardSummary(restaurantId, { signal } = {}) {
  return api.get(
    `/orders/restaurant/${encodeURIComponent(restaurantId)}/summary`,
    { signal },
  );
}


export function getBranchOrders(branchId, { restaurantId, status, limit = 20, offset = 0, signal } = {}) {
  const params = new URLSearchParams();
  params.set("limit", String(limit));
  params.set("offset", String(offset));
  if (status) params.set("status", status);
  if (restaurantId) params.set("restaurant_id", restaurantId);
  return api.get(`/orders/branch/${encodeURIComponent(branchId)}?${params.toString()}`, { signal });
}

export function getBranchOrderDetails(branchId, orderId, { restaurantId, signal } = {}) {
  const params = new URLSearchParams();
  if (restaurantId) params.set("restaurant_id", restaurantId);
  const query = params.toString();
  return api.get(
    `/orders/branch/${encodeURIComponent(branchId)}/${encodeURIComponent(orderId)}${query ? `?${query}` : ""}`,
    { signal },
  );
}

export function getCustomerOrder(orderId, { signal, expectedUid } = {}) {
  return api.get(`/orders/${encodeURIComponent(orderId)}`, { signal, expectedUid });
}

export function updateOrderStatus(orderId, { status, note = null, signal } = {}) {
  const body = note === null || note === undefined ? { status } : { status, note };
  return api.patch(`/orders/${encodeURIComponent(orderId)}/status`, body, { signal });
}

export function createOrder(payload, { signal, expectedUid } = {}) {
  return api.post("/orders", payload, { signal, expectedUid });
}
