export const ABA_PAYMENT_STATUS = Object.freeze({
  PENDING: "pending",
  PAID: "paid",
  FAILED: "failed",
  REFUNDED: "refunded",
});

const STATUS_LABELS = {
  [ABA_PAYMENT_STATUS.PENDING]: "Pending confirmation",
  [ABA_PAYMENT_STATUS.PAID]: "Paid",
  [ABA_PAYMENT_STATUS.FAILED]: "Payment failed",
  [ABA_PAYMENT_STATUS.REFUNDED]: "Refunded",
};

export function getPaymentStatusLabel(status) {
  return STATUS_LABELS[status] ?? "Pending confirmation";
}

export function createAbaPaymentService({ client } = {}) {
  async function getClient() {
    if (client) return client;
    const { api } = await import("./api.service.js");
    return api;
  }

  return {
    provider: "ABA Bank Cambodia",
    async getSharedAbaQr({ signal } = {}) {
      return (await getClient()).get("/payments/aba-qr", { auth: false, signal });
    },
    getCapabilities() {
      return {
        configured: false,
        provider: "ABA Bank Cambodia",
        supportedStatuses: Object.values(ABA_PAYMENT_STATUS),
        message: "Retrieve the shared platform ABA QR before recording a payment.",
      };
    },
    async initiatePayment({ orderId, paymentMethod = "aba_qr", transactionReference = null, signal } = {}) {
      if (!["aba_qr", "qr_payment", "cash"].includes(paymentMethod)) {
        return {
          ok: false,
          status: 400,
          data: null,
          error: {
            message: "payment_method must be aba_qr, qr_payment, or cash.",
            status: 400,
            details: null,
          },
        };
      }
      const body = { payment_method: paymentMethod };
      if (paymentMethod !== "cash"
        && typeof transactionReference === "string"
        && transactionReference.trim()) {
        body.transaction_reference = transactionReference.trim();
      }
      return (await getClient()).post(`/payments/orders/${encodeURIComponent(String(orderId))}`, body, { signal });
    },
    createPayment(options) {
      return this.initiatePayment(options);
    },
  };
}

export const abaPaymentService = createAbaPaymentService();
