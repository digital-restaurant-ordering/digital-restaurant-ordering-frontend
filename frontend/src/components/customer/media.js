import { asset } from "../../config/app-config.js";
import { escapeHtml } from "../../utils/validators.js";

// Placeholder icon sits under the <img>; if the image file is missing, the img is removed
// (see the global error listener in home.js) and the placeholder shows.
export const mediaHtml = (src, alt, className = "") => `
  <div class="media ${className}">
    <span class="material-icons media-ph" aria-hidden="true">restaurant</span>
    ${src ? `<img src="${asset(src)}" alt="${escapeHtml(alt)}" loading="lazy" />` : ""}
  </div>`;
