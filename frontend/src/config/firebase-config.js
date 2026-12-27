import { ROUTES } from "./app-config.js";

// Firebase Web App settings are public identifiers.
// Firebase Admin credentials must remain backend-only.

export const firebaseConfig = Object.freeze({
  ...ROUTES.firebase,
});

export const isFirebaseConfigured = Boolean(
  firebaseConfig.apiKey &&
  firebaseConfig.authDomain &&
  firebaseConfig.projectId &&
  firebaseConfig.storageBucket &&
  firebaseConfig.messagingSenderId &&
  firebaseConfig.appId
);