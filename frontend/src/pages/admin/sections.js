// Field format: [key, label, type, options]. options: array, or { from: collection }.
const open = ["status", "Status", "select", ["Open", "Closed"]];
export const SECTIONS = {
  restaurants: { one: "restaurant", fields: [["name", "Name"], ["cuisine", "Cuisine"], ["phone", "Phone", "tel"], open], usedBy: ["branches", "restaurant"] },
  branches: { one: "branch", fields: [["name", "Name"], ["restaurant", "Restaurant", "select", { from: "restaurants" }], ["address", "Address"], open], usedBy: ["tables", "branch"] },
  menu: { one: "food item", fields: [["image", "Image", "file"], ["name", "Name"], ["category", "Category", "select", { from: "categories" }], ["price", "Price (USD)", "number"], ["available", "Available", "select", ["Yes", "No"]]] },
  categories: { one: "category", fields: [["name", "Name"], ["description", "Description", "optional"]], usedBy: ["menu", "category"] },
  modifiers: { one: "modifier group", fields: [["name", "Group name"], ["options", "Options, one per line as Name: price", "textarea"], ["required", "Required", "select", ["No", "Yes"]]] },
  tables: { one: "table", fields: [["name", "Table"], ["branch", "Branch", "select", { from: "branches" }], ["seats", "Seats", "number"], ["status", "Status", "select", ["Free", "Occupied", "Reserved"]]] },
  staff: { one: "staff member", fields: [["name", "Name"], ["email", "Email", "email"], ["role", "Role", "select", ["Manager", "Cashier", "Kitchen", "Waiter"]], ["permissions", "Permissions", "checks", ["Orders", "Menu", "Staff", "Payments", "Reports"]]] },
  inventory: { one: "stock item", fields: [["name", "Item"], ["stock", "In stock", "number"], ["unit", "Unit"], ["minimum", "Low-stock level", "number"]] },
};
