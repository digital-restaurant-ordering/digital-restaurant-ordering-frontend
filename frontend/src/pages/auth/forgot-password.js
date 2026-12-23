import { isFirebaseConfigured, requestPasswordReset, getAuthErrorMessage } from "../../services/auth.service.js";
import { validators } from "../../utils/validators.js";
import { $, renderTopbar, showAlert, setFieldError, setBusy } from "./auth-flow.js";

const submitBtn = $("submit-btn");
renderTopbar();

$("forgot-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const message = validators.email($("email").value);
  setFieldError("email", message);
  if (message) return;

  showAlert("");
  setBusy([submitBtn], true, "Sending…", "Send reset link");
  try {
    await requestPasswordReset($("email").value);
  } catch (error) {
    // Don't reveal whether an account exists for this email.
    if (error?.code !== "auth/user-not-found") {
      showAlert(getAuthErrorMessage(error, "We couldn't send the reset link. Try again."));
      setBusy([submitBtn], false, "", "Send reset link");
      return;
    }
  }
  showAlert("If an account exists for that email, a reset link is on its way. Check your inbox and spam folder.", "success");
  setBusy([submitBtn], false, "", "Send reset link");
});

if (!isFirebaseConfigured) {
  showAlert("Firebase isn't configured yet. Add your web app values to src/config/firebase-config.js.");
  submitBtn.disabled = true;
}
