// TODO(backend): kitchen status endpoints aren't confirmed. Uses the demo order store for now.
import { orderService } from "./order.service.js";
export const kitchenService = { list: orderService.list, advance: orderService.advance, reset: orderService.reset, onChange: orderService.onChange };
