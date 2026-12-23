import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import {
  getAuth, onAuthStateChanged, signInWithEmailAndPassword, signInWithPopup,
  GoogleAuthProvider, signOut, setPersistence, browserLocalPersistence, browserSessionPersistence,
  createUserWithEmailAndPassword, updateProfile, sendPasswordResetEmail,
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import { firebaseConfig, isFirebaseConfigured } from "../config/firebase-config.js";
import { authState } from "../state/auth.state.js";

const app = isFirebaseConfigured ? initializeApp(firebaseConfig) : null;
const auth = app ? getAuth(app) : null;

export { isFirebaseConfigured };

export function initAuthListener() {
  if (!auth) { authState.set({ ready: true }); return; }
  onAuthStateChanged(auth, (firebaseUser) => {
    authState.set({ firebaseUser, profile: firebaseUser ? authState.get().profile : null, ready: true });
  });
}

/** Fresh Firebase ID token for the protected API requests, or null when signed out. */
export async function getIdToken() {
  return auth?.currentUser ? auth.currentUser.getIdToken() : null;
}

export async function loginWithEmail(email, password, remember) {
  await setPersistence(auth, remember ? browserLocalPersistence : browserSessionPersistence);
  const { user } = await signInWithEmailAndPassword(auth, email.trim(), password);
  return user;
}

export async function loginWithGoogle() {
  const { user } = await signInWithPopup(auth, new GoogleAuthProvider());
  return user;
}

export async function registerWithEmail(fullName, email, password) {
  await setPersistence(auth, browserLocalPersistence);
  const { user } = await createUserWithEmailAndPassword(auth, email.trim(), password);
  await updateProfile(user, { displayName: fullName.trim() });
  return user;
}

export async function requestPasswordReset(email) {
  await sendPasswordResetEmail(auth, email.trim());
}

export async function logout() {
  if (auth) await signOut(auth);
  authState.set({ firebaseUser: null, profile: null });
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
