export const ABA_PAYMENT_STATUS = Object.freeze({
  PENDING: "pending",
  PAID: "paid",
  FAILED: "failed",
  EXPIRED: "expired",
});

const STATUS_LABELS = {
  [ABA_PAYMENT_STATUS.PENDING]: "Pending confirmation",
  [ABA_PAYMENT_STATUS.PAID]: "Paid",
  [ABA_PAYMENT_STATUS.FAILED]: "Payment failed",
  [ABA_PAYMENT_STATUS.EXPIRED]: "Payment expired",
};

export function getPaymentStatusLabel(status) {
  return STATUS_LABELS[status] ?? "Pending confirmation";
}

/**
 * Payment provider abstraction for ABA Bank Cambodia.
 * Intentionally disabled until official ABA merchant credentials and backend
 * payment/callback endpoints are implemented and verified.
 */
export function createAbaPaymentService() {
  return {
    provider: "ABA Bank Cambodia",
    getCapabilities() {
      return {
        configured: false,
        provider: "ABA Bank Cambodia",
        supportedStatuses: Object.values(ABA_PAYMENT_STATUS),
        message: "Awaiting ABA Bank Cambodia merchant credentials and backend payment verification endpoints.",
      };
    },
    async initiatePayment({ orderId } = {}) {
      return {
        ok: false,
        status: 501,
        paymentStatus: ABA_PAYMENT_STATUS.PENDING,
        orderId: orderId ?? null,
        error: {
          message: "ABA Bank Cambodia payment initiation is not yet configured on the backend.",
          status: 501,
        },
      };
    },
    async getPaymentStatus({ orderId } = {}) {
      return {
        ok: false,
        status: 501,
        paymentStatus: ABA_PAYMENT_STATUS.PENDING,
        orderId: orderId ?? null,
        error: {
          message: "ABA Bank Cambodia payment status verification is not yet configured on the backend.",
          status: 501,
        },
      };
    },
  };
}

export const abaPaymentService = createAbaPaymentService();
