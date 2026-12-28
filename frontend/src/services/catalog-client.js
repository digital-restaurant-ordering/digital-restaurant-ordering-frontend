/**
 * Pure, Node-testable public catalog client and response normalizers.
 * Matches backend contracts in /api/v1/{restaurants,categories,menu}.
 * Does not invent ratings, cuisine, prep times, or fees.
 */

/** Safely parse PostgreSQL NUMERIC strings (or numbers) into non-negative numbers. */
export function parseNumericPrice(value) {
  if (value === null || value === undefined || value === "") return null;
  const parsed = typeof value === "number" ? value : Number(String(value).trim());
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
}

export function normalizeRestaurant(row) {
  if (!row || typeof row !== "object") return null;
  return {
    id: row.id ?? "",
    name: typeof row.name === "string" ? row.name : "",
    description: typeof row.description === "string" ? row.description : "",
    status: row.status ?? null,
    image: typeof row.image_url === "string" && row.image_url.trim() ? row.image_url.trim() : null,
    createdAt: row.created_at ?? null,
    updatedAt: row.updated_at ?? null,
  };
}

export function normalizeCategory(row) {
  if (!row || typeof row !== "object") return null;
  return {
    id: row.id ?? "",
    restaurantId: row.restaurant_id ?? null,
    name: typeof row.name === "string" ? row.name : "",
    description: typeof row.description === "string" ? row.description : "",
    sortOrder: Number.isInteger(row.sort_order) ? row.sort_order : 0,
    isActive: row.is_active === true,
  };
}

export function normalizeBranch(row) {
  if (!row || typeof row !== "object") return null;
  return {
    id: row.id ?? "",
    restaurantId: row.restaurant_id ?? null,
    name: typeof row.name === "string" ? row.name : "",
    address: typeof row.address === "string" ? row.address : "",
  };
}

export function normalizeMenuItem(row) {
  if (!row || typeof row !== "object") return null;
  const branchId = typeof row.branch_id === "string" && row.branch_id.trim() ? row.branch_id.trim() : null;
  const price = branchId ? parseNumericPrice(row.price) : null;
  const currency = branchId && typeof row.currency === "string" && row.currency.trim()
    ? row.currency.trim().toUpperCase()
    : null;
  const available = Boolean(branchId && price !== null && row.is_available === true);

  return {
    id: row.id ?? "",
    categoryId: row.category_id ?? null,
    categoryName: typeof row.category_name === "string" ? row.category_name : "",
    name: typeof row.name === "string" ? row.name : "",
    description: typeof row.description === "string" ? row.description : "",
    image: typeof row.image_url === "string" && row.image_url.trim() ? row.image_url.trim() : null,
    branchId,
    price,
    currency,
    available,
    isActive: row.is_active === true,
  };
}

export function createCatalogApi({ client }) {
  return {
    async listRestaurants({ signal } = {}) {
      const result = await client.get("/restaurants", { auth: false, signal });
      if (!result.ok) return result;
      const rows = Array.isArray(result.data?.restaurants) ? result.data.restaurants : [];
      return { ...result, data: rows.map(normalizeRestaurant).filter(Boolean) };
    },
    async getRestaurant(id, { signal } = {}) {
      const result = await client.get(`/restaurants/${encodeURIComponent(id)}`, { auth: false, signal });
      if (!result.ok) return result;
      return { ...result, data: normalizeRestaurant(result.data?.restaurant) };
    },
    async listPublicBranches(restaurantId, { signal } = {}) {
      const result = await client.get(
        `/restaurants/${encodeURIComponent(String(restaurantId ?? ""))}/public-branches`,
        { auth: false, signal },
      );
      if (!result.ok) return result;
      const rows = Array.isArray(result.data?.branches) ? result.data.branches : [];
      return { ...result, data: rows.map(normalizeBranch).filter(Boolean) };
    },

    async listCategories(restaurantId, { branchId, signal } = {}) {
      const params = new URLSearchParams({
        restaurant_id: String(restaurantId ?? ""),
      });

      if (branchId) {
        params.set("branch_id", branchId);
      }

      const result = await client.get(
        `/categories?${params.toString()}`,
        { auth: true, signal },
      );

      if (!result.ok) return result;

      const rows = Array.isArray(result.data?.categories)
        ? result.data.categories
        : [];

      return { ...result, data: rows.map(normalizeCategory).filter(Boolean) };
    },
    
    async createCategory({ restaurantId, name, description, sortOrder = 0 } = {}) {
      const result = await client.post("/categories", {
        restaurant_id: restaurantId,
        name,
        description: description ?? null,
        sort_order: sortOrder,
      }, { auth: true });

      if (!result.ok) return result;

      return {
        ...result,
        data: normalizeCategory(result.data?.category),
      };
    },

    async listMenu({ restaurantId, branchId, categoryId, signal } = {}) {
      const params = new URLSearchParams();
      if (restaurantId) params.set("restaurant_id", String(restaurantId));
      if (branchId) params.set("branch_id", String(branchId));
      if (categoryId) params.set("category_id", String(categoryId));
      const result = await client.get(`/menu?${params.toString()}`, { auth: false, signal });
      if (!result.ok) return result;
      const rows = Array.isArray(result.data?.items) ? result.data.items : [];
      return { ...result, data: rows.map(normalizeMenuItem).filter(Boolean) };
    },
    async getMenuItem(id, { branchId, signal } = {}) {
      const params = new URLSearchParams();
      if (branchId) params.set("branch_id", String(branchId));
      const query = params.toString();
      const result = await client.get(
        `/menu/${encodeURIComponent(id)}${query ? `?${query}` : ""}`,
        { auth: false, signal },
      );
      if (!result.ok) return result;
      return { ...result, data: normalizeMenuItem(result.data?.item) };
    },
  };
}
