// TODO(backend): no inventory endpoints are confirmed. Demo-backed through services/mock.
import { collection } from "./mock/mock-store.js";
export const inventoryService = collection("inventory");
