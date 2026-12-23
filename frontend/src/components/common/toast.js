let region;
function getRegion() {
  if (!region) {
    region = document.createElement("div");
    region.className = "toast-region";
    region.setAttribute("role", "status");
    region.setAttribute("aria-live", "polite");
    document.body.append(region);
  }
  return region;
}

export function showToast(message, type = "success", duration = 4000) {
  const el = document.createElement("div");
  el.className = `toast toast--${type}`;
  const icon = document.createElement("span");
  icon.className = "material-icons";
  icon.textContent = type === "error" ? "error_outline" : "check_circle";
  const text = document.createElement("span");
  text.textContent = message;
  el.append(icon, text);
  getRegion().append(el);
  setTimeout(() => el.remove(), duration);
}
