import { APP_CONFIG } from "../config/app-config.js";

const SOCKET_URL = new URL(APP_CONFIG.apiBaseUrl).origin;
const CLIENT_SCRIPT = new URL("/socket.io/socket.io.js", SOCKET_URL).href;
let socket = null;
let clientReady = null;
const listeners = new Map();
const joinedBranches = new Map();
const joinedOrders = new Map();

function loadClient() {
  if (typeof window.io === "function") return Promise.resolve(window.io);
  if (clientReady) return clientReady;
  clientReady = new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = CLIENT_SCRIPT;
    script.async = true;
    script.onload = () => typeof window.io === "function"
      ? resolve(window.io)
      : reject(new Error("Socket.IO client unavailable."));
    script.onerror = () => reject(new Error("Socket.IO client unavailable."));
    document.head.append(script);
  }).catch((error) => {
    clientReady = null;
    throw error;
  });
  return clientReady;
}

/** Connect using the Socket.IO client served by the configured API origin. */
export async function connectSocket(getToken) {
  if (socket) return socket;
  try {
    const io = await loadClient();
    if (socket) return socket;
    socket = io(SOCKET_URL, {
      autoConnect: false,
      reconnection: true,
      reconnectionDelayMax: 10000,
      auth: async (callback) => {
        try { callback({ token: await getToken?.() }); }
        catch { callback({ token: null }); }
      },
    });
    listeners.forEach((set, event) => set.forEach((handler) => socket.on(event, handler)));
    socket.on("connect_error", () => console.warn("Realtime connection unavailable."));
    socket.on("connect", () => {
      joinedBranches.forEach((restaurantId, branchId) => {
        emitWithAck("branch:join", { branchId, restaurantId });
      });
      joinedOrders.forEach((orderId) => {
        emitWithAck("order:join", { orderId });
      });
    });
    socket.connect();
    return socket;
  } catch {
    console.warn("Realtime client unavailable.");
    return null;
  }
}

export function onSocket(event, handler) {
  const set = listeners.get(event) ?? new Set();
  if (set.has(handler)) return () => {};
  set.add(handler);
  listeners.set(event, set);
  socket?.on(event, handler);
  return () => {
    set.delete(handler);
    socket?.off(event, handler);
    if (!set.size) listeners.delete(event);
  };
}

function emitWithAck(event, payload) {
  return new Promise((resolve) => {
    if (!socket?.connected) return resolve({ success: false });
    socket.timeout(5000).emit(event, payload, (error, result) => resolve(error ? { success: false } : result));
  });
}

export async function joinBranchRoom(branchId, restaurantId) {
  if (typeof branchId !== "string" || !branchId) return false;
  // Keep the authorized selection as desired state so reconnects can rejoin it.
  joinedBranches.set(branchId, restaurantId);
  const result = await emitWithAck("branch:join", { branchId, restaurantId });
  return result?.success === true;
}

export async function leaveBranchRoom(branchId) {
  if (!branchId || !joinedBranches.has(branchId)) return;
  joinedBranches.delete(branchId);
  await emitWithAck("branch:leave", { branchId });
}

export async function joinOrderRoom(orderId) {
  if (typeof orderId !== "string" || !orderId) return false;
  joinedOrders.set(orderId, true);
  const result = await emitWithAck("order:join", { orderId });
  return result?.success === true;
}

export async function leaveOrderRoom(orderId) {
  if (!orderId || !joinedOrders.has(orderId)) return;
  joinedOrders.delete(orderId);
  await emitWithAck("order:leave", { orderId });
}

export function disconnectSocket() {
  joinedBranches.clear();
  joinedOrders.clear();
  socket?.disconnect();
  socket = null;
}
