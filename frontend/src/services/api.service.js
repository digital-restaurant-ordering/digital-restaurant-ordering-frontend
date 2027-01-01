import { APP_CONFIG } from "../config/app-config.js";
import { getCurrentFirebaseUid, getIdToken } from "./auth.service.js";
import { createApiClient } from "./api-client.js";

/**
 * Centralized HTTP client. Always resolves to a consistent shape:
 *   { ok: boolean, status: number, data: any | null, error: { message, status, details } | null }
 * It never throws, so callers branch on `ok`.
 * Protected requests get `Authorization: Bearer <Firebase ID token>`.
 * Response bodies are returned exactly as the backend sends them (no invented fields).
 */
export const api = createApiClient({
  baseUrl: APP_CONFIG.apiBaseUrl,
  getToken: getIdToken,
  getCurrentUid: getCurrentFirebaseUid,
});
