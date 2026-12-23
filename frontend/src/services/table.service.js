// TODO(backend): no table endpoints are confirmed. Demo-backed through services/mock.
import { collection } from "./mock/mock-store.js";
export const tableService = collection("tables");
