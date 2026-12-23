import { createStore } from "./app.state.js";

// firebaseUser: Firebase user object | null
// profile: response data of GET /users/me (shape owned by the backend)
// ready: true once Firebase has reported the initial auth state
export const authState = createStore({ firebaseUser: null, profile: null, ready: false });
