import { api } from "./api.service.js";
import { createCatalogApi, normalizeMenuItem, parseNumericPrice } from "./catalog-client.js";
import { MOCK_POPULAR_DISHES } from "./mock/home.mock.js";

const mockResult = (data) => new Promise((resolve) =>
  setTimeout(() => resolve({ ok: true, status: 200, data, error: null, source: "mock" }), 450));

const catalogApi = createCatalogApi({ client: api });

export { normalizeMenuItem, parseNumericPrice };
export const listMenu = (options) => catalogApi.listMenu(options);
export const getMenuItem = (id, options) => catalogApi.getMenuItem(id, options);

export const menuService = {
  list: listMenu,
  getById: getMenuItem,
  // Legacy mock helper kept isolated until unrelated consumers are migrated.
  getPopularDishes: () => mockResult(MOCK_POPULAR_DISHES),
};
