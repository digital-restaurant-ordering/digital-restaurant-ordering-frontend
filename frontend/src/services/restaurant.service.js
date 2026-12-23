import { MOCK_FEATURED_RESTAURANTS, MOCK_HERO_FEATURE } from "./mock/home.mock.js";

// TODO(backend): no restaurant endpoint is confirmed yet. These functions return MOCK data
// in the same { ok, status, data, error } shape as api.service.js, so swapping in the real
// call (api.get(...)) later will not change the pages.
const mockResult = (data) => new Promise((resolve) =>
  setTimeout(() => resolve({ ok: true, status: 200, data, error: null, source: "mock" }), 350));

export const restaurantService = {
  getFeatured: () => mockResult(MOCK_FEATURED_RESTAURANTS),
  getHeroFeature: () => mockResult(MOCK_HERO_FEATURE),
};
