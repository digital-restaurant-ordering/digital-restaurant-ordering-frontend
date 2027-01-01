export const DASHBOARD_SCOPE_KEY = "delish.admin.scope";

function getBrowserStorage(name) {
  try {
    return globalThis[name];
  } catch {
    return null;
  }
}

export function readDashboardScope(uid, {
  sessionStore = getBrowserStorage("sessionStorage"),
  legacyStore = getBrowserStorage("localStorage"),
} = {}) {
  try {
    legacyStore?.removeItem(DASHBOARD_SCOPE_KEY);
  } catch {
    // Ignore storage errors.
  }

  if (!uid || !sessionStore) return null;

  try {
    const raw = sessionStore.getItem(DASHBOARD_SCOPE_KEY);
    if (!raw) return null;

    const parsed = JSON.parse(raw);
    if (
      parsed?.uid !== uid
      || typeof parsed.restaurantId !== "string"
      || typeof parsed.branchId !== "string"
    ) {
      sessionStore.removeItem(DASHBOARD_SCOPE_KEY);
      return null;
    }

    return parsed;
  } catch {
    try {
      sessionStore.removeItem(DASHBOARD_SCOPE_KEY);
    } catch {
      // Ignore storage errors.
    }
    return null;
  }
}

export function saveDashboardScope(uid, restaurantId, branchId, {
  sessionStore = getBrowserStorage("sessionStorage"),
} = {}) {
  if (!uid || !sessionStore) return;
  try {
    sessionStore.setItem(
      DASHBOARD_SCOPE_KEY,
      JSON.stringify({ uid, restaurantId, branchId }),
    );
  } catch {
    // Ignore storage errors.
  }
}

export function clearDashboardScope({
  sessionStore = getBrowserStorage("sessionStorage"),
  legacyStore = getBrowserStorage("localStorage"),
} = {}) {
  for (const storage of [sessionStore, legacyStore]) {
    try {
      storage?.removeItem(DASHBOARD_SCOPE_KEY);
    } catch {
      // Ignore storage errors.
    }
  }
}

export function getMembershipAuthorizedBranches(memberships, restaurantId, branches) {
  if (!Array.isArray(memberships) || !Array.isArray(branches)) return [];

  const activeMemberships = memberships.filter((membership) =>
    membership?.status === "active"
      && membership.restaurant_id === restaurantId);
  const restaurantAdmin = activeMemberships.some((membership) =>
    String(membership.role).trim().toLowerCase() === "admin"
      && membership.branch_id === null);

  if (restaurantAdmin) return branches;

  const managerBranchIds = new Set(activeMemberships
    .filter((membership) =>
      String(membership.role).trim().toLowerCase() === "manager"
        && typeof membership.branch_id === "string"
        && membership.branch_id.length > 0)
    .map((membership) => membership.branch_id));

  return branches.filter((branch) => managerBranchIds.has(branch.id));
}

export function subscribeToDashboardIdentity(authStore, uid, onIdentityChange) {
  return authStore.subscribe((state) => {
    if (state.firebaseUser?.uid === uid) return;
    onIdentityChange(state.firebaseUser ?? null);
  });
}
