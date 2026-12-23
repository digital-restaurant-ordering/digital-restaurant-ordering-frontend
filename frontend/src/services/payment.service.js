// TODO(backend): no payment endpoints are confirmed. Demo records are derived from the demo orders.
// Payment status is separate from order status (README 9.3); here it's only a placeholder rule.
import { orderService, orderTotal } from "./order.service.js";

const method = (order) => (Number(order.id.slice(-1)) % 2 ? "Card" : "Cash");
export const paymentService = {
  async list() {
    const { data } = await orderService.list();
    return { ok: true, source: "mock", data: data.map((o) => ({ ...o, method: method(o), amount: orderTotal(o), paid: o.status === "completed" ? "Paid" : "Pending" })) };
  },
};
