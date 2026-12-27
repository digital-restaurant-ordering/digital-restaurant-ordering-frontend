import { api } from "./api.service.js";
import { createCatalogApi, normalizeCategory } from "./catalog-client.js";
// TODO(backend): admin category write endpoints still demo-backed in admin-collections.js.
import { collection } from "./mock/mock-store.js";

const catalogApi = createCatalogApi({ client: api });

export { normalizeCategory };
export const listCategories = (restaurantId, options) => catalogApi.listCategories(restaurantId, options);

export const categoryService = collection("categories");
