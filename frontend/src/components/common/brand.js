import { ROUTES, LOGO_URL } from "../../config/app-config.js";

export const logoImgHtml = (size = 38) =>
  `<img class="brand-logo" src="${LOGO_URL}" width="${size}" height="${size}" alt="" />`;

export const brandHtml = (href = ROUTES.home, name = "Delish Restaurant") => `
  <a class="brand" href="${href}" aria-label="${name} home">
    ${logoImgHtml()}
    <span class="brand-name">${name}</span>
  </a>`;
