import { api } from "./api.service.js";
import { createUserAvatarService } from "./user-avatar.service.js";

// User profile and membership endpoints return separate backend-owned resources.
export const userService = {
  ...createUserAvatarService(api),
  /** Links the signed-in Firebase user to the backend user. The ID token identifies the user. */
  sync: () => api.post("/users/sync"),
  getMe: (options) => api.get("/users/me", options),
  getMemberships: () => api.get("/users/me/memberships"),
  getDashboardBranches: (restaurantId) => api.get(`/restaurants/${encodeURIComponent(restaurantId)}/branches`),
  // PATCH accepts full_name and/or phone.
  updateMe: (changes) => api.patch("/users/me", changes),
};
