import test from "node:test";
import assert from "node:assert/strict";
import { authState, isCurrentFirebaseUser, setFirebaseUser } from "../src/state/auth.state.js";
import { getCustomerRole, getCustomerUser, getDashboardRestaurants, getInitialDashboardRestaurantId, hasDashboardMembership, hasRestaurantWideAdminMembership, hasUnscopedManagerMembership, readDashboardBranches, readIdentityContext } from "../src/state/identity-context.js";

test("parses the user and memberships from their separate API response envelopes", () => {
  const user = { id: "db-user", full_name: "Pat" };
  const memberships = [{ id: "membership-1", restaurant_id: "restaurant-1", branch_id: null, role: "admin", status: "active" }];
  assert.deepEqual(readIdentityContext(
    { ok: true, data: { success: true, user } },
    { ok: true, data: { success: true, memberships } },
  ), { profile: user, memberships });
});

test("customer navbar identity uses the profile name and falls back to the email local part", () => {
  assert.deepEqual(getCustomerUser({
    firebaseUser: { displayName: "Firebase Name", email: "pat@example.test" },
    profile: { full_name: "Pat Profile", email: "pat@example.test" },
  }), { displayName: "Pat Profile", email: "pat@example.test", initials: "PP", avatarUrl: "" });
  assert.deepEqual(getCustomerUser({
    firebaseUser: { email: "pat.lee@example.test" },
    profile: null,
  }), { displayName: "pat.lee", email: "pat.lee@example.test", initials: "PL", avatarUrl: "" });
  assert.equal(getCustomerUser({
    firebaseUser: { uid: "user-a", email: "pat@example.test" },
    avatarUrl: "data:image/jpeg;base64,AA==",
  }).avatarUrl, "data:image/jpeg;base64,AA==");
  assert.equal(getCustomerUser({
    firebaseUser: { uid: "user-a", email: "pat@example.test" },
    profile: { avatar_url: "https://images.example.test/pat.jpg" },
  }).avatarUrl, "https://images.example.test/pat.jpg");
});

test("customer role is withheld until both resources succeed and uses only active memberships", () => {
  const memberships = [
    { role: "server", status: "inactive" },
    { role: "manager", status: "active" },
  ];
  assert.equal(getCustomerRole({ memberships, profileStatus: "loading", membershipsStatus: "success" }), null);
  assert.equal(getCustomerRole({ memberships, profileStatus: "success", membershipsStatus: "error" }), null);
  assert.equal(getCustomerRole({ memberships, profileStatus: "success", membershipsStatus: "success" }), "Manager");
  assert.equal(getCustomerRole({ memberships: [], profileStatus: "success", membershipsStatus: "success" }), "Customer");
});

test("switching Firebase accounts clears the previous user's profile and memberships", () => {
  setFirebaseUser({ uid: "user-a" });
  authState.set({ profile: { id: "profile-a" }, avatarUrl: "data:image/jpeg;base64,AA==", memberships: [{ id: "membership-a" }] });
  setFirebaseUser({ uid: "user-b" });
  assert.equal(authState.get().profile, null);
  assert.equal(authState.get().avatarUrl, null);
  assert.deepEqual(authState.get().memberships, []);
  assert.equal(isCurrentFirebaseUser("user-a"), false);
  assert.equal(isCurrentFirebaseUser("user-b"), true);
});

test("a stale user's asynchronous result can be detected before state is written", () => {
  setFirebaseUser({ uid: "user-a" });
  const requestUid = authState.get().firebaseUser.uid;
  setFirebaseUser({ uid: "user-b" });
  assert.equal(isCurrentFirebaseUser(requestUid), false);
});

