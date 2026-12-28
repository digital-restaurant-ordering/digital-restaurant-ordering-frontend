import { collection } from "./mock/mock-store.js";
import { branchService } from "./branch.service.js";
import { modifierService } from "./modifier.service.js";
import { tableService } from "./table.service.js";
import { inventoryService } from "./inventory.service.js";

const COLLECTIONS = {
  restaurants: collection("restaurants"),
  menu: collection("menu"),
  staff: collection("staff"),
  settings: collection("settings"),
  branches: branchService,
  modifiers: modifierService,
  tables: tableService,
  inventory: inventoryService,
};

export const adminService = {
  list: (name) => COLLECTIONS[name].list(),
  save: (name, item) => COLLECTIONS[name].save(item),
  remove: (name, id) => COLLECTIONS[name].remove(id),
};