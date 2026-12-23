// Socket.IO client wrapper. README: don't invent production event names, so this has none.
// Agree on event names, payloads and room rules with the Backend Developer, then call onSocket("<event>", handler).
import { APP_CONFIG } from "../config/app-config.js";

const CLIENT_URL = "https://cdn.socket.io/4.7.5/socket.io.esm.min.js";
// TODO(backend): confirm the Socket.IO server URL. Assumed to share the API's origin.
const SOCKET_URL = new URL(APP_CONFIG.apiBaseUrl).origin;
let socket = null;
const listeners = new Map(); // `${event}` -> Set(handler), so one handler is never subscribed twice

/** Connect once the user is signed in. Pass the Firebase ID token for server-side verification. */
export async function connectSocket(getToken) {
  if (socket) return socket;
  try {
    const { io } = await import(CLIENT_URL);
    socket = io(SOCKET_URL, { autoConnect: false, reconnection: true, reconnectionDelayMax: 10000, auth: async (cb) => cb({ token: await getToken?.() }) });
    listeners.forEach((set, event) => set.forEach((fn) => socket.on(event, fn)));
    socket.on("connect_error", (error) => console.warn("Socket connection failed:", error.message));
    socket.connect();
    return socket;
  } catch (error) {
    console.warn("Socket.IO client could not load:", error.message);
    return null;
  }
}

/** Subscribe to an event. Returns an unsubscribe function; call it when the page is destroyed. */
export function onSocket(event, handler) {
  const set = listeners.get(event) ?? new Set();
  if (set.has(handler)) return () => {};
  set.add(handler); listeners.set(event, set);
  socket?.on(event, handler);
  return () => { set.delete(handler); socket?.off(event, handler); };
}

export function disconnectSocket() {
  socket?.disconnect();
  socket = null;
}
