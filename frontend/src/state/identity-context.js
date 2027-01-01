/** Read the verified user and membership resources from the API client wrapper. */
export function readIdentityContext(profileResult, membershipResult) {
  if (!profileResult?.ok) throw new Error(profileResult?.error?.message || "Could not load the account profile.");
  if (!membershipResult?.ok) throw new Error(membershipResult?.error?.message || "Could not load account memberships.");

  const profile = profileResult.data?.user;
  const memberships = membershipResult.data?.memberships;
  if (!profile || !Array.isArray(memberships)) {
    throw new Error("The server returned an incomplete account profile.");
  }
  return { profile, memberships };
}

/** Dashboard entry requires a restaurant-wide Admin or branch-assigned Manager membership. */
export function hasDashboardMembership(memberships) {
  return Array.isArray(memberships) && memberships.some((membership) => {
    if (membership?.status !== "active") return false;
    const role = typeof membership.role === "string" ? membership.role.trim().toLowerCase() : "";
    if (role === "admin") return membership.branch_id === null;
    return role === "manager" && typeof membership.branch_id === "string" && membership.branch_id.length > 0;
  });
}

/** Distinct restaurants with an active, eligible dashboard membership. */
export function getDashboardRestaurants(memberships) {
  if (!Array.isArray(memberships)) return [];
  const restaurants = new Map();
  for (const membership of memberships) {
    if (membership?.status !== "active") continue;
    const role = typeof membership.role === "string" ? membership.role.trim().toLowerCase() : "";
    const eligible = (role === "admin" && membership.branch_id === null)
      || (role === "manager" && typeof membership.branch_id === "string" && membership.branch_id.length > 0);
    if (!eligible || typeof membership.restaurant_id !== "string" || !membership.restaurant_id) continue;
    restaurants.set(membership.restaurant_id, {
      id: membership.restaurant_id,
      name: membership.restaurant_name || membership.restaurant_id,
    });
  }
  return [...restaurants.values()].sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
}

export function getInitialDashboardRestaurantId(memberships, savedScope) {
  const restaurants = getDashboardRestaurants(memberships);
  return restaurants.some((restaurant) => restaurant.id === savedScope?.restaurantId)
    ? savedScope.restaurantId
    : restaurants.find((restaurant) =>
      hasRestaurantWideAdminMembership(memberships, restaurant.id),
    )?.id ?? restaurants[0]?.id ?? "";
}

/** Validate and scope the dashboard branch response before it enters UI state. */
export function readDashboardBranches(result, restaurantId) {
  if (!result?.ok || result.data?.success !== true || !Array.isArray(result.data.branches)) {
    return null;
  }

  return result.data.branches.filter((branch) =>
    branch
      && typeof branch.id === "string"
      && typeof branch.name === "string"
      && branch.restaurant_id === restaurantId);
}

export function hasRestaurantWideAdminMembership(memberships, restaurantId) {
  return Array.isArray(memberships) && memberships.some((membership) =>
    membership?.status === "active"
      && membership.restaurant_id === restaurantId
      && String(membership.role).toLowerCase() === "admin"
      && membership.branch_id === null);
}

export function hasUnscopedManagerMembership(memberships) {
  return Array.isArray(memberships) && memberships.some((membership) =>
    membership?.status === "active"
      && String(membership.role).toLowerCase() === "manager"
      && membership.branch_id === null);
}
