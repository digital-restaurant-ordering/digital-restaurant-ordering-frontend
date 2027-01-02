import { createStore } from "./app.state.js";

// firebaseUser: Firebase user object | null
// profile: response data of GET /users/me (shape owned by the backend)
// ready: true once Firebase has reported the initial auth state
export const authState = createStore({
  firebaseUser: null,
  profile: null,
  avatarUrl: null,
  memberships: [],
  profileStatus: "idle",
  membershipsStatus: "idle",
  ready: false,
});

/** Replace Firebase identity and discard data loaded for a different account. */
export function setFirebaseUser(firebaseUser) {
  const current = authState.get();
  const changed = (current.firebaseUser?.uid ?? null) !== (firebaseUser?.uid ?? null);
  authState.set({
    firebaseUser,
    profile: changed ? null : current.profile,
    avatarUrl: changed ? null : current.avatarUrl,
    memberships: changed ? [] : current.memberships,
    profileStatus: changed ? "idle" : current.profileStatus,
    membershipsStatus: changed ? "idle" : current.membershipsStatus,
    ready: true,
  });
}

export function isCurrentFirebaseUser(uid) {
  return Boolean(uid) && authState.get().firebaseUser?.uid === uid;
}
