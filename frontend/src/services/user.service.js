import { api } from "./api.service.js";

// Endpoints confirmed by the backend: POST /users/sync, GET /users/me, PATCH /users/me.
export const userService = {
  /** Links the signed-in Firebase user to the backend user. The ID token identifies the user. */
  sync: () => api.post("/users/sync"),
  getMe: () => api.get("/users/me"),
  // PATCH body fields are not documented yet; confirm with the Backend Developer before using.
  updateMe: (changes) => api.patch("/users/me", changes),
};
