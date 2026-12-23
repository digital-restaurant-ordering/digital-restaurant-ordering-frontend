/**
 * MOCK DATA: for UI development only.
 * The restaurant/menu endpoints are not confirmed with the Backend Developer yet,
 * so nothing here represents a real API contract. When the endpoints exist, replace
 * the fetch* functions below with calls through api.service.js (restaurant.service.js,
 * menu.service.js) and delete this file. `image: null` renders a placeholder;
 * put real photos in public/images/ and set the path here.
 */
export const MOCK_BRANCH = { id: "mock-branch-1", name: "Osteria Bella — Downtown Branch" };

export const MOCK_CATEGORIES = ["Pizza", "Pasta", "Main Dishes", "Desserts", "Drinks"];

const RESTAURANTS = [
  { id: "r1", name: "Osteria Bella", cuisine: "Italian • Wood-Fired Pizza • Pasta", rating: 4.9, prepTime: "20–30 min", fee: 0, image: null },
  { id: "r2", name: "Sakura Izakaya", cuisine: "Japanese • Sushi • Ramen", rating: 4.8, prepTime: "25–35 min", fee: 0.99, image: null },
  { id: "r3", name: "Verde Kitchen", cuisine: "Mediterranean • Salads • Bowls", rating: 4.7, prepTime: "15–25 min", fee: 0, image: null },
  { id: "r4", name: "Ember Burger House", cuisine: "American • Burgers • Grill", rating: 4.6, prepTime: "20–30 min", fee: 1.49, image: null },
];

const DISHES = [
  { id: "d1", name: "Truffle Margherita Pizza", category: "Pizza", price: 18.5, rating: 4.9, available: true, image: "public/images/dish-truffle-margherita.jpg", description: "San Marzano tomato, fior di latte and fresh basil on a blistered wood-fired crust." },
  { id: "d2", name: "Black Truffle Tagliatelle", category: "Pasta", price: 22, rating: 4.8, available: true, image: "public/images/dish-black-truffle-tagliatelle.jpg", description: "Handmade ribbon pasta tossed in a silky black truffle cream and aged parmigiano." },
  { id: "d3", name: "Charred Cedar Salmon Bowl", category: "Main Dishes", price: 24.5, rating: 4.7, available: true, image: null, description: "Cedar-charred salmon over herbed rice with seasonal greens and citrus glaze." },
  { id: "d4", name: "Wood-Fired Herb Ribeye", orderNames: ["Herb Ribeye"], category: "Main Dishes", price: 32, rating: 4.8, available: true, image: "public/images/dish-herb-ribeye.jpg", description: "Grilled ribeye finished with rosemary garlic butter and charred greens." },
  { id: "d5", name: "Spicy Calabrese Diavola", category: "Pizza", price: 19, rating: 4.7, available: false, image: null, description: "Spicy salami, chili honey and mozzarella on our slow-proofed dough." },
  { id: "d6", name: "Classic Espresso Tiramisu", orderNames: ["Espresso Tiramisu"], category: "Desserts", price: 10.5, rating: 4.9, available: true, image: "public/images/dish-espresso-tiramisu.jpg", description: "Mascarpone cream layered with espresso-soaked savoiardi and cocoa." },
  { id: "d7", name: "Blood Orange Spritz", category: "Drinks", price: 9, rating: 4.6, available: true, image: null, description: "Sparkling blood orange, rosemary and a splash of bitter citrus." },
  { id: "d8", name: "Garlic Pesto Linguine", category: "Pasta", price: 17, rating: 4.5, available: true, image: null, description: "Linguine in basil pesto with roasted garlic and toasted pine nuts." },
];

export const MOCK_CURRENCY = "USD";
export const MOCK_HERO = { title: "Osteria Bella — Featured Kitchen", subtitle: "Artisan Italian • 15% off first order", image: null };

export function findDishByOrderName(name) {
  return DISHES.find((dish) => dish.name === name || dish.orderNames?.includes(name));
}

export async function fetchFeaturedRestaurants() { return RESTAURANTS; }
export async function fetchDishes() { return DISHES; }
export async function fetchPopularDishes() { return DISHES.filter((d) => d.available).slice(0, 4); }
