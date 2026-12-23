// TODO(backend): no category endpoints are confirmed. Demo-backed through services/mock.
import { collection } from "./mock/mock-store.js";
export const categoryService = collection("categories");
