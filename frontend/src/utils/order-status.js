// Backend status values and their frontend labels (README section 9.3).
export const STATUS_LABEL = { placed: "Order Placed", accepted: "Accepted", preparing: "Preparing", ready: "Ready", completed: "Completed", canceled: "Canceled", refunded: "Refunded" };
export const statusLabel = (status) => STATUS_LABEL[status] ?? status;
