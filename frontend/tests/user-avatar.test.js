import test from "node:test";
import assert from "node:assert/strict";
import { createApiClient } from "../src/services/api-client.js";
import { createUserAvatarService } from "../src/services/user-avatar.service.js";
import { avatarFileValidationError } from "../src/utils/avatar-validation.js";

const UID = "firebase-user-1";
const BASE_URL = "https://api.example.test/api/v1";
const profile = { id: "profile-1", avatar_url: "https://cdn.example.test/avatar.jpg" };

function createService(fetchImpl) {
  const api = createApiClient({
    baseUrl: BASE_URL,
    getToken: async (expectedUid) => {
      assert.equal(expectedUid, UID);
      return "firebase-id-token";
    },
    getCurrentUid: () => UID,
    fetchImpl,
  });
  return createUserAvatarService(api);
}

function jsonResponse(status, payload) {
  return { ok: status >= 200 && status < 300, status, text: async () => JSON.stringify(payload) };
}

test("avatar upload sends the avatar multipart field with current-user auth and refreshes profile", async () => {
  const requests = [];
  const service = createService(async (url, options) => {
    requests.push({ url, options });
    return jsonResponse(200, { success: true, user: profile });
  });

  const result = await service.uploadAvatar(new File(["image bytes"], "portrait.png", { type: "image/png" }), { expectedUid: UID });

  assert.equal(result.ok, true);
  assert.equal(requests.length, 2);
  const [upload, refresh] = requests;
  assert.equal(upload.url, `${BASE_URL}/users/me/avatar`);
  assert.equal(upload.options.method, "POST");
  assert.equal(upload.options.headers.Authorization, "Bearer firebase-id-token");
  assert.equal(upload.options.headers["Content-Type"], undefined);
  assert.deepEqual([...upload.options.body.keys()], ["avatar"]);
  assert.equal(upload.options.body.get("avatar").name, "portrait.png");
  assert.equal(refresh.url, `${BASE_URL}/users/me`);
  assert.equal(refresh.options.method, "GET");
  assert.equal(refresh.options.headers.Authorization, "Bearer firebase-id-token");
  assert.deepEqual(result.profileResult.data.user, profile);
});

test("avatar deletion uses the authenticated endpoint and refreshes profile", async () => {
  const requests = [];
  const service = createService(async (url, options) => {
    requests.push({ url, options });
    return jsonResponse(200, { success: true, user: { ...profile, avatar_url: null } });
  });

  const result = await service.deleteAvatar({ expectedUid: UID });

  assert.equal(result.ok, true);
  assert.equal(requests.length, 2);
  assert.equal(requests[0].url, `${BASE_URL}/users/me/avatar`);
  assert.equal(requests[0].options.method, "DELETE");
  assert.equal(requests[0].options.headers.Authorization, "Bearer firebase-id-token");
  assert.equal(requests[1].url, `${BASE_URL}/users/me`);
  assert.equal(requests[1].options.method, "GET");
  assert.deepEqual(result.profileResult.data.user, { ...profile, avatar_url: null });
});

test("upload errors preserve API error feedback and do not request a profile refresh", async () => {
  let fetchCalls = 0;
  const service = createService(async () => {
    fetchCalls += 1;
    return jsonResponse(401, { message: "Your session has expired." });
  });

  const result = await service.uploadAvatar(new File(["image bytes"], "portrait.jpg", { type: "image/jpeg" }), { expectedUid: UID });

  assert.equal(result.ok, false);
  assert.equal(result.status, 401);
  assert.equal(result.error.message, "Your session has expired.");
  assert.equal(fetchCalls, 1);
});

test("avatar file validation accepts supported formats up to 5 MB and rejects invalid types or sizes", () => {
  for (const type of ["image/jpeg", "image/png", "image/webp"]) {
    assert.equal(avatarFileValidationError({ type, size: 5 * 1024 * 1024 }), "");
  }
  assert.match(avatarFileValidationError({ type: "image/gif", size: 100 }), /JPEG, PNG, or WebP/);
  assert.match(avatarFileValidationError({ type: "image/png", size: 5 * 1024 * 1024 + 1 }), /no larger than 5 MB/);
  assert.match(avatarFileValidationError(null), /JPEG, PNG, or WebP/);
});
