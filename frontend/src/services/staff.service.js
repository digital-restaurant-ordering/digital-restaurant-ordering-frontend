import { api } from "./api.service.js";

const staffPath = (restaurantId, membershipId = "") =>
  `/restaurants/${encodeURIComponent(String(restaurantId ?? ""))}/staff${membershipId ? `/${encodeURIComponent(String(membershipId))}` : ""}`;

export const listStaff = (restaurantId, options = {}) =>
  api.get(staffPath(restaurantId), options);

export const addStaff = (restaurantId, { email, role, branch_id }) =>
  api.post(staffPath(restaurantId), { email, role, branch_id });

export const updateStaff = (restaurantId, membershipId, patch) =>
  api.patch(staffPath(restaurantId, membershipId), patch);

export const deactivateStaff = (restaurantId, membershipId) =>
  api.delete(staffPath(restaurantId, membershipId));
