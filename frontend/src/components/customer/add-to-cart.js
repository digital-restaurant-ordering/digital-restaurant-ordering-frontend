import { addToCart } from "../../state/cart.state.js";
import { showToast } from "../common/toast.js";
import { parseNumericPrice } from "../../services/catalog-client.js";

/** Wires every [data-add] button inside `container` to the cart safely. */
export function bindAddToCart(container, getDish) {
  container.addEventListener("click", (event) => {
    const btn = event.target.closest("[data-add]");
    if (!btn || btn.disabled) return;
    const found = getDish(btn.dataset.add);
    if (!found) return;

    const branchId = typeof found.branchId === "string" && found.branchId.trim() ? found.branchId.trim() : null;
    const price = parseNumericPrice(found.price);
    if (!branchId || price === null) {
      showToast("Select a branch for pricing before adding this dish.", "error");
      return;
    }

    const currency = typeof found.currency === "string" && found.currency.trim()
      ? found.currency.trim().toUpperCase()
      : "USD";
    const dish = { ...found, branchId, price, currency };
    const addOptions = { restaurantId: found.restaurantId ?? null, branchName: found.branchName ?? null };
    let result = addToCart(dish, branchId, addOptions);
    if (result === "branch-conflict") {
      if (!confirm("Your cart has items from another branch. Start a new cart with this dish?")) return;
      result = addToCart(dish, branchId, { ...addOptions, replaceIfDifferentBranch: true });
    }
    if (result === "added") showToast(`${dish.name} added to your cart.`);
    if (result === "currency-conflict") showToast("Your cart uses a different currency. Check out or clear it first.", "error");
    if (result === "unavailable") showToast("This dish is unavailable right now.", "error");
  });
}
