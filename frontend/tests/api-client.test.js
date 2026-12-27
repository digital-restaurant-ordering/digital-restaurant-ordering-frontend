import test from "node:test";
import assert from "node:assert/strict";
import { createApiClient } from "../src/services/api-client.js";

test("returns the standard failure result when Firebase token retrieval fails", async () => {
  const api = createApiClient({ baseUrl: "https://api.test", getToken: async () => { throw new Error("sensitive token error"); } });
  assert.deepEqual(await api.get("/private"), {
    ok: false, status: 401, data: null,
    error: { message: "You need to sign in to continue.", status: 401, details: null },
  });
});

test("returns the standard network failure result when fetch rejects", async () => {
  const api = createApiClient({ baseUrl: "https://api.test", getToken: async () => "token", fetchImpl: async () => { throw new Error("network"); } });
  const result = await api.get("/private");
  assert.equal(result.ok, false);
  assert.equal(result.status, 0);
  assert.equal(result.data, null);
  assert.equal(result.error.message, "Can't reach the server. Check your connection and try again.");
});

test("returns the standard failure result when response body reading rejects", async () => {
  const api = createApiClient({
    baseUrl: "https://api.test", getToken: async () => "token",
    fetchImpl: async () => ({ ok: true, status: 200, text: async () => { throw new Error("body read failed"); } }),
  });
  assert.deepEqual(await api.get("/private"), {
    ok: false, status: 200, data: null,
    error: { message: "Unable to read the server response.", status: 200, details: null },
  });
});
