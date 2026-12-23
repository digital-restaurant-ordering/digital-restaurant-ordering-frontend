import { MOCK_POPULAR_DISHES } from "./mock/home.mock.js";

// TODO(backend): no menu endpoint is confirmed yet. Returns MOCK data (see restaurant.service.js).
const mockResult = (data) => new Promise((resolve) =>
  setTimeout(() => resolve({ ok: true, status: 200, data, error: null, source: "mock" }), 450));

export const menuService = {
  getPopularDishes: () => mockResult(MOCK_POPULAR_DISHES),
};
