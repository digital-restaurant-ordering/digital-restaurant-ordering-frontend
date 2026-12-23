const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const validators = {
  email(value) {
    if (!value.trim()) return "Enter your email address.";
    return EMAIL_RE.test(value.trim()) ? "" : "Enter a valid email address.";
  },
  fullName(value) {
    return value.trim().length >= 2 ? "" : "Enter your full name.";
  },
  phone(value) {
    if (!value.trim()) return ""; // optional
    return /^\+?[\d\s()-]{8,18}$/.test(value.trim()) ? "" : "Enter a valid phone number.";
  },
  newPassword(value) {
    return value.length >= 8 ? "" : "Use at least 8 characters.";
  },
  requiredPassword(value) {
    return value ? "" : "Enter your password.";
  },
};

export function escapeHtml(text = "") {
  return String(text).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}
