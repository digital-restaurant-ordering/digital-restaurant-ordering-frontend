import { api } from "./api.service.js";
import { createCatalogApi, normalizeBranch } from "./catalog-client.js";
// Staff CRUD remains on the existing demo-backed admin collection. Customer discovery uses the public API.
import { collection } from "./mock/mock-store.js";

const catalogApi = createCatalogApi({ client: api });

export { normalizeBranch };
export const listPublicBranches = (restaurantId, options) => catalogApi.listPublicBranches(restaurantId, options);
export const branchService = collection("branches");
