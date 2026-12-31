import { addToCart } from "../../state/cart.state.js";
import { showToast } from "../common/toast.js";
import { parseNumericPrice } from "../../services/catalog-client.js";

export function bindAddToCart(container, getDish) {
  container.addEventListener("click", (event) => {
    const btn = event.target.closest("[data-add]");
    if (!btn || btn.disabled) return;
    const found = getDish(btn.dataset.add);
    if (!found) return;
    const branchId = typeof found.branchId === "string" && found.branchId.trim() ? found.branchId.trim() : null;
    const price = parseNumericPrice(found.price);
    const currency = typeof found.currency === "string" && found.currency.trim()
      ? found.currency.trim().toUpperCase() : null;
    const dish = { ...found, branchId, price, currency };
    const addOptions = { restaurantId: found.restaurantId ?? null, branchName: found.branchName ?? null };
    let result = addToCart(dish, branchId, addOptions);
    if (result === "branch-conflict" || result === "restaurant-conflict") {
      const message = result === "restaurant-conflict"
        ? "Your cart contains dishes from another restaurant. Start a new cart with this dish?"
        : "Your cart is assigned to another branch. Start a new cart with this dish?";
      if (!confirm(message)) return;
      result = addToCart(dish, branchId, {
        ...addOptions, replaceIfDifferentBranch: true, replaceIfDifferentRestaurant: true,
      });
    }
    if (result === "added") {
      showToast(branchId ? `${dish.name} added to your cart.` : `${dish.name} added. Select a branch in your cart to confirm price and availability.`);
    } else if (result === "currency-conflict") showToast("Your cart uses a different currency. Clear it before adding this dish.", "error");
    else if (result === "unavailable") showToast("This dish is unavailable at the selected branch.", "error");
    else showToast("This dish could not be added. Please refresh and try again.", "error");
  });
}
