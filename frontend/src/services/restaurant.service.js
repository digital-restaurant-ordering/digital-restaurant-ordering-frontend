import { api } from "./api.service.js";
import { createCatalogApi, normalizeRestaurant } from "./catalog-client.js";
import { MOCK_FEATURED_RESTAURANTS, MOCK_HERO_FEATURE } from "./mock/home.mock.js";

const mockResult = (data) => new Promise((resolve) =>
  setTimeout(() => resolve({ ok: true, status: 200, data, error: null, source: "mock" }), 350));

const catalogApi = createCatalogApi({ client: api });

export { normalizeRestaurant };
export const listRestaurants = (options) => catalogApi.listRestaurants(options);
export const getRestaurant = (id, options) => catalogApi.getRestaurant(id, options);

export const restaurantService = {
  list: listRestaurants,
  getById: getRestaurant,
  // Legacy mock helpers kept isolated until unrelated consumers are migrated.
  getFeatured: () => mockResult(MOCK_FEATURED_RESTAURANTS),
  getHeroFeature: () => mockResult(MOCK_HERO_FEATURE),
};
