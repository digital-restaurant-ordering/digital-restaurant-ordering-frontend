// DEMO DATA only. Not from your database.
const r = (keys, ...rows) => rows.map((v, n) => ({ id: n + 1, ...Object.fromEntries(keys.split(" ").map((k, i) => [k, v[i]])) }));
export const ADMIN_SEED = {
  restaurants: r("name cuisine phone status", ["Osteria Bella", "Italian", "012 000 111", "Open"]),
  branches: r("name restaurant address status", ["Downtown", "Osteria Bella", "Street 1", "Open"]),
  categories: r("name description", ["Pizza", ""], ["Pasta", ""], ["Mains", ""], ["Dessert", ""]),
  menu: r("name category price available image", ["Truffle Margherita Pizza", "Pizza", 18.5, "Yes", ""], ["Black Truffle Tagliatelle", "Pasta", 22, "Yes", ""], ["Herb Ribeye", "Mains", 21.25, "Yes", ""], ["Espresso Tiramisu", "Dessert", 10.5, "Yes", ""]),
  modifiers: r("name options required", ["Crust", "Thin: 0\nGluten-free: 2", "No"]),
  tables: r("name branch seats status", ["Table 4", "Downtown", 2, "Free"], ["Table 7", "Downtown", 4, "Occupied"]),
  staff: r("name email role permissions", ["Sample Manager", "manager@example.com", "Manager", ["Orders", "Menu", "Reports"]]),
  inventory: r("name stock unit minimum", ["Mozzarella", 4, "kg", 5], ["Flour", 30, "kg", 10]),
  settings: [{ id: 1, restaurantName: "Osteria Bella", branch: "Downtown", currency: "USD", contactEmail: "admin@example.com" }],
};
