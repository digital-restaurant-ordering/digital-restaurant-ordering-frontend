import { ROUTES } from "../../config/app-config.js";
import { userService } from "../../services/user.service.js";
import { authState, isCurrentFirebaseUser, setFirebaseUser } from "../../state/auth.state.js";
import { readIdentityContext } from "../../state/identity-context.js";
import { getIdToken, logout } from "../../services/auth.service.js";
import { brandHtml } from "../../components/common/brand.js";

export const $ = (id) => document.getElementById(id);
let authRequestInFlight = false;

export function renderTopbar() {
  $("auth-topbar").innerHTML = `${brandHtml()}<a class="btn btn-outline" href="${ROUTES.menu}"><span class="material-icons">arrow_back</span>Back to Menu</a>`;
}

// Only allow same-site redirects (prevents open redirects).
export function getRedirectTarget() {
  const target = new URLSearchParams(location.search).get("redirect");
  return target && target.startsWith("/") && !target.startsWith("//") ? target : ROUTES.home;
}

export function showAlert(message, type = "error") {
  const el = $("form-alert");
  el.textContent = message;
  el.classList.toggle("form-alert--success", type === "success");
  el.hidden = !message;
}

export function setFieldError(name, message) {
  $(`${name}-error`).textContent = message;
  $(name).classList.toggle("is-invalid", Boolean(message));
  $(name).setAttribute("aria-invalid", String(Boolean(message)));
}

export function setBusy(buttons, busy, busyLabel, idleLabel) {
  buttons.forEach((button) => {
    button.disabled = busy;
    button.setAttribute("aria-busy", String(busy));
  });
  buttons[0].replaceChildren();
  if (busy) {
    const spinner = document.createElement("span");
    spinner.className = "spinner";
    spinner.setAttribute("aria-hidden", "true");
    buttons[0].append(spinner, document.createTextNode(busyLabel));
  } else {
    buttons[0].textContent = idleLabel;
  }
}

export function bindPasswordToggle(buttonId = "toggle-password", inputId = "password") {
  const button = $(buttonId);
  button.addEventListener("click", (event) => {
    const input = $(inputId);
    const show = input.type === "password";
    input.type = show ? "text" : "password";
    event.currentTarget.setAttribute("aria-label", show ? "Hide password" : "Show password");
    event.currentTarget.querySelector(".material-icons").textContent = show ? "visibility_off" : "visibility";
    event.currentTarget.classList.toggle("is-visible", show);
  });
}

/** README workflow after Firebase auth: POST /users/sync -> GET /users/me -> load profile -> navigate. */
export async function completeSignIn() {
  const uid = authState.get().firebaseUser?.uid;
  if (!uid) throw new Error("Firebase sign-in did not provide an authenticated user.");

  const sync = await userService.sync();
  if (!sync.ok) throw new Error(sync.error.message);
  if (!isCurrentFirebaseUser(uid)) return false;

  const me = await userService.getMe();
  if (!me.ok) throw new Error(me.error.message);
  if (!isCurrentFirebaseUser(uid)) return false;

  const membershipResult = await userService.getMemberships();
  if (!membershipResult.ok) throw new Error(membershipResult.error.message);
  if (!isCurrentFirebaseUser(uid)) return false;

  const { profile, memberships } = readIdentityContext(me, membershipResult);
  authState.set({ profile, memberships });
  showAlert("Signed in. Taking you to your page…", "success");
  location.href = getRedirectTarget();
  return true;
}

/** Runs the Firebase step, then the backend step; signs out if the backend rejects the user. */
export async function runAuth({ firebaseStep, getErrorMessage, onBusy, showAlertFn = showAlert }) {
  if (authRequestInFlight) return;
  authRequestInFlight = true;
  let redirecting = false;
  let uid = null;
  try {
    showAlertFn("");
    onBusy(true);
    try {
      const firebaseUser = await firebaseStep();
      if (firebaseUser?.uid) {
        setFirebaseUser(firebaseUser);
        uid = firebaseUser.uid;
        // Temporary helper for manually testing authenticated API endpoints.
        console.log("Firebase ID Token:", await getIdToken());
      }
    } catch (error) {
      showAlertFn(getErrorMessage(error));
      return;
    }

    try {
      const completed = await completeSignIn();
      if (!completed) return;
      redirecting = true;
    } catch (error) {
      if (uid && isCurrentFirebaseUser(uid)) {
        await logout();
        showAlertFn(`Your account was created or signed in, but we couldn't load your profile: ${error.message}`);
      }
    }
  } finally {
    authRequestInFlight = false;
    if (!redirecting) onBusy(false);
  }
}
