// MOCK DATA for UI development. Not backend data; field names are placeholders.
const o = (id, customer, type, status, mins, items, note = "") => ({ id, customer, type, status, mins, items, note });
const i = (name, qty, price, mods = "") => ({ name, qty, price, mods });
export const MOCK_ORDERS = [
  o("ORD-4823", "Liam Vance", "Dine-in, table 7", "placed", 3, [i("Black Truffle Tagliatelle", 1, 22, "Extra parmigiano")]),
  o("ORD-4822", "Sofia Alvarez", "Delivery", "accepted", 5, [i("Truffle Margherita Pizza", 2, 18.5, "Well done crust"), i("Espresso Tiramisu", 1, 10.5)], "No basil on 1 pizza."),
  o("ORD-4821", "Elena Rostova", "Delivery", "preparing", 12, [i("Herb Ribeye", 2, 21.25, "Medium rare")], "Pack greens separately."),
  o("ORD-4820", "Daniel Chen", "Delivery", "ready", 18, [i("Black Truffle Tagliatelle", 1, 22, "Extra black pepper")]),
  o("ORD-4819", "Maya Sok", "Pickup", "preparing", 15, [i("Truffle Margherita Pizza", 1, 18.5, "Gluten-free crust")]),
];
export const MOCK_WEEKLY_SALES = [["Mon", 4100], ["Tue", 4600], ["Wed", 5200], ["Thu", 4900], ["Fri", 6300], ["Sat", 7400], ["Sun", 6400]];
// Completed demo orders over the past week, for the chart and reports.
for (let n = 0; n < 24; n++) {
  const base = MOCK_ORDERS[n % 5];
  MOCK_ORDERS.push({ ...base, id: `ORD-${4818 - n}`, status: "completed", mins: (n % 7) * 1440 + 60 + n });
}
