// TODO(backend): no order endpoint is confirmed. Uses MOCK data kept in localStorage
// so admin and kitchen stay in sync. Replace the bodies with api.service.js calls later.
import { MOCK_ORDERS, MOCK_WEEKLY_SALES } from "./orders.mock.js";
import { storage } from "../../utils/storage.js";

const KEY = "delish.mockOrders.v3";
const ok = (data) => ({ ok: true, status: 200, data, error: null, source: "mock" });
const seed = () => MOCK_ORDERS.map(({ mins, ...o }) => ({ ...o, createdAt: Date.now() - mins * 60000 }));
let memory = null; // fallback when storage is unavailable
const read = () => storage.get(KEY) ?? (memory ??= seed());
const write = (orders) => { memory = orders; storage.set(KEY, orders); };

export const NEXT_STATUS = { placed: "accepted", accepted: "preparing", preparing: "ready", ready: "completed" };
export const orderTotal = (o) => o.items.reduce((sum, i) => sum + i.qty * i.price, 0);

export const orderService = {
  list: async () => ok(read()),
  weeklySales: async () => ok(MOCK_WEEKLY_SALES),
  async advance(id) {
    const orders = read();
    const order = orders.find((o) => o.id === id);
    if (!order || !NEXT_STATUS[order.status]) return { ok: false, status: 404, data: null, error: { message: "Order can't be updated." } };
    order.status = NEXT_STATUS[order.status];
    write(orders);
    return ok(order);
  },
  reset: async () => { write(seed()); return ok(read()); },
  onChange: (callback) => window.addEventListener("storage", (e) => e.key === KEY && callback()),
};
