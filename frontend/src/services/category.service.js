import { api } from "./api.service.js";
import { createCatalogApi, normalizeCategory } from "./catalog-client.js";

const catalogApi = createCatalogApi({ client: api });

export { normalizeCategory };

export const listCategories = (restaurantId, options) =>
  catalogApi.listCategories(restaurantId, options);

export const createCategory = (category) =>
  catalogApi.createCategory(category);