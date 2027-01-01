import test from "node:test";
import assert from "node:assert/strict";
import { createStore } from "../src/state/app.state.js";
import { getInitialDashboardRestaurantId } from "../src/state/identity-context.js";
import { createPaymentsController } from "../src/pages/admin/payments-controller.js";
import {
  clearDashboardScope,
  DASHBOARD_SCOPE_KEY,
  getMembershipAuthorizedBranches,
  readDashboardScope,
  saveDashboardScope,
  subscribeToDashboardIdentity,
} from "../src/state/dashboard-scope.js";

function createStorage(initial = {}) {
  const values = new Map(Object.entries(initial));
  return {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, String(value)),
    removeItem: (key) => values.delete(key),
    has: (key) => values.has(key),
  };
}

const delishScope = {
  uid: "manager-a-uid",
  restaurantId: "restaurant-a",
  branchId: "branch-a",
};
const sakuraMemberships = [{
  restaurant_id: "restaurant-b",
  branch_id: "branch-b",
  role: "manager",
  status: "active",
}];
const branches = [
  { id: "branch-a", restaurant_id: "restaurant-a", name: "Branch A" },
  { id: "branch-b", restaurant_id: "restaurant-b", name: "Branch B" },
  { id: "branch-c", restaurant_id: "restaurant-b", name: "Branch C" },
];

test("account switching discards the previous manager's scope and loads Payments for the new assignment", async () => {
  const sessionStore = createStorage({
    [DASHBOARD_SCOPE_KEY]: JSON.stringify(delishScope),
  });
  const legacyStore = createStorage({
    [DASHBOARD_SCOPE_KEY]: JSON.stringify(delishScope),
  });
  const savedScope = readDashboardScope("manager-b-uid", {
    sessionStore,
    legacyStore,
  });

  assert.equal(savedScope, null);
  assert.equal(sessionStore.has(DASHBOARD_SCOPE_KEY), false);
  assert.equal(legacyStore.has(DASHBOARD_SCOPE_KEY), false);

  const restaurantId = getInitialDashboardRestaurantId(sakuraMemberships, savedScope);
  assert.equal(restaurantId, "restaurant-b");
  const authorizedBranches = getMembershipAuthorizedBranches(
    sakuraMemberships,
    restaurantId,
    branches.filter((branch) => branch.restaurant_id === restaurantId),
  );
  assert.deepEqual(authorizedBranches.map((branch) => branch.id), ["branch-b"]);

  const requests = [];
  const paymentsController = createPaymentsController({
    listBranchOrders: async (branchId) => {
      requests.push(branchId);
      return {
        ok: true,
        status: 200,
        data: {
          success: true,
          orders: [],
          pagination: { total: 0 },
        },
      };
    },
  });

  await paymentsController.ensureLoaded({
    branchId: "branch-b",
    restaurantId,
    accessibleBranches: authorizedBranches,
    memberships: sakuraMemberships,
  });

  assert.deepEqual(requests, ["branch-b"]);
});

test("dashboard identity subscription invalidates the previous account's in-memory scope", () => {
  const authStore = createStore({ firebaseUser: { uid: delishScope.uid } });
  const changes = [];
  const unsubscribe = subscribeToDashboardIdentity(authStore, delishScope.uid, (user) => {
    changes.push(user?.uid ?? null);
  });

  authStore.set({ firebaseUser: { uid: delishScope.uid } });
  assert.deepEqual(changes, []);
  authStore.set({ firebaseUser: { uid: "sakura-manager-uid" } });
  authStore.set({ firebaseUser: null });
  unsubscribe();

  assert.deepEqual(changes, ["sakura-manager-uid", null]);
});

test("a Manager cannot select another branch returned for the same restaurant", () => {
  const authorized = getMembershipAuthorizedBranches(
    sakuraMemberships,
    "restaurant-b",
    branches.filter((branch) => branch.restaurant_id === "restaurant-b"),
  );
  assert.deepEqual(authorized.map((branch) => branch.id), ["branch-b"]);
});

test("a restaurant-wide Admin keeps all branches returned for their authorized restaurant", () => {
  const adminBranches = getMembershipAuthorizedBranches(
    [{
      restaurant_id: "restaurant-b",
      branch_id: null,
      role: "admin",
      status: "active",
    }],
    "restaurant-b",
    branches.filter((branch) => branch.restaurant_id === "restaurant-b"),
  );
  assert.deepEqual(adminBranches.map((branch) => branch.id), [
    "branch-b",
    "branch-c",
  ]);
});

test("scope storage is removed on logout", () => {
  const sessionStore = createStorage();
  const legacyStore = createStorage();
  saveDashboardScope("manager-b-uid", "restaurant-b", "branch-b", {
    sessionStore,
  });
  legacyStore.setItem(DASHBOARD_SCOPE_KEY, JSON.stringify(delishScope));

  clearDashboardScope({ sessionStore, legacyStore });

  assert.equal(sessionStore.has(DASHBOARD_SCOPE_KEY), false);
  assert.equal(legacyStore.has(DASHBOARD_SCOPE_KEY), false);
});
