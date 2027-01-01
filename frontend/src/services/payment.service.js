const PAYMENT_METHODS = new Set(["aba_qr", "qr_payment", "cash"]);

function encodeId(value) {
  return encodeURIComponent(String(value));
}

function paginationParams({ limit = 20, offset = 0 } = {}) {
  const params = new URLSearchParams();
  params.set("limit", String(limit));
  params.set("offset", String(offset));
  return `?${params.toString()}`;
}

export function createPaymentApi({ client }) {
  async function getClient() {
    if (client) return client;
    const { api } = await import("./api.service.js");
    return api;
  }

  return {
    async recordPayment(orderId, { paymentMethod, transactionReference = null, signal, expectedUid } = {}) {
      if (!PAYMENT_METHODS.has(paymentMethod)) {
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
      return (await getClient()).post(`/payments/orders/${encodeId(orderId)}`, body, { signal, expectedUid });
    },

    async listBranchOrders(branchId, { limit = 20, offset = 0, signal } = {}) {
      return (await getClient()).get(
        `/payments/branch/${encodeId(branchId)}/orders${paginationParams({ limit, offset })}`,
        { signal },
      );
    },

    async listPendingOrders(branchId, { limit = 20, offset = 0, signal } = {}) {
      return (await getClient()).get(
        `/payments/branch/${encodeId(branchId)}/pending-orders${paginationParams({ limit, offset })}`,
        { signal },
      );
    },

    async confirmPayment(paymentId, { verificationMethod, note = null, transactionReference = null, signal } = {}) {
      const body = { verification_method: verificationMethod };
      if (note !== null && note !== undefined) body.note = note;
      if (transactionReference !== null && transactionReference !== undefined) {
        body.transaction_reference = transactionReference;
      }
      return (await getClient()).post(`/payments/${encodeId(paymentId)}/confirm`, body, { signal });
    },

    async rejectPayment(paymentId, { reason, signal } = {}) {
      return (await getClient()).post(`/payments/${encodeId(paymentId)}/reject`, { reason }, { signal });
    },

    async refundPayment(paymentId, { reason, signal } = {}) {
      return (await getClient()).post(`/payments/${encodeId(paymentId)}/refund`, { reason }, { signal });
    },

    list(branchId, options) {
      return this.listBranchOrders(branchId, options);
    },
    createPayment(orderId, options) {
      return this.recordPayment(orderId, options);
    },
    confirm(paymentId, options) {
      return this.confirmPayment(paymentId, options);
    },
    reject(paymentId, options) {
      return this.rejectPayment(paymentId, options);
    },
    refund(paymentId, options) {
      return this.refundPayment(paymentId, options);
    },
  };
}

export const paymentService = createPaymentApi({});
