export function createUserAvatarService(apiClient) {
  return {
    /** Uploads one image in the `avatar` multipart field to POST /users/me/avatar. */
    async uploadAvatar(file, { expectedUid } = {}) {
      const body = new FormData();
      body.append("avatar", file, file.name || "profile-photo.jpg");
      const result = await apiClient.postMultipart("/users/me/avatar", body, { expectedUid });
      if (!result.ok) return result;
      return { ...result, profileResult: await apiClient.get("/users/me", { expectedUid }) };
    },
    async deleteAvatar({ expectedUid } = {}) {
      const result = await apiClient.delete("/users/me/avatar", { expectedUid });
      if (!result.ok) return result;
      return { ...result, profileResult: await apiClient.get("/users/me", { expectedUid }) };
    },
  };
}
