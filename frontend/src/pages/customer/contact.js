import { validators } from "../../utils/validators.js";
import { showToast } from "../../components/common/toast.js";

export function initialize() {
  const $ = (id) => document.getElementById(id);
  const rules = {
    name: (value) => (value.trim() ? "" : "Enter your name."),
    email: validators.email,
    subject: (value) => (value.trim() ? "" : "Enter a subject."),
    message: (value) => (value.trim().length >= 10 ? "" : "Write a message of at least 10 characters."),
  };

  function check(field) {
    const error = rules[field]($(field).value);
    $(`${field}-error`).textContent = error;
    $(field).classList.toggle("is-invalid", Boolean(error));
    return !error;
  }

  Object.keys(rules).forEach((field) => $(field).addEventListener("blur", () => check(field)));

  $("contact-form").addEventListener("submit", (event) => {
    event.preventDefault();
    const valid = Object.keys(rules).map(check).every(Boolean);
    if (!valid) return;
    showToast("Your message is valid, but the contact form isn't connected to the backend yet.", "error", 6000);
  });
}
