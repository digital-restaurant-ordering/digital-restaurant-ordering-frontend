// TODO(backend): no admin endpoints are confirmed. This stores DEMO data in localStorage.
// Replace these three functions with api.service.js calls once endpoints exist.
import { ADMIN_SEED } from "./admin.mock.js";
import { storage } from "../../utils/storage.js";

const key = (name) => `delish.admin.${name}`;
const memory = {};
const read = (name) => memory[name] ?? storage.get(key(name)) ?? structuredClone(ADMIN_SEED[name]);
function write(name, rows) {
  try { localStorage.setItem(key(name), JSON.stringify(rows)); }
  catch { return { ok: false, error: { message: "Couldn't save. Browser storage is full or blocked; try a smaller image." } }; }
  memory[name] = rows;
  return { ok: true, data: rows };
}
export const mockStore = {
  list: async (name) => ({ ok: true, data: read(name) }),
  async save(name, item) {
    const rows = [...read(name)];
    const i = rows.findIndex((x) => x.id === item.id);
    if (i < 0) rows.push({ ...item, id: Date.now() }); else rows[i] = item;
    return write(name, rows);
  },
  remove: async (name, id) => write(name, read(name).filter((x) => x.id !== id)),
};
export const collection = (name) => ({ list: () => mockStore.list(name), save: (item) => mockStore.save(name, item), remove: (id) => mockStore.remove(name, id) });
