const fail = (status, message, details = null) => ({ ok: false, status, data: null, error: { message, status, details } });

export function createApiClient({
  baseUrl,
  getToken,
  getCurrentUid = () => null,
  fetchImpl = (...args) => fetch(...args),
}) {
  async function request(path, { method = "GET", body, auth = true, signal, expectedUid, multipart = false } = {}) {
    const headers = { Accept: "application/json" };
    if (body !== undefined && !multipart) headers["Content-Type"] = "application/json";

    if (auth) {
      const identityChanged = () => fail(409,
        "The signed-in account changed. Continue checkout with the account that owns this order.");
      if (expectedUid !== undefined && (!expectedUid || getCurrentUid() !== expectedUid)) {
        return identityChanged();
      }

      let token;
      try { token = await getToken(expectedUid); }
      catch {
        if (expectedUid !== undefined && getCurrentUid() !== expectedUid) return identityChanged();
        return fail(401, "You need to sign in to continue.");
      }
      if (expectedUid !== undefined && getCurrentUid() !== expectedUid) return identityChanged();
      if (!token) return fail(401, "You need to sign in to continue.");
      headers.Authorization = `Bearer ${token}`;
    }

    let response;
    try {
      response = await fetchImpl(`${baseUrl}${path}`, {
        method, headers, signal,
        body: body !== undefined ? (multipart ? body : JSON.stringify(body)) : undefined,
      });
    } catch (error) {
      if (error?.name === "AbortError" || signal?.aborted) {
        return { ok: false, status: 0, aborted: true, data: null, error: { message: "Request aborted.", status: 0, details: null } };
      }
      return fail(0, "Can't reach the server. Check your connection and try again.");
    }

    let payload;
    try { payload = await parseBody(response); }
    catch { return fail(response.status || 0, "Unable to read the server response."); }
    if (!response.ok) {
      return fail(response.status, payload?.message || payload?.error || `Request failed (${response.status}).`, payload);
    }
    return { ok: true, status: response.status, data: payload, error: null };
  }

  return {
    get: (path, options) => request(path, { ...options, method: "GET" }),
    post: (path, body, options) => request(path, { ...options, method: "POST", body }),
    patch: (path, body, options) => request(path, { ...options, method: "PATCH", body }),
    postMultipart: (path, body, options) => request(path, { ...options, method: "POST", body, multipart: true }),
    delete: (path, options) => request(path, { ...options, method: "DELETE" }),
  };
}

async function parseBody(response) {
  if (response.status === 204) return null;
  const text = await response.text();
  if (!text) return null;
  try { return JSON.parse(text); } catch { return text; }
}
