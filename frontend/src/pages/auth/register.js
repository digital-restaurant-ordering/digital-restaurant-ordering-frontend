import { isFirebaseConfigured, registerWithEmail, loginWithGoogle, getAuthErrorMessage } from "../../services/auth.service.js";
import { validators } from "../../utils/validators.js";
import { $, showAlert, setFieldError, setBusy, bindPasswordToggle, runAuth } from "./auth-flow.js";

export function initRegisterPage() {
  const form = $("register-form");
  if (!form) return;

  const submitBtn = $("submit-btn");
  const googleBtn = $("google-btn");
  const fullName = $("fullName");
  const email = $("email");
  const password = $("password");
  const confirmPassword = $("confirmPassword");
  const terms = $("terms");
  const termsError = $("terms-error");
  const busy = (on) => setBusy([submitBtn, googleBtn], on, "Creating account…", "Create Account");
  const errorOf = (error) => getAuthErrorMessage(error, "We couldn't create your account. Try again.");

  bindPasswordToggle();
  bindPasswordToggle("toggle-confirm", "confirmPassword");

  const rules = {
    fullName: (value) => validators.fullName(value),
    email: (value) => validators.email(value),
    password: (value) => validators.newPassword(value),
    confirmPassword: (value) => (value && value === password.value ? "" : "Passwords don't match. Enter the same password again."),
  };

  function check(field) {
    const message = rules[field]($(field).value);
    setFieldError(field, message);
    return !message;
  }

  function validate() {
    const results = Object.keys(rules).map(check);
    const termsOk = terms.checked;
    termsError.textContent = termsOk ? "" : "Accept the terms to create your account.";
    terms.setAttribute("aria-invalid", String(!termsOk));
    return results.every(Boolean) && termsOk;
  }

  Object.keys(rules).forEach((field) => {
    const input = $(field);
    input.addEventListener("blur", () => check(field));
    input.addEventListener("input", () => {
      if (input.getAttribute("aria-invalid") === "true") check(field);
      if (field === "password" && confirmPassword.getAttribute("aria-invalid") === "true") check("confirmPassword");
    });
  });
  terms.addEventListener("change", () => {
    if (terms.checked) termsError.textContent = "";
    terms.setAttribute("aria-invalid", String(!terms.checked));
  });

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    if (!validate() || !isFirebaseConfigured) return;
    runAuth({
      firebaseStep: () => registerWithEmail(fullName.value, email.value, password.value),
      getErrorMessage: errorOf,
      onBusy: busy,
    });
  });

  googleBtn.addEventListener("click", () => {
    if (!terms.checked) {
      termsError.textContent = "Accept the terms to create your account.";
      terms.setAttribute("aria-invalid", "true");
      terms.focus();
      return;
    }
    runAuth({ firebaseStep: loginWithGoogle, getErrorMessage: errorOf, onBusy: busy });
  });

  if (!isFirebaseConfigured) {
    showAlert("Firebase isn't configured yet. Add your web app values to src/config/firebase-config.js.");
    submitBtn.disabled = true;
    googleBtn.disabled = true;
  }
}
