// MOCK DATA, for UI development only. Not real backend data.
// Replace with real API calls once the Backend Developer confirms the endpoints and
// response fields for restaurants and menu items. Image files are not included yet:
// drop them into public/images/ with these names and they appear automatically.
export const MOCK_FEATURED_RESTAURANTS = [
  { id: "mock-osteria-bella", name: "Osteria Bella", cuisine: "Italian • Wood-Fired Pizza • Pasta", rating: 4.9, etaMinutes: "20–30 min", deliveryFee: 0, currency: "USD", image: "public/images/restaurant-osteria-bella.jpg" },
  { id: "mock-sakura-izakaya", name: "Sakura Izakaya", cuisine: "Japanese • Sushi • Ramen", rating: 4.8, etaMinutes: "25–35 min", deliveryFee: 0.99, currency: "USD", image: "public/images/restaurant-sakura-izakaya.jpg" },
  { id: "mock-verde-kitchen", name: "Verde Kitchen", cuisine: "Mediterranean • Bowls • Salads", rating: 4.7, etaMinutes: "15–25 min", deliveryFee: 0, currency: "USD", image: "public/images/restaurant-verde-kitchen.jpg" },
  { id: "mock-ember-burger-house", name: "Ember Burger House", cuisine: "American • Burgers • Grill", rating: 4.6, etaMinutes: "20–30 min", deliveryFee: 1.49, currency: "USD", image: "public/images/restaurant-ember-burger-house.jpg" },
];

export const MOCK_POPULAR_DISHES = [
  { id: "mock-margherita", branchId: "mock-osteria-bella", name: "Margherita Napoletana", description: "Wood-fired crust with San Marzano tomato, fresh mozzarella and basil.", price: 16.5, currency: "USD", rating: 4.9, available: true, image: "public/images/dish-margherita.jpg" },
  { id: "mock-tagliatelle", branchId: "mock-osteria-bella", name: "Truffle Tagliatelle", description: "Handmade ribbon pasta in a creamy black truffle and parmesan sauce.", price: 21, currency: "USD", rating: 4.8, available: true, image: "public/images/dish-tagliatelle.jpg" },
  { id: "mock-teriyaki-salmon", branchId: "mock-osteria-bella", name: "Teriyaki Salmon Bowl", description: "Glazed salmon over sushi rice with edamame, pickled ginger and sesame.", price: 19.5, currency: "USD", rating: 4.8, available: true, image: "public/images/dish-salmon-bowl.jpg" },
  { id: "mock-tiramisu", branchId: "mock-osteria-bella", name: "Espresso Tiramisu", description: "Mascarpone cream layered with espresso-soaked ladyfingers and cocoa.", price: 9.5, currency: "USD", rating: 4.9, available: true, image: "public/images/dish-tiramisu.jpg" },
];

export const MOCK_HERO_FEATURE = {
  name: "Osteria Bella",
  detail: "Artisan Italian • 4.9 rating • 20% off your first order",
  image: "public/images/hero.jpg",
};
