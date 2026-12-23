import { isFirebaseConfigured, loginWithEmail, loginWithGoogle, getAuthErrorMessage } from "../../services/auth.service.js";
import { validators } from "../../utils/validators.js";
import { $, showAlert, setFieldError, setBusy, bindPasswordToggle, runAuth } from "./auth-flow.js";

export function initLoginPage() {
  const form = $("login-form");
  if (!form) return;

  const submitBtn = $("submit-btn");
  const googleBtn = $("google-btn");
  const email = $("email");
  const password = $("password");
  const busy = (on) => setBusy([submitBtn, googleBtn], on, "Signing in…", "Login");

  bindPasswordToggle();

  function validate() {
    const emailError = validators.email(email.value);
    const passwordError = validators.requiredPassword(password.value);
    setFieldError("email", emailError);
    setFieldError("password", passwordError);
    return !emailError && !passwordError;
  }

  const signIn = (firebaseStep) => runAuth({ firebaseStep, getErrorMessage: getAuthErrorMessage, onBusy: busy });

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    if (!validate() || !isFirebaseConfigured) return;
    signIn(() => loginWithEmail(email.value, password.value, $("remember").checked));
  });
  googleBtn.addEventListener("click", () => signIn(loginWithGoogle));
  email.addEventListener("blur", () => setFieldError("email", validators.email(email.value)));
  email.addEventListener("input", () => {
    if (email.getAttribute("aria-invalid") === "true") setFieldError("email", validators.email(email.value));
  });
  password.addEventListener("input", () => {
    if (password.getAttribute("aria-invalid") === "true") setFieldError("password", validators.requiredPassword(password.value));
  });

  if (!isFirebaseConfigured) {
    showAlert("Firebase isn't configured yet. Add your web app values to src/config/firebase-config.js.");
    submitBtn.disabled = true;
    googleBtn.disabled = true;
  }
}
