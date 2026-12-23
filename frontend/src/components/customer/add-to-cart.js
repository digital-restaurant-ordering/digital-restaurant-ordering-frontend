import { addToCart } from "../../state/cart.state.js";
import { showToast } from "../common/toast.js";
import { MOCK_BRANCH, MOCK_CURRENCY } from "../../services/mock-data.js"; // TODO: use the branch selected by the customer

/** Wires every [data-add] button inside `container` to the cart. */
export function bindAddToCart(container, getDish) {
  container.addEventListener("click", (event) => {
    const btn = event.target.closest("[data-add]");
    if (!btn) return;
    const found = getDish(btn.dataset.add);
    if (!found) return;
    const dish = { ...found, currency: found.currency || MOCK_CURRENCY };
    let result = addToCart(dish, MOCK_BRANCH.id);
    if (result === "branch-conflict") {
      if (!confirm("Your cart has items from another branch. Start a new cart with this dish?")) return;
      result = addToCart(dish, MOCK_BRANCH.id, { replaceIfDifferentBranch: true });
    }
    if (result === "added") showToast(`${dish.name} added to your cart.`);
    if (result === "currency-conflict") showToast("Your cart uses a different currency. Check out or clear it first.", "error");
    if (result === "unavailable") showToast("This dish is unavailable right now.", "error");
  });
}
