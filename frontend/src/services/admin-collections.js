// Maps each admin section to its service. Restaurants, menu, staff and settings have no
// confirmed endpoints and use the demo store directly (restaurant.service.js and menu.service.js are left untouched).
import { collection } from "./mock/mock-store.js";
import { branchService } from "./branch.service.js";
import { categoryService } from "./category.service.js";
import { modifierService } from "./modifier.service.js";
import { tableService } from "./table.service.js";
import { inventoryService } from "./inventory.service.js";

const COLLECTIONS = { restaurants: collection("restaurants"), menu: collection("menu"), staff: collection("staff"), settings: collection("settings"),
  branches: branchService, categories: categoryService, modifiers: modifierService, tables: tableService, inventory: inventoryService };
export const adminService = {
  list: (name) => COLLECTIONS[name].list(),
  save: (name, item) => COLLECTIONS[name].save(item),
  remove: (name, id) => COLLECTIONS[name].remove(id),
};
