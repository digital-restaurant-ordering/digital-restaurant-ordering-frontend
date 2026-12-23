import { APP_CONFIG } from "../config/app-config.js";
import { getIdToken } from "./auth.service.js";

/**
 * Centralized HTTP client. Always resolves to a consistent shape:
 *   { ok: boolean, status: number, data: any | null, error: { message, status, details } | null }
 * It never throws, so callers branch on `ok`.
 * Protected requests get `Authorization: Bearer <Firebase ID token>`.
 * Response bodies are returned exactly as the backend sends them (no invented fields).
 */
async function request(path, { method = "GET", body, auth = true, signal } = {}) {
  const headers = { Accept: "application/json" };
  if (body !== undefined) headers["Content-Type"] = "application/json";

  if (auth) {
    const token = await getIdToken();
    if (!token) return fail(401, "You need to sign in to continue.");
    headers.Authorization = `Bearer ${token}`;
  }

  let response;
  try {
    response = await fetch(`${APP_CONFIG.apiBaseUrl}${path}`, {
      method, headers, signal,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    return fail(0, "Can't reach the server. Check your connection and try again.");
  }

  const payload = await parseBody(response);
  if (!response.ok) {
    return fail(response.status, payload?.message || payload?.error || `Request failed (${response.status}).`, payload);
  }
  return { ok: true, status: response.status, data: payload, error: null };
}

async function parseBody(response) {
  if (response.status === 204) return null;
  const text = await response.text();
  if (!text) return null;
  try { return JSON.parse(text); } catch { return text; }
}

const fail = (status, message, details = null) => ({ ok: false, status, data: null, error: { message, status, details } });

export const api = {
  get: (path, options) => request(path, { ...options, method: "GET" }),
  post: (path, body, options) => request(path, { ...options, method: "POST", body }),
  patch: (path, body, options) => request(path, { ...options, method: "PATCH", body }),
  delete: (path, options) => request(path, { ...options, method: "DELETE" }),
};
