import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import {
  getAuth, onAuthStateChanged, signInWithEmailAndPassword, signInWithPopup,
  GoogleAuthProvider, signOut, setPersistence, browserLocalPersistence, browserSessionPersistence,
  createUserWithEmailAndPassword, updateProfile, sendPasswordResetEmail,
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import { firebaseConfig, isFirebaseConfigured } from "../config/firebase-config.js";
import { authState, setFirebaseUser } from "../state/auth.state.js";
import { clearDashboardScope } from "../state/dashboard-scope.js";

const app = isFirebaseConfigured ? initializeApp(firebaseConfig) : null;
const auth = app ? getAuth(app) : null;
let authListenerStarted = false;

export { isFirebaseConfigured };

export function initAuthListener() {
  if (authListenerStarted) return;
  authListenerStarted = true;
  if (!auth) { authState.set({ ready: true }); return; }
  onAuthStateChanged(auth, (firebaseUser) => {
    setFirebaseUser(firebaseUser);
  });
}

export function waitForAuthReady() {
  if (authState.get().ready) return Promise.resolve(authState.get());
  initAuthListener();
  if (authState.get().ready) return Promise.resolve(authState.get());
  return new Promise((resolve) => {
    const unsubscribe = authState.subscribe((state) => {
      if (!state.ready) return;
      unsubscribe();
      resolve(state);
    });
  });
}

export function getCurrentFirebaseUid() {
  return auth?.currentUser?.uid ?? null;
}

/** Fresh Firebase ID token for the protected API requests, or null when signed out or switched. */
export async function getIdToken(expectedUid) {
  const user = auth?.currentUser;
  if (!user || (expectedUid !== undefined && user.uid !== expectedUid)) return null;
  const token = await user.getIdToken();
  if (expectedUid !== undefined && auth?.currentUser?.uid !== expectedUid) return null;
  return token;
}

export async function loginWithEmail(email, password, remember) {
  requireAuth();
  await setPersistence(auth, remember ? browserLocalPersistence : browserSessionPersistence);
  const { user } = await signInWithEmailAndPassword(auth, email.trim(), password);
  return user;
}

export async function loginWithGoogle() {
  requireAuth();
  const { user } = await signInWithPopup(auth, new GoogleAuthProvider());
  return user;
}

export async function registerWithEmail(fullName, email, password) {
  requireAuth();
  await setPersistence(auth, browserLocalPersistence);
  const { user } = await createUserWithEmailAndPassword(auth, email.trim(), password);
  await updateProfile(user, { displayName: fullName.trim() });
  return user;
}

export async function requestPasswordReset(email) {
  requireAuth();
  await sendPasswordResetEmail(auth, email.trim());
}

function requireAuth() {
  if (!auth) throw new Error("Firebase isn't configured. Add the public Firebase Web App settings first.");
}

export async function logout() {
  if (auth) await signOut(auth);
  clearDashboardScope();
  setFirebaseUser(null);
}

const ERROR_MESSAGES = {
  "auth/invalid-credential": "Email or password is incorrect.",
  "auth/wrong-password": "Email or password is incorrect.",
  "auth/user-not-found": "Email or password is incorrect.",
  "auth/invalid-email": "Enter a valid email address.",
  "auth/email-already-in-use": "An account with this email already exists. Try signing in instead.",
  "auth/weak-password": "Choose a stronger password with at least 8 characters.",
  "auth/user-disabled": "This account has been disabled. Contact the restaurant for help.",
  "auth/too-many-requests": "Too many attempts. Wait a few minutes and try again.",
  "auth/network-request-failed": "Network error. Check your connection and try again.",
  "auth/popup-closed-by-user": "Google sign-in was closed before it finished.",
  "auth/popup-blocked": "Your browser blocked the Google sign-in window. Allow pop-ups and try again.",
};
export const getAuthErrorMessage = (error, fallback = "We couldn't sign you in. Try again.") => ERROR_MESSAGES[error?.code] || fallback;
