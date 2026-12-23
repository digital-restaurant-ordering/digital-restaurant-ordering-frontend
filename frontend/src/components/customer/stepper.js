const STEPS = [
  { label: "Shopping Cart", icon: "shopping_cart" },
  { label: "Checkout & Payment", icon: "credit_card" },
  { label: "Order Confirmation", icon: "task_alt" },
];

/** current: 0-based index of the active step. */
export const stepperHtml = (current) => `
  <ol class="stepper" aria-label="Order progress">
    ${STEPS.map((s, i) => `
      <li class="step-item${i === current ? " is-current" : ""}${i < current ? " is-done" : ""}"${i === current ? ' aria-current="step"' : ""}>
        <span class="material-icons">${i < current ? "check_circle" : s.icon}</span>${s.label}
      </li>`).join("")}
  </ol>`;
