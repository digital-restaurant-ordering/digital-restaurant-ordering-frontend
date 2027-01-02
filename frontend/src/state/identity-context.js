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

export function getCustomerUser({ firebaseUser, profile, avatarUrl } = {}) {
  const email = [profile?.email, firebaseUser?.email]
    .find((value) => typeof value === "string" && value.trim())?.trim() || "";
  const displayName = [profile?.full_name, firebaseUser?.displayName]
    .find((value) => typeof value === "string" && value.trim())?.trim()
    || email.split("@")[0]
    || "Customer";
  const initialsSource = displayName.trim();
  const parts = initialsSource.split(/[\s@._-]+/).filter(Boolean);
  const initials = ((parts[0]?.[0] || "?") + (parts[1]?.[0] || "")).toUpperCase();
  const savedAvatarUrl = typeof profile?.avatar_url === "string" ? profile.avatar_url : "";
  return { displayName, email, initials, avatarUrl: typeof avatarUrl === "string" && avatarUrl ? avatarUrl : savedAvatarUrl };
}

export function getCustomerRole({ memberships, profileStatus, membershipsStatus } = {}) {
  if (profileStatus !== "success" || membershipsStatus !== "success") return null;
  if (!Array.isArray(memberships)) return null;
  const activeMembership = memberships.find((membership) => membership?.status === "active");
  if (!activeMembership) return "Customer";
  if (typeof activeMembership.role !== "string" || !activeMembership.role.trim()) return null;
  return activeMembership.role.trim().replace(/(^|[\s_-])\w/g, (letter) => letter.toUpperCase());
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
