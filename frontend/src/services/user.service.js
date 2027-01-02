import { api } from "./api.service.js";

// User profile and membership endpoints return separate backend-owned resources.
export const userService = {
  /** Links the signed-in Firebase user to the backend user. The ID token identifies the user. */
  sync: () => api.post("/users/sync"),
  getMe: () => api.get("/users/me"),
  getMemberships: () => api.get("/users/me/memberships"),
  getDashboardBranches: (restaurantId) => api.get(`/restaurants/${encodeURIComponent(restaurantId)}/branches`),
  // PATCH accepts full_name and/or phone.
  updateMe: (changes) => api.patch("/users/me", changes),
  /** Placeholder until the backend avatar upload endpoint and request contract are confirmed. */
  uploadAvatar(file) {
    void file;
    throw new Error("Avatar upload endpoint not configured yet");
  },
};
