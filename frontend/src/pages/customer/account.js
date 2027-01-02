import { ROUTES } from "../../config/app-config.js";
import { showToast } from "../../components/common/toast.js";
import { authState, isCurrentFirebaseUser } from "../../state/auth.state.js";
import { getCustomerRole, getCustomerUser } from "../../state/identity-context.js";
import { logout } from "../../services/auth.service.js";
import { userService } from "../../services/user.service.js";
import { escapeHtml, validators } from "../../utils/validators.js";

const TABS = [
  ["profile-details", "tab-profile"],
  ["order-history", "tab-orders"],
  ["saved-addresses", "tab-addresses"],
  ["payment-methods", "tab-payments"],
];

const profileSkeletonHtml = () => `
  <div class="account-form-skeleton" aria-hidden="true">
    <div><span class="account-skeleton account-label-skeleton"></span><span class="account-skeleton account-input-skeleton"></span></div>
    <div><span class="account-skeleton account-label-skeleton"></span><span class="account-skeleton account-input-skeleton"></span></div>
    <div><span class="account-skeleton account-label-skeleton"></span><span class="account-skeleton account-input-skeleton"></span></div>
    <div><span class="account-skeleton account-label-skeleton"></span><span class="account-skeleton account-input-skeleton"></span></div>
    <span class="account-skeleton account-save-skeleton"></span>
  </div>`;

function firstLastName(displayName) {
  const [firstName = "", ...lastNames] = displayName.trim().split(/\s+/);
  return { firstName, lastName: lastNames.join(" ") };
}

function memberSinceYear(profile) {
  if (typeof profile?.created_at !== "string" || !profile.created_at.trim()) return "";
  const date = new Date(profile.created_at);
  return Number.isNaN(date.getTime()) ? "" : String(date.getFullYear());
}

function identitySkeletonHtml() {
  return `
    <span class="account-skeleton account-avatar-skeleton" aria-hidden="true"></span>
    <div class="account-page-identity-details">
      <span class="account-skeleton account-identity-name-skeleton" aria-hidden="true"></span>
      <span class="account-skeleton account-identity-email-skeleton" aria-hidden="true"></span>
      <span class="account-skeleton account-identity-role-skeleton" aria-hidden="true"></span>
    </div>`;
}

