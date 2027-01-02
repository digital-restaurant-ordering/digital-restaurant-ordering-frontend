export function createNotificationApi({ client } = {}) {
  async function getClient() {
    if (client) return client;
    const { api } = await import("./api.service.js");
    return api;
  }

  return {
    async list({ signal, expectedUid } = {}) {
      return (await getClient()).get("/notifications", { signal, expectedUid });
    },
    async markRead(notificationId, { signal, expectedUid } = {}) {
      const id = encodeURIComponent(String(notificationId));
      return (await getClient()).patch(`/notifications/${id}/read`, undefined, { signal, expectedUid });
    },
    async markAllRead({ signal, expectedUid } = {}) {
      return (await getClient()).patch("/notifications/read-all", undefined, { signal, expectedUid });
    },
  };
}

export const notificationService = createNotificationApi({});