test("dashboard eligibility requires an active restaurant-wide Admin or branch-assigned Manager", () => {
  assert.equal(hasDashboardMembership([{ role: "manager", branch_id: "branch-a", status: "active" }]), true);
  assert.equal(hasDashboardMembership([{ role: "manager", branch_id: "branch-b", status: "active" }]), true);
  assert.equal(hasDashboardMembership([{ role: "manager", branch_id: null, status: "active" }]), false);
  assert.equal(hasDashboardMembership([{ role: "manager", branch_id: "branch-a", status: "inactive" }]), false);
  assert.equal(hasDashboardMembership([{ role: "admin", branch_id: null, status: "active" }]), true);
  assert.equal(hasDashboardMembership([{ role: "admin", branch_id: "branch-a", status: "active" }]), false);
  for (const role of ["customer", "cashier", "server", "cook", "driver"]) {
    assert.equal(hasDashboardMembership([{ role, branch_id: "branch-a", status: "active" }]), false);
  }
});

test("dashboard restaurant choices include only distinct restaurants with eligible memberships", () => {
  assert.deepEqual(getDashboardRestaurants([
    { restaurant_id: "r1", restaurant_name: "One", role: "admin", branch_id: null, status: "active" },
    { restaurant_id: "r1", restaurant_name: "One", role: "admin", branch_id: null, status: "active" },
    { restaurant_id: "r2", restaurant_name: "Two", role: "manager", branch_id: "b2", status: "active" },
    { restaurant_id: "r2", restaurant_name: "Two", role: "manager", branch_id: "b3", status: "active" },
    { restaurant_id: "r3", restaurant_name: "Three", role: "manager", branch_id: null, status: "active" },
    { restaurant_id: "r4", restaurant_name: "Four", role: "cashier", branch_id: "b4", status: "active" },
    { restaurant_id: "r5", restaurant_name: "Five", role: "manager", branch_id: "b5", status: "inactive" },
  ]), [{ id: "r1", name: "One" }, { id: "r2", name: "Two" }]);
});

test("initial restaurant scope accepts a saved restaurant only when current memberships authorize it", () => {
  const memberships = [
    { restaurant_id: "restaurant-b", restaurant_name: "Restaurant B", role: "manager", branch_id: "branch-b", status: "active" },
  ];
  assert.equal(getInitialDashboardRestaurantId(memberships, {
    uid: "previous-user",
    restaurantId: "restaurant-a",
    branchId: "branch-a",
  }), "restaurant-b");
  assert.equal(getInitialDashboardRestaurantId(memberships, {
    uid: "current-user",
    restaurantId: "restaurant-b",
    branchId: "branch-b",
  }), "restaurant-b");
});

test("dashboard branch responses fail closed and only include valid branches for the selected restaurant", () => {
  assert.equal(readDashboardBranches({ ok: false, status: 403, data: null }, "r1"), null);
  assert.equal(readDashboardBranches({ ok: true, data: { success: true } }, "r1"), null);
  assert.deepEqual(readDashboardBranches({
    ok: true,
    data: {
      success: true,
      branches: [
        { id: "b1", name: "One", restaurant_id: "r1" },
        { id: "b2", name: "Wrong restaurant", restaurant_id: "r2" },
        { id: "b3", name: null, restaurant_id: "r1" },
        null,
      ],
    },
  }, "r1"), [{ id: "b1", name: "One", restaurant_id: "r1" }]);
});

test("only an active restaurant-wide Admin may have an empty branch list", () => {
  const memberships = [
    { restaurant_id: "r1", role: "admin", branch_id: null, status: "active" },
    { restaurant_id: "r2", role: "admin", branch_id: "b2", status: "active" },
  ];
  assert.equal(hasRestaurantWideAdminMembership(memberships, "r1"), true);
  assert.equal(hasRestaurantWideAdminMembership(memberships, "r2"), false);
  assert.equal(hasRestaurantWideAdminMembership(memberships, "r3"), false);
});

test("active Manager memberships without a branch are flagged for review", () => {
  assert.equal(hasUnscopedManagerMembership([{ role: "manager", branch_id: null, status: "active" }]), true);
  assert.equal(hasUnscopedManagerMembership([{ role: "manager", branch_id: "branch-a", status: "active" }]), false);
  assert.equal(hasUnscopedManagerMembership([{ role: "manager", branch_id: null, status: "inactive" }]), false);
});
