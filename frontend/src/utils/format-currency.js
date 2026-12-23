// Formats a single-currency amount. Never add amounts of different currencies together.
export function formatCurrency(amount, currency = "USD") {
  const digits = currency === "KHR" ? 0 : 2;
  return new Intl.NumberFormat("en-US", { style: "currency", currency, minimumFractionDigits: digits, maximumFractionDigits: digits }).format(amount);
}