export function initialize() {
  const identityRoot = document.getElementById("account-sidebar-identity");
  const welcomeHeading = document.getElementById("account-welcome");
  const profileRoot = document.getElementById("account-profile");
  const signOutButton = document.getElementById("account-signout");
  const tabs = TABS.map(([panelId, tabId]) => ({
    panel: document.getElementById(panelId),
    tab: document.getElementById(tabId),
  }));
  const tabsRoot = document.querySelector(".account-tabs");
  let saving = false;
  let savingUid = null;

  const writeTabHash = (tab) => {
    const url = new URL(location.href);
    url.hash = tab.hash;
    history.replaceState(history.state, "", url);
  };

  const setActiveTab = (tab) => {
    tabs.forEach(({ panel, tab: currentTab }) => {
      const active = currentTab === tab;
      currentTab.classList.toggle("is-active", active);
      currentTab.setAttribute("aria-selected", String(active));
      currentTab.tabIndex = active ? 0 : -1;
      panel.hidden = !active;
    });
  };

  const syncTabFromHash = () => {
    const active = tabs.find(({ panel }) => `#${panel.id}` === location.hash);
    setActiveTab((active || tabs[0]).tab);
  };

  const handleTabKeydown = (event) => {
    const currentIndex = tabs.findIndex(({ tab }) => tab === event.target);
    if (currentIndex < 0) return;
    let nextIndex = currentIndex;
    const horizontal = tabsRoot.getAttribute("aria-orientation") === "horizontal";
    if (horizontal && event.key === "ArrowRight") nextIndex = (currentIndex + 1) % tabs.length;
    else if (horizontal && event.key === "ArrowLeft") nextIndex = (currentIndex - 1 + tabs.length) % tabs.length;
    else if (!horizontal && event.key === "ArrowDown") nextIndex = (currentIndex + 1) % tabs.length;
    else if (!horizontal && event.key === "ArrowUp") nextIndex = (currentIndex - 1 + tabs.length) % tabs.length;
    else if (event.key === "Home") nextIndex = 0;
    else if (event.key === "End") nextIndex = tabs.length - 1;
    else return;
    event.preventDefault();
    const nextTab = tabs[nextIndex].tab;
    nextTab.focus();
    setActiveTab(nextTab);
    writeTabHash(nextTab);
  };

  function render(state = authState.get()) {
    if (!state.ready) return;
    const uid = state.firebaseUser?.uid || null;
    if (savingUid && savingUid !== uid) {
      saving = false;
      savingUid = null;
    }
    const user = getCustomerUser(state);
    const { firstName } = firstLastName(user.displayName);
    signOutButton.hidden = !state.firebaseUser;

    if (!state.firebaseUser) {
      welcomeHeading.textContent = "My Account";
      welcomeHeading.classList.add("account-loaded");
      identityRoot.innerHTML = `
        <span class="avatar">?</span>
        <div class="account-page-identity-details"><strong>Sign in to your account</strong></div>`;
      identityRoot.classList.add("account-loaded");
      profileRoot.innerHTML = `<p class="account-signin-message">Sign in to manage your account details.</p><a class="btn btn-primary" href="${ROUTES.login}">Sign In</a>`;
      profileRoot.classList.add("account-loaded");
      return;
    }

    const profilePending = state.profileStatus === "loading" || state.profileStatus === "idle";
    if (profilePending) {
      welcomeHeading.innerHTML = `Welcome back, <span class="account-skeleton account-welcome-skeleton" aria-hidden="true"></span>`;
      welcomeHeading.classList.remove("account-loaded");
      identityRoot.innerHTML = identitySkeletonHtml();
      identityRoot.classList.remove("account-loaded");
      profileRoot.innerHTML = profileSkeletonHtml();
      profileRoot.classList.remove("account-loaded");
      return;
    }

    welcomeHeading.textContent = `Welcome back, ${firstName}`;
    welcomeHeading.classList.add("account-loaded");
    identityRoot.classList.add("account-loaded");
    const role = getCustomerRole(state);
    const identityFailed = state.profileStatus === "error" || state.membershipsStatus === "error";
    const roleHtml = identityFailed
      ? ""
      : role
        ? `<span class="account-role-badge">${escapeHtml(role)}</span>`
        : '<span class="account-role-skeleton" aria-hidden="true"></span>';
    const year = memberSinceYear(state.profile);
    identityRoot.innerHTML = `
      <span class="avatar">${escapeHtml(user.initials)}</span>
      <div class="account-page-identity-details">
        <strong title="${escapeHtml(user.displayName)}">${escapeHtml(user.displayName)}</strong>
        <span title="${escapeHtml(user.email)}">${escapeHtml(user.email)}</span>
        ${roleHtml}
        ${year ? `<span class="account-member-since">Member since ${escapeHtml(year)}</span>` : ""}
      </div>`;

    if (state.profileStatus === "error") {
      profileRoot.innerHTML = '<p class="account-load-error" role="alert">Your account details could not be loaded. Please try again later.</p>';
      profileRoot.classList.add("account-loaded");
      return;
    }

    const { firstName: profileFirstName, lastName } = firstLastName(user.displayName);
    const phone = typeof state.profile?.phone === "string" ? state.profile.phone : "";
    profileRoot.innerHTML = `
      <form class="account-profile-form" id="account-profile-form">
        <div class="account-fields-grid">
          <label class="account-field" for="account-first-name">
            <span>First Name</span>
            <input class="input" id="account-first-name" name="first_name" type="text" value="${escapeHtml(profileFirstName)}" maxlength="100" required />
          </label>
          <label class="account-field" for="account-last-name">
            <span>Last Name</span>
            <input class="input" id="account-last-name" name="last_name" type="text" value="${escapeHtml(lastName)}" maxlength="100" />
          </label>
          <label class="account-field" for="account-email">
            <span>Email Address</span>
            <input class="input" id="account-email" name="email" type="email" value="${escapeHtml(user.email)}" readonly />
          </label>
          <label class="account-field" for="account-phone">
            <span>Phone Number</span>
            <input class="input" id="account-phone" name="phone" type="tel" value="${escapeHtml(phone)}" maxlength="18" />
          </label>
        </div>
        <div class="account-form-footer">
          <p class="account-form-status" id="account-form-status" role="status" aria-live="polite"></p>
          <button class="btn btn-primary" type="submit" ${saving ? "disabled" : ""}>Save Changes</button>
        </div>
      </form>`;
    profileRoot.classList.add("account-loaded");

    const form = document.getElementById("account-profile-form");
    form.addEventListener("submit", saveProfile);
  }

  async function saveProfile(event) {
    event.preventDefault();
    if (saving) return;
    const form = event.currentTarget;
    const firstName = form.elements.first_name.value.trim();
    const lastName = form.elements.last_name.value.trim();
    const phone = form.elements.phone.value.trim();
    const fullName = [firstName, lastName].filter(Boolean).join(" ");
    const status = document.getElementById("account-form-status");
    const nameError = validators.fullName(fullName);
    const phoneError = validators.phone(phone);
    if (nameError || phoneError) {
      status.textContent = nameError || phoneError;
      status.classList.add("is-error");
      return;
    }

    const uid = authState.get().firebaseUser?.uid;
    saving = true;
    savingUid = uid;
    const saveButton = form.querySelector("button[type='submit']");
    if (saveButton) saveButton.disabled = true;
    const result = await userService.updateMe({ full_name: fullName, phone });
    if (!isCurrentFirebaseUser(uid)) return;
    saving = false;
    savingUid = null;

    const currentStatus = document.getElementById("account-form-status");
    if (!result.ok) {
      if (currentStatus) {
        currentStatus.textContent = result.error?.message || "Your changes could not be saved.";
        currentStatus.classList.add("is-error");
      }
      const currentButton = document.querySelector("#account-profile-form button[type='submit']");
      if (currentButton) currentButton.disabled = false;
      return;
    }

    const currentProfile = authState.get().profile || {};
    authState.set({ profile: { ...currentProfile, full_name: fullName, phone } });
    const savedStatus = document.getElementById("account-form-status");
    if (savedStatus) savedStatus.textContent = "Changes saved.";
    showToast("Your account details were saved.", "success");
  }

  const syncTabOrientation = () => {
    tabsRoot.setAttribute("aria-orientation", window.matchMedia("(max-width: 760px)").matches ? "horizontal" : "vertical");
  };
  const unsubscribe = authState.subscribe(render);
  tabsRoot.addEventListener("click", (event) => {
    const tab = event.target.closest("[role='tab']");
    if (!tab) return;
    event.preventDefault();
    setActiveTab(tab);
    writeTabHash(tab);
  });
  tabsRoot.addEventListener("keydown", handleTabKeydown);
  window.addEventListener("hashchange", syncTabFromHash);
  window.addEventListener("resize", syncTabOrientation);
  signOutButton.addEventListener("click", async () => {
    await logout();
    showToast("You're signed out.");
    location.href = ROUTES.home;
  });
  syncTabOrientation();
  syncTabFromHash();
  render();
  return () => {
    unsubscribe();
    tabsRoot.removeEventListener("keydown", handleTabKeydown);
    window.removeEventListener("hashchange", syncTabFromHash);
    window.removeEventListener("resize", syncTabOrientation);
  };
}
